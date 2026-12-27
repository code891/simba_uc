import { logger } from "./logger";
import { expirePendingOrders } from "./ucStore";
import { notifyCancelledOrder } from "./telegramBot";

const EXPIRY_CHECK_INTERVAL_MS = 5_000;
let timer: ReturnType<typeof setInterval> | undefined;
let currentRun: Promise<void> | undefined;

async function expireOrders(): Promise<void> {
  try {
    const expiredOrders = await expirePendingOrders();
    await Promise.all(expiredOrders.map((order) => notifyCancelledOrder(order, "expired")));
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      "Could not expire pending UC orders",
    );
  }
}

function runExpiryCheck(): void {
  if (currentRun) return;
  currentRun = expireOrders().finally(() => {
    currentRun = undefined;
  });
}

export function startOrderExpiryWorker(): void {
  if (timer) return;
  runExpiryCheck();
  timer = setInterval(runExpiryCheck, EXPIRY_CHECK_INTERVAL_MS);
  timer.unref();
}

export async function stopOrderExpiryWorker(): Promise<void> {
  if (timer) clearInterval(timer);
  timer = undefined;
  await currentRun;
}
