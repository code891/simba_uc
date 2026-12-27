# SIMBA UC

Telegram shop SIMBA UC for PUBG Mobile with a Russian-ruble catalog, customer profiles and purchase history, order notifications, and administrator tools.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API and Telegram bot (port 8080)
- `pnpm --filter @workspace/uc-market run dev` — run the Telegram Mini App frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required secret: `TELEGRAM_BOT_TOKEN`
- Required environment variable: `TELEGRAM_ADMIN_ID`
- `DATABASE_URL` is provided by the workspace PostgreSQL database

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/api-server/src/lib/telegramBot.ts` — Telegram bot updates, catalog/profile commands, order notifications, and admin callbacks
- `artifacts/api-server/src/routes/uc-store.ts` — UC catalog, profile, purchase history, order, and admin API
- `artifacts/uc-market/src/` — Telegram Mini App catalog, profile, and admin interface
- `lib/db/src/schema/uc-store.ts` — product and order tables
- `lib/api-spec/openapi.yaml` — API contract; generated hooks and validators live in `lib/api-client-react` and `lib/api-zod`

## Architecture decisions

- Telegram Web App `initData` is verified server-side with the bot token; admin access is restricted by `TELEGRAM_ADMIN_ID`.
- Order amounts and UC quantities are snapshotted at creation; only the administrator can atomically change a pending order to paid.
- The bot uses long polling and requires an always-running VM deployment. In development, Replit Preview shows the catalog and simulates orders without saving them; profiles, admin changes, and real orders require Telegram `initData`.
- Telegram uploaded product photos are stored as Telegram file IDs; the bot can also accept HTTPS image URLs.

## Product

- Customers browse packages, submit their PUBG Mobile player ID, contact `@ahonya` with a prefilled order, and view paid/pending history.
- The administrator can edit prices, descriptions, photos, and visibility, review pending orders, and mark payments confirmed.
- The 60 UC package starts without a price and cannot be ordered until the administrator sets one.

## User preferences

- The Mini App should use a soft pink/peach palette with subtle animation and Russian-ruble pricing.

## Gotchas

- Customers must open the bot and send `/start` before Telegram allows the bot to send them direct order/payment notifications.
- The buyer must tap the prefilled `@ahonya` link and send the message; Telegram does not let the bot send a message on the buyer's behalf.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
