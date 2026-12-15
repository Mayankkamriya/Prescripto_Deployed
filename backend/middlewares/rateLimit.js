import mongoose from 'mongoose'
import { getRedis } from '../config/redis.js'

/*
 * Rate limiter that stores its counters in MongoDB, so the limit holds across all serverless
 * instances (an in-memory counter would reset on every cold start / be per-instance).
 * Fixed window: `max` requests per `windowMs` per client IP and limiter name.
 * Old counters delete themselves (TTL index). If the database fails, requests are allowed (fail open).
 */
const limitSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expireAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
})
const limitModel = mongoose.models.ratelimit || mongoose.model('ratelimit', limitSchema)

const clientIp = (req) =>
  String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown'

const hit = async (key, windowEnd) =>
  limitModel.findOneAndUpdate(
    { key },
    { $inc: { count: 1 }, $setOnInsert: { expireAt: new Date(windowEnd) } },
    { upsert: true, new: true }
  )

// Count one use of a named quota (for example the emails sent today). Returns { allowed, count, max }.
// Unlike the middleware this is for limits that are not per IP address. Fails open if the database fails.
export const consumeQuota = async (name, windowMs, max, amount = 1) => {
  try {
    const windowStart = Math.floor(Date.now() / windowMs) * windowMs
    const key = `${name}:${windowStart}`
    let doc
    try {
      doc = await limitModel.findOneAndUpdate({ key }, { $inc: { count: amount }, $setOnInsert: { expireAt: new Date(windowStart + windowMs) } }, { upsert: true, new: true })
    } catch (error) {
      if (error.code !== 11000) throw error
      doc = await limitModel.findOneAndUpdate({ key }, { $inc: { count: amount } }, { new: true })
    }
    return { allowed: doc.count <= max, count: doc.count, max }
  } catch (error) {
    console.log('quota check failed (allowing):', error.message)
    return { allowed: true, count: 0, max }
  }
}

/*
 * Light limiter that counts in memory (no database call, so it adds no delay). It is per server instance, so it is a
 * safety net against floods and scripts, not an exact limit: use the database limiter below for sensitive actions.
 */
// Per-IP limiter. With Redis (REDIS_URL) the count is shared by every copy of the API; without it, or while Redis is
// down, each process counts for itself (a safety net, not an exact limit). Fixed window: `max` requests per `windowMs`.
export const ipLimit = ({ name, windowMs, max, message }) => {
  const counters = new Map() // memory fallback: ip -> { count, resetAt }
  return async (req, res, next) => {
    const ip = clientIp(req)
    let count
    let retryMs = windowMs

    const redis = getRedis()
    if (redis) {
      try {
        const key = `rl:${name}:${ip}`
        const [[, hits], [, ttl]] = await redis.multi().incr(key).pttl(key).exec() // count this request, read the time left
        count = hits
        retryMs = ttl > 0 ? ttl : windowMs
        if (ttl < 0) await redis.pexpire(key, windowMs) // first hit of a window (or a key that lost its expiry): start the clock
      } catch {
        count = undefined // Redis failed in the middle of the request: use the memory counter below
      }
    }

    if (count === undefined) {
      const now = Date.now()
      if (counters.size > 5000) for (const [k, v] of counters) if (v.resetAt <= now) counters.delete(k)
      let entry = counters.get(ip)
      if (!entry || entry.resetAt <= now) { entry = { count: 0, resetAt: now + windowMs }; counters.set(ip, entry) }
      entry.count++
      count = entry.count
      retryMs = entry.resetAt - now
    }

    if (count > max) {
      const retryAfter = Math.ceil(retryMs / 1000)
      res.setHeader('Retry-After', retryAfter)
      return res.status(429).json({ success: false, message: message || `Too many requests, please try again in ${retryAfter} seconds` })
    }
    next()
  }
}

const rateLimit = ({ name, windowMs, max, message }) => async (req, res, next) => {
  try {
    const windowStart = Math.floor(Date.now() / windowMs) * windowMs
    const key = `${name}:${clientIp(req)}:${windowStart}`

    let doc
    try {
      doc = await hit(key, windowStart + windowMs)
    } catch (error) {
      if (error.code !== 11000) throw error
      doc = await hit(key, windowStart + windowMs) // two first requests raced to create the counter
    }

    res.setHeader('X-RateLimit-Limit', max)
    res.setHeader('X-RateLimit-Remaining', Math.max(max - doc.count, 0))

    if (doc.count > max) {
      const retryAfter = Math.ceil((windowStart + windowMs - Date.now()) / 1000)
      res.setHeader('Retry-After', retryAfter)
      return res.status(429).json({
        success: false,
        message: message || `Too many requests, please try again in ${Math.ceil(retryAfter / 60)} minute(s)`,
      })
    }
  } catch (error) {
    console.log('rate limit check failed (allowing request):', error.message)
  }
  next()
}

export default rateLimit
