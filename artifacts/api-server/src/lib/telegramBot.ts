import { eq } from "drizzle-orm";
import { db, ucProductsTable } from "@workspace/db";
import { logger } from "./logger";
import {
  createPendingOrder,
  getActiveProducts,
  getAdminOrders,
  getAdminSummary,
  getAllProducts,
  getProfile,
  getUserOrders,
  markOrderPaid,
  updateProduct,
} from "./ucStore";
import type { UcOrder } from "@workspace/db";

type InlineButton = {
  text: string;
  callback_data?: string;
  url?: string;
};
type InlineKeyboard = { inline_keyboard: InlineButton[][] };
type ReplyKeyboard = {
  keyboard: Array<Array<{ text: string; web_app?: { url: string } }>>;
  resize_keyboard: true;
  is_persistent?: true;
};
type TelegramMessage = {
  message_id: number;
  chat: { id: number };
  from?: TelegramUser;
  text?: string;
  photo?: Array<{ file_id: string }>;
};
type TelegramUser = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
};
type TelegramCallback = {
  id: string;
  from: TelegramUser;
  data?: string;
  message?: TelegramMessage;
};
type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallback;
};

type WaitingState =
  | { kind: "player-id"; productId: string }
  | { kind: "product-field"; productId: string; field: "price" | "description" | "photo" };

const waiting = new Map<string, WaitingState>();
let running = false;
let updateOffset = 0;

function getToken(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN || null;
}

function getMiniAppUrl(): string | null {
  const isProduction = process.env.NODE_ENV === "production";
  const configuredDomains = isProduction
    ? process.env.REPLIT_DOMAINS
    : process.env.REPLIT_DEV_DOMAIN;
  const domain = configuredDomains?.split(",").map((part) => part.trim()).filter(Boolean)[0];
  return domain ? `https://${domain.replace(/^https?:\/\//, "")}` : null;
}

async function telegramApi<T>(method: string, payload: Record<string, unknown>): Promise<T> {
  const token = getToken();
  if (!token) throw new Error("Telegram bot token is not configured");
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = (await response.json()) as { ok: boolean; result?: T; description?: string };
  if (!response.ok || !result.ok || result.result === undefined) {
    throw new Error(`Telegram API ${method} failed (${response.status})`);
  }
  return result.result;
}

async function sendText(
  chatId: number | string,
  text: string,
  replyMarkup?: InlineKeyboard | ReplyKeyboard,
): Promise<TelegramMessage> {
  return telegramApi<TelegramMessage>("sendMessage", {
    chat_id: chatId,
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

function mainKeyboard(userId: number): ReplyKeyboard {
  const keyboard: ReplyKeyboard["keyboard"] = [
    [{ text: "Каталог" }, { text: "Профиль" }],
  ];
  if (String(userId) === process.env.TELEGRAM_ADMIN_ID) {
    keyboard.push([{ text: "Админ-панель" }]);
  }
  const miniAppUrl = getMiniAppUrl();
  if (miniAppUrl) keyboard.unshift([{ text: "Красивый каталог", web_app: { url: miniAppUrl } }]);
  return { keyboard, resize_keyboard: true, is_persistent: true };
}

function toStoreUser(user: TelegramUser) {
  return {
    id: String(user.id),
    firstName: user.first_name,
    ...(user.last_name ? { lastName: user.last_name } : {}),
    ...(user.username ? { username: user.username } : {}),
  };
}

function rub(value: number | null): string {
  return value == null ? "цена уточняется" : `${value.toLocaleString("ru-RU")} ₽`;
}

async function sendCatalog(chatId: number): Promise<void> {
  const products = await getActiveProducts();
  if (!products.length) {
    await sendText(chatId, "Каталог пока пуст. Напишите менеджеру @ahonya.", {
      keyboard: [[{ text: "Каталог" }, { text: "Профиль" }]],
      resize_keyboard: true,
    });
    return;
  }
  const rows = products.map((product) => [
    {
      text: `${product.ucAmount.toLocaleString("ru-RU")} UC · ${rub(product.priceRub)}`,
      callback_data:
        product.priceRub && product.priceRub > 0 ? `buy:${product.id}` : `unavailable:${product.id}`,
    },
  ]);
  const text = [
    "Каталог PUBG Mobile UC",
    "",
    ...products.map((product) => {
      const details = product.description ? ` — ${product.description}` : "";
      return `${product.ucAmount.toLocaleString("ru-RU")} UC · ${rub(product.priceRub)}${details}`;
    }),
    "",
    "Выберите пакет. После выбора бот попросит ваш игровой ID.",
  ].join("\n");
  await sendText(chatId, text, { inline_keyboard: rows });
}

async function sendProfile(chatId: number, user: TelegramUser): Promise<void> {
  const id = String(user.id);
  const profile = await getProfile(id);
  const orders = await getUserOrders(id);
  const history = orders.length
    ? orders.slice(0, 10).map((order) => {
        const date = order.createdAt.toLocaleString("ru-RU", { timeZone: "Europe/Moscow" });
        const status = order.status === "paid" ? "Оплачен" : "Ожидает оплаты";
        return `${date} · ${order.ucAmount.toLocaleString("ru-RU")} UC · ${order.priceRub} ₽ · ${status}`;
      })
    : ["Покупок пока нет."];
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(" ");
  await sendText(
    chatId,
    [
      `Профиль: ${displayName}`,
      user.username ? `Telegram: @${user.username}` : `Telegram ID: ${id}`,
      `Куплено UC: ${profile.totalUc.toLocaleString("ru-RU")}`,
      `Потрачено: ${profile.totalSpentRub.toLocaleString("ru-RU")} ₽`,
      "",
      "История покупок:",
      ...history,
    ].join("\n"),
    mainKeyboard(user.id),
  );
}

async function sendAdminPanel(chatId: number): Promise<void> {
  const summary = await getAdminSummary();
  await sendText(
    chatId,
    [
      "Панель администратора",
      `Ожидают оплаты: ${summary.pendingOrders}`,
      `Оплачено заказов: ${summary.paidOrders}`,
      `Выручка: ${summary.totalRevenueRub.toLocaleString("ru-RU")} ₽`,
      `Продано UC: ${summary.totalUcSold.toLocaleString("ru-RU")}`,
    ].join("\n"),
    {
      inline_keyboard: [
        [{ text: "Ожидающие заказы", callback_data: "admin:orders" }],
        [{ text: "Редактировать каталог", callback_data: "admin:products" }],
      ],
    },
  );
}

function orderText(order: UcOrder): string {
  const buyer = order.username ? `@${order.username}` : order.displayName;
  return [
    `Заказ ${order.id.slice(0, 8)}`,
    `Покупатель: ${buyer} (${order.telegramId})`,
    `Игровой ID: ${order.playerId}`,
    `Пакет: ${order.ucAmount.toLocaleString("ru-RU")} UC`,
    `Цена: ${order.priceRub.toLocaleString("ru-RU")} ₽`,
    `Статус: ${order.status === "paid" ? "оплачен" : "ожидает оплаты"}`,
  ].join("\n");
}

async function showAdminOrders(chatId: number): Promise<void> {
  const orders = await getAdminOrders("pending");
  if (!orders.length) {
    await sendText(chatId, "Ожидающих заказов нет.");
    return;
  }
  for (const order of orders) {
    await sendText(chatId, orderText(order), {
      inline_keyboard: [[{ text: "Оплачено", callback_data: `paid:${order.id}` }]],
    });
  }
}

async function showAdminProducts(chatId: number): Promise<void> {
  const products = await getAllProducts();
  const buttons = products.map((product) => [
    {
      text: `${product.ucAmount.toLocaleString("ru-RU")} UC · ${rub(product.priceRub)}${product.active ? "" : " · скрыт"}`,
      callback_data: `admin:product:${product.id}`,
    },
  ]);
  await sendText(chatId, "Выберите товар для редактирования.", { inline_keyboard: buttons });
}

async function showProductEditor(chatId: number, productId: string): Promise<void> {
  const [product] = await db
    .select()
    .from(ucProductsTable)
    .where(eq(ucProductsTable.id, productId))
    .limit(1);
  if (!product) {
    await sendText(chatId, "Товар не найден.");
    return;
  }
  await sendText(
    chatId,
    [
      `${product.ucAmount.toLocaleString("ru-RU")} UC`,
      `Цена: ${rub(product.priceRub)}`,
      `Описание: ${product.description || "не задано"}`,
      `Фото: ${product.imageUrl ? "добавлено" : "не задано"}`,
      `В каталоге: ${product.active ? "да" : "нет"}`,
    ].join("\n"),
    {
      inline_keyboard: [
        [
          { text: "Изменить цену", callback_data: `admin:field:price:${product.id}` },
          { text: "Описание", callback_data: `admin:field:description:${product.id}` },
        ],
        [{ text: "Фото", callback_data: `admin:field:photo:${product.id}` }],
        [{ text: product.active ? "Скрыть товар" : "Показать товар", callback_data: `admin:toggle:${product.id}` }],
        [{ text: "Назад к каталогу", callback_data: "admin:products" }],
      ],
    },
  );
}

async function createOrderFromChat(
  chatId: number,
  user: TelegramUser,
  productId: string,
  playerId: string,
): Promise<void> {
  const result = await createPendingOrder(toStoreUser(user), productId, playerId);
  if (!result) {
    await sendText(chatId, "Для этого товара пока не установлена цена. Напишите менеджеру @ahonya.");
    return;
  }
  const { order, product } = result;
  const managerText = [
    "Здравствуйте! Хочу купить UC для PUBG Mobile.",
    `Заказ: ${order.id}`,
    `Игровой ID: ${order.playerId}`,
    `Пакет: ${product.ucAmount} UC`,
    `Сумма: ${product.priceRub} ₽`,
    `Покупатель: ${user.username ? `@${user.username}` : order.displayName}`,
  ].join("\n");
  await sendText(
    chatId,
    `Заказ создан и ожидает оплаты.\n${orderText(order)}\n\nНажмите ниже, чтобы открыть чат с менеджером @ahonya.`,
    {
      inline_keyboard: [[{ text: "Написать менеджеру", url: `https://t.me/ahonya?text=${encodeURIComponent(managerText)}` }]],
    },
  );
  await notifyAdminOrder(order);
}

async function notifyUserPaid(order: UcOrder): Promise<void> {
  try {
    await sendText(
      order.telegramId,
      `Оплата подтверждена. Заказ ${order.id.slice(0, 8)} добавлен в историю покупок: ${order.ucAmount.toLocaleString("ru-RU")} UC за ${order.priceRub.toLocaleString("ru-RU")} ₽.`,
    );
  } catch (error) {
    logger.warn({ error: error instanceof Error ? error.message : String(error) }, "Could not notify buyer about paid order");
  }
}

export async function notifyAdminOrder(order: UcOrder): Promise<void> {
  const adminId = process.env.TELEGRAM_ADMIN_ID;
  if (!adminId || !getToken()) return;
  try {
    await sendText(adminId, `Новый заказ\n${orderText(order)}`, {
      inline_keyboard: [[{ text: "Оплачено", callback_data: `paid:${order.id}` }]],
    });
  } catch (error) {
    logger.warn(
      { error: error instanceof Error ? error.message : String(error) },
      "Could not send new order notification to admin; it remains available in the admin panel",
    );
  }
}

async function answerCallback(callbackQueryId: string, text?: string): Promise<void> {
  await telegramApi("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
  }).catch(() => undefined);
}

async function handleCallback(query: TelegramCallback): Promise<void> {
  const data = query.data ?? "";
  const chatId = query.message?.chat.id ?? query.from.id;
  const isAdmin = String(query.from.id) === process.env.TELEGRAM_ADMIN_ID;

  if (data.startsWith("buy:")) {
    const productId = data.slice("buy:".length);
    const product = (await getActiveProducts()).find((item) => item.id === productId);
    if (!product || product.priceRub == null || product.priceRub <= 0) {
      await answerCallback(query.id, "Цена пока не указана.");
      return;
    }
    waiting.set(String(query.from.id), { kind: "player-id", productId });
    await answerCallback(query.id);
    await sendText(chatId, `Введите ваш игровой ID PUBG Mobile для заказа ${product.ucAmount} UC за ${product.priceRub} ₽. Отправьте только цифры.`);
    return;
  }

  if (data.startsWith("unavailable:")) {
    await answerCallback(query.id, "Цена на этот пакет пока не установлена.");
    return;
  }

  if (data.startsWith("paid:")) {
    if (!isAdmin) {
      await answerCallback(query.id, "Эта кнопка доступна только администратору.");
      return;
    }
    const orderId = data.slice("paid:".length);
    const order = await markOrderPaid(orderId);
    if (!order) {
      await answerCallback(query.id, "Заказ уже обработан.");
      return;
    }
    await answerCallback(query.id, "Оплата подтверждена.");
    if (query.message) {
      await sendText(query.message.chat.id, `Оплата отмечена.\n${orderText(order)}`);
    }
    await notifyUserPaid(order);
    return;
  }

  if (data.startsWith("admin:") && !isAdmin) {
    await answerCallback(query.id, "Нет доступа.");
    return;
  }

  if (data === "admin:orders") {
    await answerCallback(query.id);
    await showAdminOrders(chatId);
  } else if (data === "admin:products") {
    await answerCallback(query.id);
    await showAdminProducts(chatId);
  } else if (data.startsWith("admin:product:")) {
    await answerCallback(query.id);
    await showProductEditor(chatId, data.slice("admin:product:".length));
  } else if (data.startsWith("admin:field:")) {
    const [, , field, productId] = data.split(":");
    if (field !== "price" && field !== "description" && field !== "photo") {
      await answerCallback(query.id, "Неизвестное поле.");
      return;
    }
    waiting.set(String(query.from.id), { kind: "product-field", productId, field });
    await answerCallback(query.id);
    const prompt =
      field === "price"
        ? "Отправьте цену в рублях целым числом. Чтобы убрать цену, отправьте «убрать»."
        : field === "description"
          ? "Отправьте описание товара (до 500 символов)."
          : "Отправьте фотографию товара или прямую HTTPS-ссылку на изображение.";
    await sendText(chatId, prompt);
  } else if (data.startsWith("admin:toggle:")) {
    const productId = data.slice("admin:toggle:".length);
    const [product] = await db.select().from(ucProductsTable).where(eq(ucProductsTable.id, productId)).limit(1);
    if (!product) {
      await answerCallback(query.id, "Товар не найден.");
      return;
    }
    await updateProduct(productId, { active: !product.active });
    await answerCallback(query.id, product.active ? "Товар скрыт." : "Товар показан.");
    await showProductEditor(chatId, productId);
  } else {
    await answerCallback(query.id);
  }
}

async function handleMessage(message: TelegramMessage): Promise<void> {
  const user = message.from;
  if (!user) return;
  const chatId = message.chat.id;
  const text = message.text?.trim() ?? "";
  const state = waiting.get(String(user.id));

  if (text === "/start" || text.startsWith("/start ")) {
    waiting.delete(String(user.id));
    const miniAppUrl = getMiniAppUrl();
    await sendText(
      chatId,
      miniAppUrl
        ? "Добро пожаловать в UC Market. Выберите каталог или откройте красивый каталог Mini App."
        : "Добро пожаловать в UC Market. Выберите UC в каталоге, затем отправьте игровой ID PUBG Mobile.",
      mainKeyboard(user.id),
    );
    return;
  }
  if (text === "/catalog" || text === "Каталог") {
    waiting.delete(String(user.id));
    await sendCatalog(chatId);
    return;
  }
  if (text === "/profile" || text === "Профиль") {
    waiting.delete(String(user.id));
    await sendProfile(chatId, user);
    return;
  }
  if (text === "/admin" || text === "Админ-панель") {
    waiting.delete(String(user.id));
    if (String(user.id) !== process.env.TELEGRAM_ADMIN_ID) {
      await sendText(chatId, "Команда доступна только администратору.");
      return;
    }
    await sendAdminPanel(chatId);
    return;
  }

  if (state?.kind === "player-id") {
    if (!/^\d{3,32}$/.test(text)) {
      await sendText(chatId, "Игровой ID должен состоять из 3–32 цифр. Попробуйте ещё раз.");
      return;
    }
    waiting.delete(String(user.id));
    await createOrderFromChat(chatId, user, state.productId, text);
    return;
  }

  if (state?.kind === "product-field") {
    if (String(user.id) !== process.env.TELEGRAM_ADMIN_ID) {
      waiting.delete(String(user.id));
      await sendText(chatId, "Нет доступа.");
      return;
    }
    if (state.field === "price") {
      if (text.toLowerCase() === "убрать") {
        await updateProduct(state.productId, { priceRub: null });
      } else if (!/^[1-9]\d{0,6}$/.test(text)) {
        await sendText(chatId, "Цена должна быть положительным целым числом в рублях.");
        return;
      } else {
        await updateProduct(state.productId, { priceRub: Number(text) });
      }
    } else if (state.field === "description") {
      if (text.length > 500) {
        await sendText(chatId, "Описание должно быть не длиннее 500 символов.");
        return;
      }
      await updateProduct(state.productId, { description: text });
    } else {
      const photo = message.photo?.at(-1)?.file_id;
      if (photo) {
        await updateProduct(state.productId, { imageUrl: `tgfile:${photo}` });
      } else {
        try {
          const url = new URL(text);
          if (url.protocol !== "https:") throw new Error("https required");
          await updateProduct(state.productId, { imageUrl: url.toString() });
        } catch {
          await sendText(chatId, "Отправьте изображение файлом или прямую HTTPS-ссылку.");
          return;
        }
      }
    }
    waiting.delete(String(user.id));
    await sendText(chatId, "Изменение сохранено.");
    await showProductEditor(chatId, state.productId);
    return;
  }

  if (text) {
    await sendText(chatId, "Используйте кнопки ниже: «Каталог» или «Профиль».", mainKeyboard(user.id));
  }
}

async function handleUpdate(update: TelegramUpdate): Promise<void> {
  if (update.callback_query) {
    await handleCallback(update.callback_query);
  } else if (update.message) {
    await handleMessage(update.message);
  }
}

async function setupBot(): Promise<void> {
  const commands = [
    { command: "start", description: "Открыть магазин" },
    { command: "catalog", description: "Каталог UC" },
    { command: "profile", description: "Профиль и история покупок" },
  ];
  if (process.env.TELEGRAM_ADMIN_ID) commands.push({ command: "admin", description: "Панель администратора" });
  await telegramApi("setMyCommands", { commands });
  const miniAppUrl = getMiniAppUrl();
  if (miniAppUrl) {
    await telegramApi("setChatMenuButton", {
      menu_button: { type: "web_app", text: "Каталог UC", web_app: { url: miniAppUrl } },
    });
  }
}

export function startTelegramBot(): void {
  if (running || !getToken()) return;
  running = true;
  void runPolling();
}

async function runPolling(): Promise<void> {
  const token = getToken();
  if (!token) return;
  try {
    const webhook = await telegramApi<{ url?: string }>("getWebhookInfo", {});
    if (webhook.url) {
      logger.error("Telegram bot has a webhook configured; polling was not started");
      running = false;
      return;
    }
    await setupBot();
    logger.info("Telegram UC bot is polling for updates");
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      "Could not initialize Telegram bot",
    );
    running = false;
    return;
  }

  while (running) {
    try {
      const updates = await telegramApi<TelegramUpdate[]>("getUpdates", {
        offset: updateOffset,
        timeout: 25,
        allowed_updates: ["message", "callback_query"],
      });
      for (const update of updates) {
        updateOffset = Math.max(updateOffset, update.update_id + 1);
        try {
          await handleUpdate(update);
        } catch (error) {
          logger.error(
            { error: error instanceof Error ? error.message : String(error) },
            "Could not process Telegram update",
          );
        }
      }
    } catch (error) {
      logger.error(
        { error: error instanceof Error ? error.message : String(error) },
        "Telegram polling failed; retrying",
      );
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

export async function notifyPaidOrder(order: UcOrder): Promise<void> {
  await sendText(
    order.telegramId,
    `Оплата подтверждена. Заказ ${order.id.slice(0, 8)} добавлен в историю покупок: ${order.ucAmount.toLocaleString("ru-RU")} UC за ${order.priceRub.toLocaleString("ru-RU")} ₽.`,
  );
}
