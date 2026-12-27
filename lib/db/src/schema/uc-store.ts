import { pgEnum, pgTable, integer, text, timestamp, boolean } from "drizzle-orm/pg-core";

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
  status: ucOrderStatus("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
});

export type UcProduct = typeof ucProductsTable.$inferSelect;
export type UcOrder = typeof ucOrdersTable.$inferSelect;
