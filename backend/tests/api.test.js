/*
 * API tests. Run with:   npm test        (from the backend folder)
 *
 * They start the real Express app in-process and talk to it over HTTP, against a THROWAWAY MongoDB database.
 * Locally that is the MongoDB container from docker-compose (port 27018); in CI it is a service container.
 * The database is deleted when the tests end. The tests refuse to run against any cloud database.
 */
import { before, after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

const DB_URL = process.env.TEST_MONGODB_URL || 'mongodb://127.0.0.1:27018/prescripto_test'
if (/mongodb\.net|mongodb\+srv:/i.test(DB_URL) || !/test/i.test(DB_URL)) {
  throw new Error('Refusing to run: TEST_MONGODB_URL must be a local database whose name contains "test"')
}

// the app reads its settings when it starts, so they are set BEFORE it is imported
Object.assign(process.env, {
  MONGODB_URL: DB_URL, VERCEL: '1', // VERCEL=1 stops server.js from opening its own port
  JWT_SECRET: 'test-secret', ADMIN_EMAIL: 'admin@test.local', ADMIN_PASSWORD: 'admin-pass-1',
  PAYMENT_MODE: 'mock', ENCODETO: 'base64', CLOUDINARY_CLOUD_NAME: 'x', CLOUDINARY_API_KEY: 'x', CLOUDINARY_API_SECRET: 'x',
  SMTP_HOST: '', FRONTEND_URL: 'http://localhost:5173',
})
delete process.env.PHONEPE_CLIENT_ID; delete process.env.PHONEPE_MERCHANT_ID

const { default: app } = await import('../server.js')
const { default: mongoose } = await import('mongoose')
const { default: bcrypt } = await import('bcrypt')
const { default: doctorModel } = await import('../models/doctorModel.js')
const { default: appointmentModel } = await import('../models/appointmentModel.js')

let server, base
const decode = (data) => JSON.parse(Buffer.from(data, 'base64').toString())
const call = async (method, path, { body, headers = {}, raw } = {}) => {
  const res = await fetch(base + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined })
  return raw ? res : Object.assign(await res.json(), { _status: res.status, _headers: res.headers })
}
const slotDay = (daysAhead) => { const d = new Date(Date.now() + daysAhead * 864e5); return `${d.getDate()}_${d.getMonth() + 1}_${d.getFullYear()}` }

let doctors = []
let adminToken

before(async () => {
  server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}/api`
  await mongoose.connect(DB_URL)
  await mongoose.connection.dropDatabase() // start from nothing, every run
  const password = await bcrypt.hash('doctor-pass', 4)
  const specs = ['General physician', 'Gynecologist', 'Dermatologist', 'Pediatricians', 'Neurologist', 'Gastroenterologist']
  doctors = await doctorModel.insertMany(Array.from({ length: 30 }, (_, i) => ({
    name: `Dr Test ${String(i).padStart(2, '0')}`, email: `t${i}@test.local`, password, image: 'x', speciality: specs[i % 6], degree: 'MBBS',
    experience: '3 Years', about: 'x', available: i % 5 !== 0, fees: 100 + i, address: { line1: 'a', line2: 'b' }, date: Date.now(),
  })))
  adminToken = (await call('POST', '/admin/loginAdmin', { body: { email: 'admin@test.local', password: 'admin-pass-1' } })).token
})

after(async () => {
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
  await new Promise((resolve) => server.close(resolve))
})

describe('health', () => {
  it('root answers', async () => {
    const res = await fetch(base.replace('/api', '/'))
    assert.equal(res.status, 200)
  })
})

describe('public doctor list', () => {
  it('pages the results', async () => {
    const r = await call('GET', '/doctor/list?limit=12&page=3')
    assert.ok(r.success)
    assert.equal(r.total, 30); assert.equal(r.pages, 3); assert.equal(decode(r.data).length, 6)
  })
  it('never exposes secrets on cards', async () => {
    const [d] = decode((await call('GET', '/doctor/list?limit=3')).data)
    for (const key of ['password', 'email', 'about', 'slots_booked']) assert.ok(!(key in d), `${key} must not be on a card`)
  })
  it('filters by speciality, availability and search', async () => {
    assert.equal(decode((await call('GET', '/doctor/list?limit=50&speciality=Neurologist')).data).length, 5)
    assert.ok(decode((await call('GET', '/doctor/list?limit=50&available=true')).data).every((d) => d.available))
    assert.equal(decode((await call('GET', '/doctor/list?limit=50&search=test%2007')).data)[0].name, 'Dr Test 07')
  })
  it('treats regex characters in search as plain text', async () => {
    const r = await call('GET', '/doctor/list?limit=50&search=' + encodeURIComponent('.*'))
    assert.ok(r.success); assert.equal(decode(r.data).length, 0)
  })
  it('sorts by fees', async () => {
    assert.equal(decode((await call('GET', '/doctor/list?limit=2&sort=high')).data)[0].fees, 129)
  })
  it('rejects bad parameters', async () => {
    assert.equal((await call('GET', '/doctor/list?limit=500')).success, false)
    assert.equal((await call('GET', '/doctor/list?sort=zzz')).success, false)
  })
  it('is cache friendly, and a single doctor is not cached', async () => {
    assert.match((await call('GET', '/doctor/list?limit=5'))._headers.get('cache-control'), /s-maxage=30/)
    const one = await call('GET', `/doctor/by-id/${doctors[3]._id}`)
    assert.ok(!(one._headers.get('cache-control') || '').includes('s-maxage'))
    const d = decode(one.data)
    assert.ok('slots_booked' in d && !('password' in d) && !('email' in d))
  })
  it('reports an unknown doctor', async () => {
    const r = await call('GET', '/doctor/by-id/000000000000000000000000')
    assert.equal(r.success, false)
  })
})

describe('accounts', () => {
  const user = { name: 'Test Patient', email: 'patient@test.local', password: 'password1' }
  it('registers, rejects a duplicate and logs in', async () => {
    assert.ok((await call('POST', '/user/register', { body: user })).token)
    assert.equal((await call('POST', '/user/register', { body: user })).success, false)
    assert.ok((await call('POST', '/user/login', { body: { email: user.email, password: user.password } })).token)
    assert.equal((await call('POST', '/user/login', { body: { email: user.email, password: 'wrong-pass' } })).success, false)
  })
  it('validates input', async () => {
    assert.equal((await call('POST', '/user/register', { body: { name: 'A', email: 'nope', password: '1' } })).success, false)
  })
  it('protects private routes', async () => {
    assert.equal((await call('GET', '/user/appointments')).success, false)
    assert.equal((await call('GET', '/admin/appointments')).success, false)
  })
  it('refuses the wrong admin password', async () => {
    assert.equal((await call('POST', '/admin/loginAdmin', { body: { email: 'admin@test.local', password: 'nope' } })).success, false)
  })
})

describe('booking and payment', () => {
  let token, appointmentId
  before(async () => {
    token = (await call('POST', '/user/register', { body: { name: 'Booker', email: 'booker@test.local', password: 'password1' } })).token
  })
  const slot = { slotDate: slotDay(3), slotTime: '11:00 AM' }

  it('books a slot and blocks a second booking of the same slot', async () => {
    const doctor = doctors.find((d) => d.available)
    const first = await call('POST', '/user/book-appointment', { body: { docId: String(doctor._id), ...slot }, headers: { token } })
    assert.ok(first.success, first.message)
    appointmentId = first.appointmentId
    const second = await call('POST', '/user/book-appointment', { body: { docId: String(doctor._id), ...slot }, headers: { token } })
    assert.equal(second.success, false)
  })

  it('pays through the test gateway', async () => {
    const order = await call('POST', '/user/create-order', { body: { appointmentId }, headers: { token } })
    assert.ok(order.success, order.message)
    const orderId = new URL(order.url, 'http://x').searchParams.get('orderId')
    const pay = await call('GET', `/user/mock-pay?orderId=${orderId}&result=COMPLETED`, { raw: true })
    assert.equal(pay.status, 302) // the gateway sends the browser back to the app
    await call('GET', `/user/payment-callback?orderId=${orderId}`, { raw: true })
    const summary = await call('GET', `/user/payment-summary?appointmentId=${appointmentId}`, { headers: { token } })
    assert.equal(summary.appointment.paid, true)
  })

  it('cancels a paid appointment and frees the slot', async () => {
    const cancel = await call('POST', '/user/cancel-appointment', { body: { appointmentId }, headers: { token } })
    assert.ok(cancel.success, cancel.message)
    const again = await call('POST', '/user/book-appointment', { body: { docId: String((await appointmentModel.findById(appointmentId)).docId), ...slot }, headers: { token } })
    assert.ok(again.success, 'the freed slot can be booked again')
  })
})

describe('admin appointment list', () => {
  before(async () => {
    await appointmentModel.deleteMany({})
    const mk = (slotDate, slotTime, docId, date) => ({ slotDate, slotTime, docId, date, userId: 'u', cancelled: false, isCompleted: false, payment: false, amount: 10, userData: { name: 'P ' + slotDate }, docData: { name: 'D' + docId } })
    await appointmentModel.collection.insertMany([
      mk('8_6_2025', '11:00 AM', 'a', 5), mk('3_12_2026', '10:30 AM', 'a', 1), mk('3_12_2026', '02:00 PM', 'b', 2),
      mk('3_12_2026', '9:00 AM', 'b', 3), mk('25_1_2027', '14:30', 'a', 4), mk('10_3_2025', '12:00 PM', 'b', 9),
    ])
  })
  const list = (q) => call('GET', '/admin/appointments?' + q, { headers: { atoken: adminToken } })

  it('shows the latest appointment first, by date and time (AM/PM and 24 hour)', async () => {
    const r = await list('limit=50')
    assert.deepEqual(r.appointments.map((a) => `${a.slotDate} ${a.slotTime}`), ['25_1_2027 14:30', '3_12_2026 02:00 PM', '3_12_2026 10:30 AM', '3_12_2026 9:00 AM', '8_6_2025 11:00 AM', '10_3_2025 12:00 PM'])
  })
  it('can sort oldest first', async () => {
    assert.equal((await list('limit=50&sort=oldest')).appointments[0].slotDate, '10_3_2025')
  })
  it('filters by date range and doctor', async () => {
    assert.equal((await list('from=2026-12-03&to=2026-12-03')).total, 3)
    assert.equal((await list('from=2026-01-01')).total, 4)
    assert.equal((await list('docId=bbbbbbbbbbbbbbbbbbbbbbbb')).total, 0)
  })
  it('pages and rejects a bad date', async () => {
    const r = await list('limit=4&page=2')
    assert.equal(r.appointments.length, 2); assert.equal(r.pages, 2)
    assert.equal((await list('from=yesterday')).success, false)
  })
})
