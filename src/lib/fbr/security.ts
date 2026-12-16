import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

type EnvRecord = Record<string, string | undefined>;

const RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT_MAX = 30;

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, RateLimitBucket>();

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
};

function getRateLimitMax(env: EnvRecord = process.env): number {
  const configured = Number.parseInt(env.FBR_TEST_RATE_LIMIT_MAX ?? "", 10);
  return Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_RATE_LIMIT_MAX;
}

function pruneExpired(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

/**
 * Best-effort in-memory fixed-window rate limiter. Serverless instances have
 * separate memory, so this complements (but does not replace) the optional
 * FBR_TEST_ACCESS_KEY gate.
 */
export function checkRateLimit(
  key: string,
  now: number = Date.now(),
  env: EnvRecord = process.env
): RateLimitResult {
  const limit = getRateLimitMax(env);

  if (buckets.size > 2_000) {
    pruneExpired(now);
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      ),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimiter() {
  buckets.clear();
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

export function isAccessKeyValid(
  provided: string | null | undefined,
  expected: string
): boolean {
  if (!provided) return false;

  const providedDigest = createHash("sha256").update(provided).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();

  return timingSafeEqual(providedDigest, expectedDigest);
}

export type AccessKeyCheck =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Optional access-key gate. When FBR_TEST_ACCESS_KEY is configured, callers
 * must send the same value in the x-fbr-test-key header. When it is unset, the
 * route relies on the origin check, rate limit and public sandbox token.
 */
export function checkAccessKey(
  request: NextRequest,
  env: EnvRecord = process.env
): AccessKeyCheck {
  const expected = env.FBR_TEST_ACCESS_KEY?.trim();
  if (!expected) {
    return { ok: true };
  }

  const provided = request.headers.get("x-fbr-test-key")?.trim();
  if (isAccessKeyValid(provided, expected)) {
    return { ok: true };
  }

  return {
    ok: false,
    error:
      "A valid access key is required. Send it in the x-fbr-test-key header.",
  };
}

/**
 * Reject cross-site browser requests while still allowing curl/Postman (which
 * do not send an Origin header) and configured extra origins.
 */
export function isAllowedOrigin(
  request: NextRequest,
  env: EnvRecord = process.env
): boolean {
  const origin = request.headers.get("origin")?.trim();
  if (!origin) {
    return true;
  }

  const extraOrigins = (env.FBR_TEST_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  if (extraOrigins.includes(origin.toLowerCase())) {
    return true;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    const host =
      forwardedHost ||
      request.headers.get("host")?.trim().toLowerCase() ||
      request.nextUrl.host.toLowerCase();

    return originHost === host;
  } catch {
    return false;
  }
}
