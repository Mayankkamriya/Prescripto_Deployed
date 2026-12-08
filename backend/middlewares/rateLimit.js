import mongoose from 'mongoose'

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

// Count one use of a named quota (for example one hospital's emails today). Returns { allowed, count, max }.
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
