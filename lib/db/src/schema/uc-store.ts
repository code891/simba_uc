import { pgEnum, pgTable, integer, text, timestamp, boolean, jsonb } from "drizzle-orm/pg-core";

export type UcOrderItemSnapshot = {
  productId: string;
  ucAmount: number;
  priceRub: number;
  quantity: number;
};

export const ucOrderStatus = pgEnum("uc_order_status", ["pending", "paid", "cancelled"]);

export const ucProductsTable = pgTable("uc_products", {
  id: text("id").primaryKey(),
  ucAmount: integer("uc_amount").notNull(),
  priceRub: integer("price_rub"),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const ucOrdersTable = pgTable("uc_orders", {
  id: text("id").primaryKey(),
  telegramId: text("telegram_id").notNull(),
  displayName: text("display_name").notNull(),
  username: text("username"),
  playerId: text("player_id").notNull(),
  productId: text("product_id").notNull(),
  ucAmount: integer("uc_amount").notNull(),
  priceRub: integer("price_rub").notNull(),
  items: jsonb("items").$type<UcOrderItemSnapshot[]>().notNull().default([]),
  status: ucOrderStatus("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
});

export const ucPlayerProfilesTable = pgTable("uc_player_profiles", {
  telegramId: text("telegram_id").primaryKey(),
  savedPlayerId: text("saved_player_id").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UcProduct = typeof ucProductsTable.$inferSelect;
export type UcOrder = typeof ucOrdersTable.$inferSelect;
export type UcPlayerProfile = typeof ucPlayerProfilesTable.$inferSelect;
