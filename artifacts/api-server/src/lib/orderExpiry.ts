import { logger } from "./logger";
import { expirePendingOrders } from "./ucStore";
import { notifyCancelledOrder } from "./telegramBot";

const EXPIRY_CHECK_INTERVAL_MS = 5_000;
let timer: ReturnType<typeof setInterval> | undefined;
let checking = false;

async function expireOrders(): Promise<void> {
  if (checking) return;
  checking = true;
  try {
    const expiredOrders = await expirePendingOrders();
    await Promise.all(expiredOrders.map((order) => notifyCancelledOrder(order, "expired")));
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      "Could not expire pending UC orders",
    );
  } finally {
    checking = false;
  }
}

export function startOrderExpiryWorker(): void {
  if (timer) return;
  void expireOrders();
  timer = setInterval(() => void expireOrders(), EXPIRY_CHECK_INTERVAL_MS);
  timer.unref();
}
