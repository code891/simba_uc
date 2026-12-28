# SIMBA UC on Railway

The Railway service runs the storefront, API, Telegram bot, and order-expiry worker in one always-on Node process. PostgreSQL is a separate Railway service. Replit remains the development environment.

## Deploy the service

1. Create a Railway project and add this repository as a service. Keep the repository root as the service root so the pnpm workspace and `Dockerfile` are visible.
2. Railway detects the root `Dockerfile`; it builds the web app and API together. The API serves the built storefront and reads Railway's injected `PORT`.
3. Add a Railway PostgreSQL service. In the SIMBA UC service, set `DATABASE_URL` to a reference to the PostgreSQL service's `DATABASE_URL`. Do not use the Replit development database in production.
4. Add these variables to the SIMBA UC service:

   | Variable | Purpose |
   | --- | --- |
   | `TELEGRAM_BOT_TOKEN` | Telegram bot authentication and Web App `initData` verification |
   | `TELEGRAM_ADMIN_ID` | Telegram numeric account IDs allowed to use the admin panel; separate multiple IDs with commas |
   | `RANTEY_API_KEY` | PUBG Mobile nickname lookup; `Rantey_check` is also accepted |
   | `SESSION_SECRET` | Signs short-lived PUBG player-verification tokens |
   | `APP_URL` | Public HTTPS Railway domain used for the Telegram Mini App button |
   | `TELEGRAM_POLLING_ENABLED` | Set to `true` on Railway so this service receives bot updates |

   Store secret values in Railway Variables, not in the repository or this file. `NODE_ENV=production` and `PORT` are supplied by the container and Railway configuration.
    For example, enter `123456789,987654321` to allow two administrators. Spaces around commas are also accepted. Redeploy the service after changing this variable.
5. Set the service's **Pre-deploy Command** to:

   ```sh
   node artifacts/api-server/dist/migrate.mjs
   ```

   This applies checked-in Drizzle migrations before the new app version starts. A failed migration stops the deployment.
6. Set the service healthcheck path to `/api/healthz`. It returns success only when PostgreSQL answers.
7. Keep one replica and disable serverless sleeping for this service. The Telegram bot uses long polling, and the order-expiry worker must keep running. Use the restart policy **On Failure**.
8. After the first deploy, open `https://<your-railway-domain>/api/healthz`, open the Mini App from Telegram, and verify one test order from the customer flow through admin confirmation.

The first Railway database starts fresh: the app creates its default catalog, but Replit customer profiles, admin edits, and order history are not copied.

## Keep development and production separate

- Use Railway's PostgreSQL database for production and keep Replit's database for development.
- Only one process can poll updates for a given Telegram bot token. If Railway uses the same token as Replit, set `TELEGRAM_POLLING_ENABLED=false` on the Replit API Server when Railway becomes the live bot. The Replit preview and API remain available for development, but that Replit process will stop handling bot messages. To keep both bots polling at once, create a separate Telegram bot token for development.
- Set `APP_URL` to the Railway HTTPS domain after Railway assigns it. The Telegram bot uses it when configuring its chat-menu button.
- Railway does not need a persistent filesystem volume for this app. Product images are built into the web bundle; orders and customer profiles live in PostgreSQL.
- Enable and periodically verify PostgreSQL backups in Railway.

## Database changes

- For development, use `pnpm --filter @workspace/db run push` against the development database.
- For production, generate and commit a migration with `pnpm --filter @workspace/db run generate`. Railway's pre-deploy command applies it.
- The initial migration creates the current SIMBA UC schema. If a Railway database already contains SIMBA UC data, do not run that initial migration blindly; baseline or import the database first.

## Local checks

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build:railway
```

The Docker build uses Node 24 and pnpm 10.34.7. Railway's Dockerfile builder is configured in `Dockerfile`; no deployment secrets or production domain are stored in the repository.

## Railway references

- [Build and Start Commands](https://docs.railway.com/builds/build-and-start-commands)
- [Healthchecks](https://docs.railway.com/guides/healthchecks)
- [Pre-deploy Commands](https://docs.railway.com/deployments/pre-deploy-command)
- [Railway PostgreSQL](https://docs.railway.com/databases/postgresql)
- [Serverless sleeping](https://docs.railway.com/deployments/serverless)

This repository does not include a legacy `railway.toml` file. Railway's current documentation says its older Config-as-Code format is being decommissioned on 2027-01-01; the Dockerfile supplies the build and start configuration, while the pre-deploy command and healthcheck are set in Railway service settings.
