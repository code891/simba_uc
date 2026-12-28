# SIMBA UC

Telegram shop SIMBA UC for PUBG Mobile with a Russian-ruble catalog, customer profiles and purchase history, order notifications, and administrator tools.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API and Telegram bot (port 8080)
- `pnpm --filter @workspace/uc-market run dev` — run the Telegram Mini App frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm run build:railway` — production web and API build for Railway
- `pnpm run migrate:railway` — apply the built production database migrations
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes to the development database only
- Railway production setup and operations are documented in `RAILWAY.md`; keep its PostgreSQL database separate from Replit development.
- Required secret: `TELEGRAM_BOT_TOKEN`
- PUBG Mobile nickname lookup uses the `RANTEY_API_KEY` secret (or the existing `Rantey_check` secret name).
- Required environment variable: `TELEGRAM_ADMIN_ID`
- `DATABASE_URL` is provided by the workspace PostgreSQL database

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: Vite frontend and esbuild ESM API bundle

## Where things live

- `artifacts/api-server/src/lib/telegramBot.ts` — Mini App launcher, plain-text order notifications, and polling
- `artifacts/api-server/src/routes/uc-store.ts` — UC catalog, profile, purchase history, order, and admin API
- `artifacts/uc-market/src/` — Telegram Mini App catalog, profile, and admin interface
- `lib/db/src/schema/uc-store.ts` — product and order tables
- `lib/api-spec/openapi.yaml` — API contract; generated hooks and validators live in `lib/api-client-react` and `lib/api-zod`

## Architecture decisions

- Telegram Web App `initData` is verified server-side with the bot token; admin access is restricted by `TELEGRAM_ADMIN_ID`.
- Order amounts and UC quantities are snapshotted at creation; only the administrator can atomically mark a pending order paid or cancel it.
- Pending orders expire 15 minutes after creation. A database-backed status transition prevents late payment confirmation; the always-on worker catches up after restarts.
- The bot exposes `/start` and the Telegram chat-menu launcher; catalog, profile, product editing, and order management live in the Mini App. Bot messages do not contain commerce or admin buttons.
- The bot uses long polling and requires one always-on production replica. Replit remains development; Railway production must use its own PostgreSQL database. If both environments share one bot token, disable polling on the Replit API service with `TELEGRAM_POLLING_ENABLED=false`.
- Telegram uploaded product photos are stored as Telegram file IDs; the bot can also accept HTTPS image URLs.

## Product

- Customers verify a PUBG Mobile player ID through Rantey, confirm the returned nickname, contact `@ahonya` with a prefilled order and 15-minute payment deadline, and view order history with a countdown.
- The latest successfully verified PUBG Mobile ID is saved per Telegram account and prefilled on the next Mini App visit; nickname verification and the ownership checkbox must be completed again.
- One cart checkout creates one order for a single PUBG player ID; the cart supports multiple packages, quantities, and mixed products, with prices snapshotted at checkout.
- The administrator can edit prices, descriptions, photos, and visibility, review pending orders, mark payments confirmed, or cancel orders.
- Catalog prices are editable in the Mini App admin panel; the 60 UC package price is also configurable there.
- Cosmetic levels use lifetime paid UC: level 2 starts at 100 UC, level 3 at 600 UC, then each next level adds 1,000 UC through level 67 at 64,600 UC.

## User preferences

- The Mini App should use a mature red, burgundy, and black palette with subtle animation and Russian-ruble pricing; avoid a cartoonish look. Product photos may be updated separately when the user provides them.
- On each Mini App launch, show a 3-second SIMBA UC splash with the shop logo, a few realistic UC coin images around it, and a loading message; do not use flat text-in-circle badges. Keep page navigation instant.
- Keep the customer profile compact: show one level-progress card, purchase totals in one row, keep order search visible, and collapse advanced date/status filters.

## Gotchas

- Customers must open the bot and send `/start` before Telegram allows the bot to send them direct order/payment notifications.
- The buyer must tap the prefilled `@ahonya` link and send the message; Telegram does not let the bot send a message on the buyer's behalf.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
