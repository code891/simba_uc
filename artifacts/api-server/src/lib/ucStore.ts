import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  ucOrdersTable,
  ucPlayerProfilesTable,
  ucProductsTable,
  type UcOrder,
  type UcOrderItemSnapshot,
  type UcProduct,
} from "@workspace/db";
import type { TelegramUser } from "./telegramAuth";
import { getDisplayName } from "./telegramAuth";

const seedProducts = [
  { id: "uc-60", ucAmount: 60, priceRub: null, description: "", sortOrder: 10 },
  { id: "uc-325", ucAmount: 325, priceRub: 90, description: "", sortOrder: 20 },
  { id: "uc-660", ucAmount: 660, priceRub: 450, description: "", sortOrder: 30 },
  { id: "uc-1800", ucAmount: 1800, priceRub: 850, description: "", sortOrder: 40 },
  { id: "uc-3850", ucAmount: 3850, priceRub: 2100, description: "", sortOrder: 50 },
  { id: "uc-8100", ucAmount: 8100, priceRub: 4350, description: "", sortOrder: 60 },
  { id: "uc-16200", ucAmount: 16200, priceRub: 8500, description: "", sortOrder: 70 },
];

export const UC_ORDER_PAYMENT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ORDER_TOTAL_RUB = 2_147_483_647;

type RequestedOrderItem = { productId: string; quantity: number };

export async function initializeUcStore(): Promise<void> {
  await db.insert(ucProductsTable).values(seedProducts).onConflictDoNothing();
}

export async function getActiveProducts(): Promise<UcProduct[]> {
  return db
    .select()
    .from(ucProductsTable)
    .where(eq(ucProductsTable.active, true))
    .orderBy(ucProductsTable.sortOrder);
}

export async function getAllProducts(): Promise<UcProduct[]> {
  return db.select().from(ucProductsTable).orderBy(ucProductsTable.sortOrder);
}

export async function getProfile(telegramId: string) {
  const [summary] = await db
    .select({
      totalUc: sql<number>`coalesce(sum(${ucOrdersTable.ucAmount}), 0)::int`,
      totalSpentRub: sql<number>`coalesce(sum(${ucOrdersTable.priceRub}), 0)::int`,
      paidOrderCount: sql<number>`count(*)::int`,
    })
    .from(ucOrdersTable)
    .where(and(eq(ucOrdersTable.telegramId, telegramId), eq(ucOrdersTable.status, "paid")));
  return summary ?? { totalUc: 0, totalSpentRub: 0, paidOrderCount: 0 };
}

export async function getSavedPlayerId(telegramId: string): Promise<string | null> {
  const [profile] = await db
    .select({ savedPlayerId: ucPlayerProfilesTable.savedPlayerId })
    .from(ucPlayerProfilesTable)
    .where(eq(ucPlayerProfilesTable.telegramId, telegramId))
    .limit(1);
  return profile?.savedPlayerId ?? null;
}

export async function savePlayerId(telegramId: string, playerId: string): Promise<void> {
  await db
    .insert(ucPlayerProfilesTable)
    .values({ telegramId, savedPlayerId: playerId })
    .onConflictDoUpdate({
      target: ucPlayerProfilesTable.telegramId,
      set: { savedPlayerId: playerId, updatedAt: new Date() },
    });
}

export async function getUserOrders(telegramId: string): Promise<UcOrder[]> {
  return db
    .select()
    .from(ucOrdersTable)
    .where(eq(ucOrdersTable.telegramId, telegramId))
    .orderBy(desc(ucOrdersTable.createdAt))
    .limit(50);
}

export async function getAdminOrders(status?: "pending" | "paid" | "cancelled"): Promise<UcOrder[]> {
  const query = db.select().from(ucOrdersTable);
  return status
    ? query.where(eq(ucOrdersTable.status, status)).orderBy(desc(ucOrdersTable.createdAt)).limit(100)
    : query.orderBy(desc(ucOrdersTable.createdAt)).limit(100);
}

export async function createPendingOrder(
  user: TelegramUser,
  requestedItems: RequestedOrderItem[],
  playerId: string,
): Promise<{ order: UcOrder } | null> {
  const productIds = requestedItems.map((item) => item.productId);
  if (requestedItems.length === 0 || new Set(productIds).size !== productIds.length) return null;

  const products = await db
    .select()
    .from(ucProductsTable)
    .where(and(inArray(ucProductsTable.id, productIds), eq(ucProductsTable.active, true)));
  if (products.length !== requestedItems.length) return null;

  const productsById = new Map(products.map((product) => [product.id, product]));
  const items: UcOrderItemSnapshot[] = [];
  for (const requested of requestedItems) {
    const product = productsById.get(requested.productId);
    if (!product || product.priceRub == null || product.priceRub <= 0) return null;
    items.push({
      productId: product.id,
      ucAmount: product.ucAmount,
      priceRub: product.priceRub,
      quantity: requested.quantity,
    });
  }
  const totalUc = items.reduce((sum, item) => sum + item.ucAmount * item.quantity, 0);
  const totalPriceRub = items.reduce((sum, item) => sum + item.priceRub * item.quantity, 0);
  if (
    !Number.isSafeInteger(totalUc) ||
    !Number.isSafeInteger(totalPriceRub) ||
    totalPriceRub > MAX_ORDER_TOTAL_RUB
  ) {
    return null;
  }

  const [order] = await db
    .insert(ucOrdersTable)
    .values({
      id: randomUUID(),
      telegramId: user.id,
      displayName: getDisplayName(user),
      username: user.username ?? null,
      playerId,
      productId: items[0]!.productId,
      ucAmount: totalUc,
      priceRub: totalPriceRub,
      items,
    })
    .returning();
  if (!order) throw new Error("The order was not created");
  return { order };
}

export async function markOrderPaid(orderId: string): Promise<UcOrder | null> {
  const [order] = await db
    .update(ucOrdersTable)
    .set({ status: "paid", paidAt: new Date() })
    .where(
      and(
        eq(ucOrdersTable.id, orderId),
        eq(ucOrdersTable.status, "pending"),
        sql`${ucOrdersTable.createdAt} > now() - interval '15 minutes'`,
      ),
    )
    .returning();
  return order ?? null;
}

export async function cancelPendingOrder(orderId: string): Promise<UcOrder | null> {
  const [order] = await db
    .update(ucOrdersTable)
    .set({ status: "cancelled" })
    .where(and(eq(ucOrdersTable.id, orderId), eq(ucOrdersTable.status, "pending")))
    .returning();
  return order ?? null;
}

export async function expirePendingOrders(): Promise<UcOrder[]> {
  return db
    .update(ucOrdersTable)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(ucOrdersTable.status, "pending"),
        sql`${ucOrdersTable.createdAt} <= now() - interval '15 minutes'`,
      ),
    )
    .returning();
}

export async function updateProduct(
  id: string,
  values: Partial<Pick<UcProduct, "priceRub" | "description" | "imageUrl" | "active">>,
): Promise<UcProduct | null> {
  const [product] = await db
    .update(ucProductsTable)
    .set(values)
    .where(eq(ucProductsTable.id, id))
    .returning();
  return product ?? null;
}

export async function getAdminSummary() {
  const [pending] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(ucOrdersTable)
    .where(eq(ucOrdersTable.status, "pending"));
  const [paid] = await db
    .select({
      count: sql<number>`count(*)::int`,
      revenue: sql<number>`coalesce(sum(${ucOrdersTable.priceRub}), 0)::int`,
      uc: sql<number>`coalesce(sum(${ucOrdersTable.ucAmount}), 0)::int`,
    })
    .from(ucOrdersTable)
    .where(eq(ucOrdersTable.status, "paid"));
  return {
    pendingOrders: pending?.count ?? 0,
    paidOrders: paid?.count ?? 0,
    totalRevenueRub: paid?.revenue ?? 0,
    totalUcSold: paid?.uc ?? 0,
  };
}

export function serializeProduct(product: UcProduct) {
  const imageUrl =
    product.imageUrl?.startsWith("tgfile:")
      ? `/api/uc/products/${encodeURIComponent(product.id)}/image`
      : product.imageUrl;
  return { ...product, imageUrl: imageUrl ?? null };
}

export function serializeOrder(order: UcOrder) {
  return {
    ...order,
    items: getOrderItems(order),
    createdAt: order.createdAt.toISOString(),
    paidAt: order.paidAt?.toISOString() ?? null,
    expiresAt: new Date(order.createdAt.getTime() + UC_ORDER_PAYMENT_WINDOW_MS).toISOString(),
  };
}

export function getOrderItems(order: Pick<UcOrder, "items" | "productId" | "ucAmount" | "priceRub">): UcOrderItemSnapshot[] {
  return order.items.length > 0
    ? order.items
    : [{ productId: order.productId, ucAmount: order.ucAmount, priceRub: order.priceRub, quantity: 1 }];
}

export function makeManagerLink(order: UcOrder): string {
  const username = order.username ? `@${order.username}` : order.displayName;
  const message = [
    "Здравствуйте! Хочу купить UC для PUBG Mobile.",
    `Заказ: ${order.id}`,
    `Игрок: ${order.playerId}`,
    "Состав заказа:",
    ...getOrderItems(order).map(
      (item) => `• ${item.ucAmount.toLocaleString("ru-RU")} UC × ${item.quantity} — ${(item.priceRub * item.quantity).toLocaleString("ru-RU")} ₽`,
    ),
    `Сумма: ${order.priceRub} ₽`,
    "Срок оплаты: 15 минут.",
    `Покупатель: ${username}`,
  ].join("\n");
  return `https://t.me/ahonya?text=${encodeURIComponent(message)}`;
}
