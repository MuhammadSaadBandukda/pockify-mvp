/**
 * Basic sliding-window rate limiter for `/mcp/v1`.
 * Enforces locked MVP defaults: 60 read requests/min, 20 write requests/min.
 *
 * Note: Uses in-memory buckets for local dev & Day 2 MVP foundation.
 * Swap `checkRateLimit` backing store to Upstash Redis for multi-instance production.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
}

const WINDOW_MS = 60_000;
const READ_LIMIT_PER_MIN = 60;
const WRITE_LIMIT_PER_MIN = 20;

const buckets = new Map<string, number[]>();

export function checkMcpRateLimit(
  identifier: string,
  bucketType: "read" | "write" = "read",
  nowMs = Date.now()
): RateLimitResult {
  const limit = bucketType === "write" ? WRITE_LIMIT_PER_MIN : READ_LIMIT_PER_MIN;
  const key = `${bucketType}:${identifier}`;
  const cutoff = nowMs - WINDOW_MS;

  const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length >= limit) {
    buckets.set(key, timestamps);
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAtMs: timestamps[0] + WINDOW_MS,
    };
  }

  timestamps.push(nowMs);
  buckets.set(key, timestamps);

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - timestamps.length),
    resetAtMs: nowMs + WINDOW_MS,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
