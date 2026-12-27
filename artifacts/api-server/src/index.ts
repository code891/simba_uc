import app from "./app";
import { logger } from "./lib/logger";
import { pool } from "@workspace/db";
import { initializeUcStore } from "./lib/ucStore";
import { getMiniAppUrl, startTelegramBot, stopTelegramBot } from "./lib/telegramBot";
import { startOrderExpiryWorker, stopOrderExpiryWorker } from "./lib/orderExpiry";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

function validateProductionConfiguration(): void {
  if (process.env.NODE_ENV !== "production") return;
  const required = [
    ["TELEGRAM_BOT_TOKEN", process.env.TELEGRAM_BOT_TOKEN],
    ["TELEGRAM_ADMIN_ID", process.env.TELEGRAM_ADMIN_ID],
    ["APP_URL (valid HTTPS URL)", getMiniAppUrl()],
    ["RANTEY_API_KEY or Rantey_check", process.env.RANTEY_API_KEY ?? process.env.Rantey_check],
  ];
  const missing = required.filter(([, value]) => !value).map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`Missing required production configuration: ${missing.join(", ")}`);
  }
}

let server: ReturnType<typeof app.listen> | undefined;
let shuttingDown = false;
let shutdownTask: Promise<void> | undefined;

async function start(): Promise<void> {
  validateProductionConfiguration();
  await initializeUcStore();
  if (shuttingDown) return;

  startOrderExpiryWorker();
  startTelegramBot();
  server = app.listen(port, "0.0.0.0", () => {
    logger.info({ port }, "Server listening");
  });
  server.on("error", (error) => {
    logger.error({ error }, "Server failed");
    process.exitCode = 1;
  });
}

function shutdown(signal: NodeJS.Signals): void {
  if (shutdownTask) return;
  shuttingDown = true;
  shutdownTask = (async () => {
    logger.info({ signal }, "Shutting down");
    await stopTelegramBot();
    await stopOrderExpiryWorker();
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close((error) => (error ? reject(error) : resolve()));
      });
      server = undefined;
    }
    await pool.end();
    logger.info("Shutdown complete");
  })().catch(async (error: unknown) => {
    logger.error({ error }, "Graceful shutdown failed");
    process.exitCode = 1;
    await pool.end().catch(() => undefined);
  });
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

void start().catch(async (error: unknown) => {
  logger.error({ error }, "Could not start SIMBA UC server");
  process.exitCode = 1;
  await pool.end().catch(() => undefined);
});
