import { getRedis } from '../config/redis.js'

/*
 * Tiny cache on top of Redis. Every function is safe to call without Redis: reads return null, writes do nothing.
 *
 * Invalidation uses a version number: cache keys contain it ("doctors:list:v3:..."), and bumping it makes every old
 * key unreachable at once (they expire on their own). This is much simpler than finding and deleting keys.
 */
export const cacheGet = async (key) => {
  const redis = getRedis()
  if (!redis) return null
  try { return await redis.get(key) } catch { return null }
}

export const cacheSet = async (key, value, seconds) => {
  const redis = getRedis()
  if (!redis) return
  try { await redis.set(key, value, 'EX', seconds) } catch { /* the cache is optional */ }
}

export const cacheVersion = async (name) => {
  const redis = getRedis()
  if (!redis) return '0'
  try { return (await redis.get(`ver:${name}`)) || '0' } catch { return '0' }
}

export const cacheBump = async (name) => {
  const redis = getRedis()
  if (!redis) return
  try { await redis.incr(`ver:${name}`) } catch { /* the entry simply expires by itself */ }
}
