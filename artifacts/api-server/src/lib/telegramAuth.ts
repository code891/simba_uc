import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export type TelegramUser = {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
};

export function parseTelegramAdminIds(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(",").map((id) => id.trim()).filter(Boolean))];
}

declare global {
  namespace Express {
    interface Request {
      telegramUser?: TelegramUser;
    }
  }
}

export function verifyTelegramInitData(
  initData: string,
  botToken: string,
): TelegramUser | null {
  try {
    const params = new URLSearchParams(initData);
    const receivedHash = params.get("hash");
    if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) return null;

    const checkString = [...params.entries()]
      .filter(([key]) => key !== "hash")
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");
    const secretKey = createHmac("sha256", "WebAppData")
      .update(botToken)
      .digest();
    const calculatedHash = createHmac("sha256", secretKey)
      .update(checkString)
      .digest();
    const suppliedHash = Buffer.from(receivedHash, "hex");
    if (
      suppliedHash.length !== calculatedHash.length ||
      !timingSafeEqual(suppliedHash, calculatedHash)
    ) {
      return null;
    }

    const authDate = Number(params.get("auth_date"));
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > 86400) {
      return null;
    }

    const rawUser = params.get("user");
    if (!rawUser) return null;
    const user = JSON.parse(rawUser) as {
      id?: number | string;
      first_name?: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
    };
    if (user.id == null || !user.first_name) return null;
    let photoUrl: string | undefined;
    if (typeof user.photo_url === "string" && user.photo_url.length <= 2048) {
      try {
        const parsedPhotoUrl = new URL(user.photo_url);
        if (parsedPhotoUrl.protocol === "https:") photoUrl = parsedPhotoUrl.toString();
      } catch {
        // An unavailable or malformed optional avatar must not block Telegram sign-in.
      }
    }

    return {
      id: String(user.id),
      firstName: user.first_name.slice(0, 80),
      ...(user.last_name ? { lastName: user.last_name.slice(0, 80) } : {}),
      ...(user.username ? { username: user.username.slice(0, 64) } : {}),
      ...(photoUrl ? { photoUrl } : {}),
    };
  } catch {
    return null;
  }
}

export function getDisplayName(user: TelegramUser): string {
  return [user.firstName, user.lastName].filter(Boolean).join(" ").slice(0, 160);
}

export function requireTelegramUser(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    res.status(503).json({ error: "Telegram authentication is not configured" });
    return;
  }
  const authorization = req.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  const user = match ? verifyTelegramInitData(match[1], botToken) : null;
  if (!user) {
    res.status(401).json({ error: "Valid Telegram Web App authentication is required" });
    return;
  }
  req.telegramUser = user;
  next();
}

export function requireTelegramAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const user = req.telegramUser;
  const adminIds = parseTelegramAdminIds(process.env.TELEGRAM_ADMIN_ID);
  if (!user || !adminIds.includes(user.id)) {
    res.status(403).json({ error: "Administrator access is required" });
    return;
  }
  next();
}
