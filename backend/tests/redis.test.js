/*
 * Redis tests: the shared rate limiter and the doctor-list cache.
 * They need a Redis, so they are skipped unless TEST_REDIS_URL is set (locally: the "redis" container, port 6380).
 *   TEST_REDIS_URL=redis://127.0.0.1:6380/15 npm test
 * They use Redis database 15 and empty it, so the URL must name a database other than 0.
 */
import { before, after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

const REDIS_URL = process.env.TEST_REDIS_URL
const DB_URL = process.env.TEST_MONGODB_URL || 'mongodb://127.0.0.1:27018/prescripto_test'
const skip = REDIS_URL ? false : 'set TEST_REDIS_URL to run the Redis tests'

if (REDIS_URL && !/\/[1-9]\d*$/.test(REDIS_URL)) throw new Error('TEST_REDIS_URL must end with a database number other than 0, for example /15')
if (/mongodb\.net|mongodb\+srv:/i.test(DB_URL) || !/test/i.test(DB_URL)) throw new Error('Refusing to run against a non-test database')

Object.assign(process.env, {
  MONGODB_URL: DB_URL, VERCEL: '1', REDIS_URL: REDIS_URL || '',
  JWT_SECRET: 'test-secret', ADMIN_EMAIL: 'admin@test.local', ADMIN_PASSWORD: 'admin-pass-1', PAYMENT_MODE: 'mock',
  ENCODETO: 'base64', CLOUDINARY_CLOUD_NAME: 'x', CLOUDINARY_API_KEY: 'x', CLOUDINARY_API_SECRET: 'x',
})
if (!REDIS_URL) delete process.env.REDIS_URL

const { getRedis, closeRedis } = await import('../config/redis.js')
const { ipLimit } = await import('../middlewares/rateLimit.js')

// a minimal request/response pair, enough for the limiter
const run = async (limiter, ip) => {
  const req = { headers: { 'x-forwarded-for': ip }, socket: {} }
  let status = 200
  const res = { setHeader() {}, status(code) { status = code; return this }, json() { return this } }
  let passed = false
  await limiter(req, res, () => { passed = true })
  return passed ? 200 : status
}

const waitForRedis = async () => {
  for (let i = 0; i < 50 && !getRedis(); i++) await new Promise((r) => setTimeout(r, 100))
  assert.ok(getRedis(), 'Redis did not become ready')
}

describe('shared rate limiter', { skip }, () => {
  before(async () => { await waitForRedis(); await getRedis().flushdb() })
  after(async () => { await getRedis().flushdb(); await closeRedis() })

  it('counts across two limiter instances, like two API containers', async () => {
    const containerA = ipLimit({ name: 't-shared', windowMs: 60000, max: 5 })
    const containerB = ipLimit({ name: 't-shared', windowMs: 60000, max: 5 })
    for (let i = 0; i < 3; i++) assert.equal(await run(containerA, '1.1.1.1'), 200)
    for (let i = 0; i < 2; i++) assert.equal(await run(containerB, '1.1.1.1'), 200)
    assert.equal(await run(containerA, '1.1.1.1'), 429, 'the 6th request is blocked even though A only saw 4')
    assert.equal(await run(containerB, '1.1.1.1'), 429)
  })

  it('keeps visitors apart', async () => {
    const limiter = ipLimit({ name: 't-apart', windowMs: 60000, max: 1 })
    assert.equal(await run(limiter, '2.2.2.2'), 200)
    assert.equal(await run(limiter, '2.2.2.2'), 429)
    assert.equal(await run(limiter, '3.3.3.3'), 200)
  })

  it('opens a new window after the time is up', async () => {
    const limiter = ipLimit({ name: 't-window', windowMs: 300, max: 1 })
    assert.equal(await run(limiter, '4.4.4.4'), 200)
    assert.equal(await run(limiter, '4.4.4.4'), 429)
    await new Promise((r) => setTimeout(r, 450))
    assert.equal(await run(limiter, '4.4.4.4'), 200)
  })

  it('repairs a counter that lost its expiry', async () => {
    const limiter = ipLimit({ name: 't-repair', windowMs: 60000, max: 100 })
    await getRedis().set('rl:t-repair:5.5.5.5', '3') // a key with no TTL: it would block this visitor forever
    await run(limiter, '5.5.5.5')
    assert.ok((await getRedis().pttl('rl:t-repair:5.5.5.5')) > 0)
  })
})

describe('limiter without Redis', () => {
  it('falls back to counting in memory', async () => {
    await closeRedis(); delete process.env.REDIS_URL // a limiter must keep working when Redis is not there
    const a = ipLimit({ name: 't-mem', windowMs: 60000, max: 2 })
    const b = ipLimit({ name: 't-mem', windowMs: 60000, max: 2 })
    assert.equal(await run(a, '6.6.6.6'), 200)
    assert.equal(await run(a, '6.6.6.6'), 200)
    assert.equal(await run(a, '6.6.6.6'), 429)
    assert.equal(await run(b, '6.6.6.6'), 200, 'a separate instance has its own memory counter (the weakness Redis removes)')
    if (REDIS_URL) process.env.REDIS_URL = REDIS_URL
  })
})

describe('doctor list cache', { skip }, () => {
  let server, base, adminToken, doctors
  const call = async (path, options = {}) => {
    const res = await fetch(base + path, { headers: { 'content-type': 'application/json', ...(options.headers || {}) }, method: options.method, body: options.body && JSON.stringify(options.body) })
    return { json: await res.json(), cache: res.headers.get('x-cache') }
  }

  before(async () => {
    process.env.REDIS_URL = REDIS_URL
    const { default: app } = await import('../server.js')
    const { default: mongoose } = await import('mongoose')
    const { default: bcrypt } = await import('bcrypt')
    const { default: doctorModel } = await import('../models/doctorModel.js')
    server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${server.address().port}/api`
    await mongoose.connect(DB_URL); await mongoose.connection.dropDatabase()
    const password = await bcrypt.hash('x', 4)
    doctors = await doctorModel.insertMany(Array.from({ length: 4 }, (_, i) => ({ name: `Dr C${i}`, email: `c${i}@test.local`, password, image: 'x', speciality: 'Neurologist', degree: 'MBBS', experience: '1 Year', about: 'x', available: true, fees: 100 + i, address: { line1: 'a', line2: 'b' }, date: Date.now() })))
    adminToken = (await call('/admin/loginAdmin', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-1' } })).json.token
    await waitForRedis(); await getRedis().flushdb()
  })
  after(async () => {
    const { default: mongoose } = await import('mongoose')
    await getRedis().flushdb(); await closeRedis()
    await mongoose.connection.dropDatabase(); await mongoose.disconnect()
    await new Promise((resolve) => server.close(resolve))
  })

  const names = (r) => JSON.parse(Buffer.from(r.json.data, 'base64').toString()).map((d) => d.available)

  it('answers the first request from MongoDB and the second from Redis', async () => {
    assert.equal((await call('/doctor/list?limit=10')).cache, 'MISS')
    const second = await call('/doctor/list?limit=10')
    assert.equal(second.cache, 'HIT')
    assert.equal(second.json.total, 4)
  })

  it('keeps a separate entry for every combination of filters', async () => {
    assert.equal((await call('/doctor/list?limit=10&sort=high')).cache, 'MISS')
    assert.equal((await call('/doctor/list?limit=10&sort=high')).cache, 'HIT')
  })

  it('shows a change at once: changing a doctor empties the cache', async () => {
    assert.ok(names(await call('/doctor/list?limit=10')).every(Boolean))
    await call('/admin/change-availability', { method: 'POST', body: { docId: String(doctors[0]._id) }, headers: { atoken: adminToken } })
    const after = await call('/doctor/list?limit=10')
    assert.equal(after.cache, 'MISS', 'the old cached page must not be served')
    assert.equal(names(after).filter((a) => !a).length, 1, 'the change is visible immediately')
  })
})
