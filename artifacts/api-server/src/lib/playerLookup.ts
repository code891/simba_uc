import { createHmac, timingSafeEqual } from "node:crypto";

const VERIFICATION_TTL_MS = 5 * 60 * 1000;

type RanteyResponse = {
  success?: boolean;
  data?: { id?: string | number; username?: string };
  error?: string;
  message?: string;
};

type VerificationClaims = {
  telegramId: string;
  playerId: string;
  nickname: string;
  expiresAt: number;
};

export class PlayerLookupError extends Error {
  constructor(
    message: string,
    readonly status: 404 | 429 | 503,
  ) {
    super(message);
    this.name = "PlayerLookupError";
  }
}

function verificationKey(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new PlayerLookupError("Player verification is not configured", 503);
  return createHmac("sha256", secret).update("simba-uc:player-lookup:v1").digest();
}

function sign(payload: string): Buffer {
  return createHmac("sha256", verificationKey()).update(payload).digest();
}

export async function lookupPubgMobileNickname(playerId: string): Promise<string> {
  const apiKey = process.env.RANTEY_API_KEY ?? process.env.Rantey_check;
  if (!apiKey) throw new PlayerLookupError("Player lookup is not configured", 503);

  let response: Response;
  try {
    response = await fetch(`https://api.rantey.com/v1/pubgm2/${encodeURIComponent(playerId)}`, {
      headers: { "X-Api-Key": apiKey, accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new PlayerLookupError("Player lookup is temporarily unavailable", 503);
  }

  let payload: RanteyResponse;
  try {
    payload = (await response.json()) as RanteyResponse;
  } catch {
    throw new PlayerLookupError("Player lookup returned an invalid response", 503);
  }

  if (response.status === 429) {
    throw new PlayerLookupError("Player lookup limit reached", 429);
  }
  if (response.status === 404) {
    throw new PlayerLookupError("Player ID was not found", 404);
  }
  if (!response.ok) {
    throw new PlayerLookupError("Player lookup is temporarily unavailable", 503);
  }

  if (payload.success !== true || !payload.data) {
    const providerMessage = `${payload.error ?? ""} ${payload.message ?? ""}`.toLowerCase();
    if (/not found|not exist|unknown player|no player/.test(providerMessage)) {
      throw new PlayerLookupError("Player ID was not found", 404);
    }
    throw new PlayerLookupError("Player ID could not be verified", 503);
  }

  const returnedId = String(payload.data.id ?? "");
  const nickname = payload.data.username?.trim() ?? "";
  if (returnedId !== playerId || !nickname) {
    throw new PlayerLookupError("Player lookup returned an incomplete profile", 503);
  }
  return nickname.slice(0, 80);
}

export function createPlayerVerification(
  telegramId: string,
  playerId: string,
  nickname: string,
): { playerId: string; nickname: string; verificationToken: string } {
  const claims: VerificationClaims = {
    telegramId,
    playerId,
    nickname,
    expiresAt: Date.now() + VERIFICATION_TTL_MS,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = sign(payload).toString("base64url");
  return { playerId, nickname, verificationToken: `${payload}.${signature}` };
}

export function verifyPlayerVerification(
  token: string,
  telegramId: string,
  playerId: string,
): boolean {
  try {
    const [payload, suppliedSignature, extra] = token.split(".");
    if (!payload || !suppliedSignature || extra !== undefined) return false;
    const expectedSignature = sign(payload);
    const actualSignature = Buffer.from(suppliedSignature, "base64url");
    if (
      actualSignature.length !== expectedSignature.length ||
      !timingSafeEqual(actualSignature, expectedSignature)
    ) {
      return false;
    }

    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as VerificationClaims;
    return (
      claims.telegramId === telegramId &&
      claims.playerId === playerId &&
      typeof claims.nickname === "string" &&
      claims.nickname.length > 0 &&
      Number.isFinite(claims.expiresAt) &&
      claims.expiresAt > Date.now() &&
      claims.expiresAt <= Date.now() + VERIFICATION_TTL_MS + 5_000
    );
  } catch {
    return false;
  }
}
