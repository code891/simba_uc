import { logger } from "./logger";
import type { UcOrder } from "@workspace/db";
import { getOrderItems } from "./ucStore";
import { parseTelegramAdminIds } from "./telegramAuth";

type TelegramMessage = {
  message_id: number;
  chat: { id: number };
  from?: { id: number; first_name: string; last_name?: string; username?: string };
  text?: string;
};

type TelegramCallback = {
  id: string;
};

type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallback;
};

type RemoveKeyboard = { remove_keyboard: true };

let running = false;
let updateOffset = 0;
let pollingAbortController: AbortController | undefined;
let pollingTask: Promise<void> | undefined;

function getToken(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN || null;
}

export function getMiniAppUrl(): string | null {
  const configuredAddress =
    process.env.NODE_ENV === "production"
      ? process.env.APP_URL ?? process.env.REPLIT_DOMAINS
      : process.env.REPLIT_DEV_DOMAIN;
  const candidate = configuredAddress?.split(",").map((part) => part.trim()).find(Boolean);
  if (!candidate) return null;

  try {
    const url = new URL(candidate.startsWith("http") ? candidate : `https://${candidate}`);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

async function telegramApi<T>(
  method: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const token = getToken();
  if (!token) throw new Error("Telegram bot token is not configured");
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const result = (await response.json()) as { ok: boolean; result?: T };
  if (!response.ok || !result.ok || result.result === undefined) {
    throw new Error(`Telegram API ${method} failed (${response.status})`);
  }
  return result.result;
}

async function sendText(
  chatId: number | string,
  text: string,
  replyMarkup?: RemoveKeyboard,
): Promise<TelegramMessage> {
  return telegramApi<TelegramMessage>("sendMessage", {
    chat_id: chatId,
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

function orderText(order: UcOrder): string {
  const buyer = order.username ? `@${order.username}` : order.displayName;
  const status =
    order.status === "paid"
      ? "оплачен"
      : order.status === "cancelled"
        ? "отменён"
        : "ожидает оплаты";
  return [
    `Заказ ${order.id.slice(0, 8)}`,
    `Покупатель: ${buyer}`,
    `Игровой ID: ${order.playerId}`,
    "Состав заказа:",
    ...getOrderItems(order).map(
      (item) => `• ${item.ucAmount.toLocaleString("ru-RU")} UC × ${item.quantity} — ${(item.priceRub * item.quantity).toLocaleString("ru-RU")} ₽`,
    ),
    `Сумма: ${order.priceRub.toLocaleString("ru-RU")} ₽`,
    `Статус: ${status}`,
  ].join("\n");
}

async function notifyBuyer(order: UcOrder, text: string, logMessage: string): Promise<void> {
  try {
    await sendText(order.telegramId, text);
  } catch (error) {
    logger.warn(
      { error: error instanceof Error ? error.message : String(error), orderId: order.id },
      logMessage,
    );
  }
}

export async function notifyAdminOrder(order: UcOrder): Promise<void> {
  const adminIds = parseTelegramAdminIds(process.env.TELEGRAM_ADMIN_ID);
  if (adminIds.length === 0 || !getToken()) return;
  const text = `Новый заказ\n${orderText(order)}\n\nСрок оплаты — 15 минут. Отметить оплату или отменить заказ можно в админ-панели SIMBA UC.`;
  await Promise.all(
    adminIds.map(async (adminId) => {
      try {
        await sendText(adminId, text);
      } catch (error) {
        logger.warn(
          { error: error instanceof Error ? error.message : String(error), orderId: order.id },
          "Could not send new order notification to admin; the order remains available in the Mini App",
        );
      }
    }),
  );
}

export async function notifyPaidOrder(order: UcOrder): Promise<void> {
  await notifyBuyer(
    order,
    `Оплата подтверждена. Заказ ${order.id.slice(0, 8)} добавлен в историю покупок: ${order.ucAmount.toLocaleString("ru-RU")} UC за ${order.priceRub.toLocaleString("ru-RU")} ₽.`,
    "Could not notify buyer about paid order",
  );
}

export async function notifyCancelledOrder(
  order: UcOrder,
  reason: "expired" | "admin",
): Promise<void> {
  const message =
    reason === "expired"
      ? `Время оплаты заказа ${order.id.slice(0, 8)} истекло. Заказ отменён. Если вы уже оплатили, свяжитесь с менеджером @ahonya.`
      : `Администратор отменил заказ ${order.id.slice(0, 8)} (${order.ucAmount.toLocaleString("ru-RU")} UC).`;
  await notifyBuyer(order, message, "Could not notify buyer about cancelled order");
}

async function handleMessage(message: TelegramMessage): Promise<void> {
  if (!message.from) return;
  const chatId = message.chat.id;
  const text = message.text?.trim() ?? "";

  if (text === "/start" || text.startsWith("/start ")) {
    const miniAppUrl = getMiniAppUrl();
    const welcome = miniAppUrl
      ? "Добро пожаловать в SIMBA UC. Каталог, профиль, заказы и управление магазином доступны в мини-приложении. Откройте его через кнопку «Каталог UC» в меню чата."
      : "Добро пожаловать в SIMBA UC. Мини-приложение пока недоступно. Попробуйте открыть его позже.";
    await sendText(chatId, welcome, { remove_keyboard: true });
    return;
  }

  if (text) {
    await sendText(
      chatId,
      "Все действия с каталогом, профилем и заказами выполняются в мини-приложении SIMBA UC. Откройте его через кнопку «Каталог UC» в меню чата.",
      { remove_keyboard: true },
    );
  }
}

async function handleUpdate(update: TelegramUpdate): Promise<void> {
  if (update.callback_query) {
    await telegramApi("answerCallbackQuery", {
      callback_query_id: update.callback_query.id,
      text: "Управление заказами перенесено в мини-приложение SIMBA UC.",
    });
    return;
  }
  if (update.message) await handleMessage(update.message);
}

async function setupBot(): Promise<void> {
  await telegramApi("setMyCommands", {
    commands: [{ command: "start", description: "Открыть SIMBA UC" }],
  });
  const miniAppUrl = getMiniAppUrl();
  await telegramApi("setChatMenuButton", {
    menu_button: miniAppUrl
      ? { type: "web_app", text: "Каталог UC", web_app: { url: miniAppUrl } }
      : { type: "default" },
  });
}

export function startTelegramBot(): void {
  if (process.env.TELEGRAM_POLLING_ENABLED?.toLowerCase() === "false") {
    logger.info("Telegram polling is disabled by configuration");
    return;
  }
  if (running || !getToken()) return;
  running = true;
  pollingTask = runPolling();
}

export async function stopTelegramBot(): Promise<void> {
  running = false;
  pollingAbortController?.abort();
  await pollingTask;
  pollingTask = undefined;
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
    logger.info("SIMBA UC bot is polling for updates");
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      "Could not initialize Telegram bot",
    );
    running = false;
    return;
  }

  while (running) {
    const controller = new AbortController();
    pollingAbortController = controller;
    try {
      const updates = await telegramApi<TelegramUpdate[]>("getUpdates", {
        offset: updateOffset,
        timeout: 25,
        allowed_updates: ["message", "callback_query"],
      }, controller.signal);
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
      if (!running && controller.signal.aborted) break;
      logger.error(
        { error: error instanceof Error ? error.message : String(error) },
        "Telegram polling failed; retrying",
      );
      await new Promise((resolve) => setTimeout(resolve, 3000));
    } finally {
      if (pollingAbortController === controller) pollingAbortController = undefined;
    }
  }
  running = false;
}
