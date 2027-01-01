import { Redis } from "@upstash/redis";

const redis = (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    })
  : null;

/**
 * cached(key, ttlSec, fn)
 * If hit -> return parsed JSON.
 * Else -> run fn(), store JSON with TTL, return value.
 */
export async function cached(key, ttlSec, fn) {
  if (!redis) return await fn();
  const hit = await redis.get(key);
  if (hit !== null && hit !== undefined) return hit;
  const val = await fn();
  await redis.set(key, val, { ex: ttlSec });
  return val;
}
