import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import {
  CancelUcOrderParams,
  CancelUcOrderResponse,
  CreateUcOrderBody,
  GetUcAdminSummaryResponse,
  GetUcProfileResponse,
  ListUcAdminOrdersQueryParams,
  ListUcAdminOrdersResponse,
  ListUcAdminProductsResponse,
  ListUcOrdersResponse,
  ListUcProductsResponse,
  MarkUcOrderPaidParams,
  MarkUcOrderPaidResponse,
  LookupUcPlayerBody,
  LookupUcPlayerResponse,
  UpdateUcProductBody,
  UpdateUcProductParams,
  UpdateUcProductResponse,
  CreateUcOrderResponse,
} from "@workspace/api-zod";
import { db, ucOrdersTable, ucProductsTable } from "@workspace/db";
import { logger } from "../lib/logger";
import { requireTelegramAdmin, requireTelegramUser } from "../lib/telegramAuth";
import {
  createPlayerVerification,
  lookupPubgMobileNickname,
  PlayerLookupError,
  verifyPlayerVerification,
} from "../lib/playerLookup";
import {
  createPendingOrder,
  cancelPendingOrder,
  getActiveProducts,
  getAdminOrders,
  getAdminSummary,
  getAllProducts,
  getProfile,
  getSavedPlayerId,
  getUserOrders,
  makeManagerLink,
  markOrderPaid,
  savePlayerId,
  serializeOrder,
  serializeProduct,
  updateProduct,
} from "../lib/ucStore";
import { notifyAdminOrder, notifyCancelledOrder, notifyPaidOrder } from "../lib/telegramBot";

const router: IRouter = Router();

router.get("/uc/products", async (_req, res): Promise<void> => {
  const products = await getActiveProducts();
  res.json(ListUcProductsResponse.parse(products.map(serializeProduct)));
});

router.get("/uc/products/:id/image", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const [product] = await db
    .select({ imageUrl: ucProductsTable.imageUrl })
    .from(ucProductsTable)
    .where(eq(ucProductsTable.id, rawId))
    .limit(1);
  const storedImage = product?.imageUrl;
  if (!storedImage?.startsWith("tgfile:")) {
    res.status(404).send("Image not found");
    return;
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    res.status(503).send("Telegram image delivery is not configured");
    return;
  }

  try {
    const fileId = storedImage.slice("tgfile:".length);
    const fileResponse = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`);
    const fileResult = (await fileResponse.json()) as {
      ok: boolean;
      result?: { file_path?: string };
    };
    const filePath = fileResult.result?.file_path;
    if (!fileResponse.ok || !fileResult.ok || !filePath) {
      res.status(502).send("Could not load product image");
      return;
    }
    const imageResponse = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
    if (!imageResponse.ok) {
      res.status(502).send("Could not load product image");
      return;
    }
    const imageBytes = Buffer.from(await imageResponse.arrayBuffer());
    res
      .set("Content-Type", imageResponse.headers.get("content-type") ?? "image/jpeg")
      .set("Cache-Control", "public, max-age=3600")
      .send(imageBytes);
  } catch (error) {
    req.log.warn(
      { error: error instanceof Error ? error.message : String(error) },
      "Could not proxy Telegram product image",
    );
    res.status(502).send("Could not load product image");
  }
});

router.get("/uc/profile", requireTelegramUser, async (req, res): Promise<void> => {
  const user = req.telegramUser;
  if (!user) {
    res.status(401).json({ error: "Telegram user is required" });
    return;
  }
  const [totals, savedPlayerId] = await Promise.all([
    getProfile(user.id),
    getSavedPlayerId(user.id),
  ]);
  const data = {
    telegramId: user.id,
    displayName: [user.firstName, user.lastName].filter(Boolean).join(" "),
    username: user.username ?? null,
    photoUrl: user.photoUrl ?? null,
    savedPlayerId,
    totalUc: Number(totals.totalUc),
    totalSpentRub: Number(totals.totalSpentRub),
    paidOrderCount: Number(totals.paidOrderCount),
  };
  res.json(GetUcProfileResponse.parse(data));
});

router.get("/uc/orders", requireTelegramUser, async (req, res): Promise<void> => {
  const user = req.telegramUser;
  if (!user) {
    res.status(401).json({ error: "Telegram user is required" });
    return;
  }
  const orders = await getUserOrders(user.id);
  res.json(ListUcOrdersResponse.parse(orders.map(serializeOrder)));
});

router.post("/uc/player-lookup", requireTelegramUser, async (req, res): Promise<void> => {
  const parsed = LookupUcPlayerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = req.telegramUser;
  if (!user) {
    res.status(401).json({ error: "Telegram user is required" });
    return;
  }

  try {
    const nickname = await lookupPubgMobileNickname(parsed.data.playerId);
    await savePlayerId(user.id, parsed.data.playerId);
    const result = createPlayerVerification(user.id, parsed.data.playerId, nickname);
    res.json(LookupUcPlayerResponse.parse(result));
  } catch (error) {
    const status = error instanceof PlayerLookupError ? error.status : 503;
    const reason = error instanceof PlayerLookupError ? error.message : "Unexpected error";
    req.log.warn({ status, reason }, "PUBG Mobile player lookup failed");
    const message =
      status === 404
        ? "Игрок с таким ID не найден. Проверьте ID в игре."
        : status === 429
          ? "Достигнут лимит проверок. Попробуйте позже."
          : "Проверка ника временно недоступна. Попробуйте позже.";
    res.status(status).json({ error: message });
  }
});

router.post("/uc/orders", requireTelegramUser, async (req, res): Promise<void> => {
  const parsed = CreateUcOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = req.telegramUser;
  if (!user) {
    res.status(401).json({ error: "Telegram user is required" });
    return;
  }
  if (!verifyPlayerVerification(parsed.data.verificationToken, user.id, parsed.data.playerId)) {
    res.status(400).json({ error: "Сначала проверьте ID и подтвердите найденный ник." });
    return;
  }

  if (new Set(parsed.data.items.map((item) => item.productId)).size !== parsed.data.items.length) {
    res.status(400).json({ error: "Каждый товар должен быть указан в корзине один раз с нужным количеством." });
    return;
  }
  const created = await createPendingOrder(user, parsed.data.items, parsed.data.playerId);
  if (!created) {
    res.status(400).json({ error: "Один из товаров недоступен, цена не указана или сумма заказа превышает допустимый предел." });
    return;
  }
  void notifyAdminOrder(created.order);
  const response = {
    order: serializeOrder(created.order),
    managerLink: makeManagerLink(created.order),
  };
  res.status(201).json(CreateUcOrderResponse.parse(response));
});

router.get(
  "/uc/admin/summary",
  requireTelegramUser,
  requireTelegramAdmin,
  async (_req, res): Promise<void> => {
    const summary = await getAdminSummary();
    res.json(GetUcAdminSummaryResponse.parse(summary));
  },
);

router.get(
  "/uc/admin/orders",
  requireTelegramUser,
  requireTelegramAdmin,
  async (req, res): Promise<void> => {
    const query = ListUcAdminOrdersQueryParams.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: query.error.message });
      return;
    }
    const orders = await getAdminOrders(query.data.status);
    res.json(ListUcAdminOrdersResponse.parse(orders.map(serializeOrder)));
  },
);

router.get(
  "/uc/admin/products",
  requireTelegramUser,
  requireTelegramAdmin,
  async (_req, res): Promise<void> => {
    const products = await getAllProducts();
    res.json(ListUcAdminProductsResponse.parse(products.map(serializeProduct)));
  },
);

router.post(
  "/uc/admin/orders/:id/cancel",
  requireTelegramUser,
  requireTelegramAdmin,
  async (req, res): Promise<void> => {
    const params = CancelUcOrderParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const order = await cancelPendingOrder(params.data.id);
    if (!order) {
      res.status(404).json({ error: "Order does not exist or is no longer pending" });
      return;
    }
    void notifyCancelledOrder(order, "admin");
    res.json(CancelUcOrderResponse.parse(serializeOrder(order)));
  },
);

router.post(
  "/uc/admin/orders/:id/paid",
  requireTelegramUser,
  requireTelegramAdmin,
  async (req, res): Promise<void> => {
    const params = MarkUcOrderPaidParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const order = await markOrderPaid(params.data.id);
    if (!order) {
      res.status(404).json({ error: "Order does not exist or was already paid" });
      return;
    }
    void notifyPaidOrder(order).catch((error) =>
      logger.warn(
        { error: error instanceof Error ? error.message : String(error) },
        "Could not notify buyer about paid order",
      ),
    );
    res.json(MarkUcOrderPaidResponse.parse(serializeOrder(order)));
  },
);

router.patch(
  "/uc/admin/products/:id",
  requireTelegramUser,
  requireTelegramAdmin,
  async (req, res): Promise<void> => {
    const params = UpdateUcProductParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const parsed = UpdateUcProductBody.safeParse(req.body);
    if (!parsed.success || Object.keys(req.body as object).length === 0) {
      res.status(400).json({ error: parsed.success ? "At least one field must be updated" : parsed.error.message });
      return;
    }
    const values = { ...parsed.data };
    if (values.priceRub !== undefined && values.priceRub !== null && values.priceRub <= 0) {
      res.status(400).json({ error: "Price must be a positive number of rubles" });
      return;
    }
    if (values.imageUrl) {
      try {
        const imageUrl = new URL(values.imageUrl);
        if (imageUrl.protocol !== "https:") throw new Error("HTTPS is required");
      } catch {
        const currentProxy = `/api/uc/products/${encodeURIComponent(params.data.id)}/image`;
        const [current] = await db
          .select({ imageUrl: ucProductsTable.imageUrl })
          .from(ucProductsTable)
          .where(eq(ucProductsTable.id, params.data.id))
          .limit(1);
        if (values.imageUrl !== currentProxy || !current?.imageUrl?.startsWith("tgfile:")) {
          res.status(400).json({ error: "Product image must use a secure HTTPS URL" });
          return;
        }
        delete values.imageUrl;
      }
    }
    const product = await updateProduct(params.data.id, values);
    if (!product) {
      res.status(404).json({ error: "Product does not exist" });
      return;
    }
    res.json(UpdateUcProductResponse.parse(serializeProduct(product)));
  },
);

export default router;
