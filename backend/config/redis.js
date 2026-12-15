import Redis from 'ioredis'

/*
 * Optional Redis connection (set REDIS_URL, for example redis://redis:6379).
 * Redis is an extra, never a requirement: without REDIS_URL, or while Redis is down, getRedis() returns null
 * and the callers fall back (the rate limiter counts in memory, the doctor list is read from MongoDB).
 */
let client = null
let down = false

export const getRedis = () => {
  if (!process.env.REDIS_URL) return null
  if (!client) {
    client = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 1,   // a command fails fast instead of hanging the visitor's request
      enableOfflineQueue: false, // while disconnected, commands are rejected instead of piling up in memory
      connectTimeout: 2000,
      retryStrategy: (attempt) => Math.min(attempt * 500, 5000), // keep trying to reconnect in the background
    })
    client.on('error', (error) => {
      if (!down) console.log('Redis unavailable, continuing without it:', error.message)
      down = true
    })
    client.on('ready', () => {
      if (down) console.log('Redis is back')
      down = false
    })
  }
  return client.status === 'ready' ? client : null // not connected (yet): behave as if Redis is not there
}

export const closeRedis = async () => {
  if (client) await client.quit().catch(() => {})
  client = null
}
