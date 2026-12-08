// read ?page=&limit= from the query string (limit is capped so nobody can ask for everything)
export const getPagination = (query, defaultLimit = 10, maxLimit = 50) => {
  const page = Math.max(parseInt(query.page) || 1, 1)
  const limit = Math.min(Math.max(parseInt(query.limit) || defaultLimit, 1), maxLimit)
  return { page, limit, skip: (page - 1) * limit }
}

export const pageInfo = (total, page, limit) => ({
  total,
  page,
  limit,
  pages: Math.max(Math.ceil(total / limit), 1),
})

// the app sends some lists base64 encoded; ENCODETO env can override it
export const encodeData = (data) =>
  Buffer.from(JSON.stringify(data)).toString(process.env.ENCODETO || 'base64')

export const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Filter for appointment lists: ?status=upcoming|completed|cancelled|paid|unpaid&search=name
export const buildAppointmentFilter = (query, base = {}) => {
  const filter = { ...base }
  switch (query.status) {
    case 'upcoming': Object.assign(filter, { cancelled: false, isCompleted: false }); break
    case 'completed': Object.assign(filter, { cancelled: false, isCompleted: true }); break
    case 'cancelled': filter.cancelled = true; break
    case 'paid': Object.assign(filter, { cancelled: false, payment: true }); break
    case 'unpaid': Object.assign(filter, { cancelled: false, payment: false, isCompleted: false }); break
  }
  const search = String(query.search || '').trim().slice(0, 60)
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ 'userData.name': re }, { 'docData.name': re }]
  }
  return filter
}

// ---------- slot date / time helpers (the app's own timezone, default IST = +330 min) ----------

const tzOffsetMs = () => Number(process.env.APP_TZ_OFFSET_MIN ?? 330) * 60000

// "5_12_2026" style date string (day_month_year) for a moment in time
export const slotDateString = (timestamp) => {
  const d = new Date(timestamp + tzOffsetMs())
  return `${d.getUTCDate()}_${d.getUTCMonth() + 1}_${d.getUTCFullYear()}`
}

// date strings from `fromDay` to `toDay` days away from today (negative = past)
export const nearbySlotDates = (fromDay = -1, toDay = 8) => {
  const list = []
  for (let i = fromDay; i <= toDay; i++) list.push(slotDateString(Date.now() + i * 86400000))
  return list
}

// ("5_12_2026", "10:30 AM" or "14:30") -> timestamp in ms, or NaN when it cannot be read
export const slotToTimestamp = (slotDate, slotTime) => {
  const [d, m, y] = String(slotDate).split('_').map(Number)
  const match = String(slotTime).match(/(\d{1,2})[:.](\d{2})\s*([ap])?/i)
  if (!d || !m || !y || !match) return NaN
  let hours = Number(match[1])
  const minutes = Number(match[2])
  const meridiem = (match[3] || '').toLowerCase()
  if (meridiem === 'p' && hours < 12) hours += 12
  if (meridiem === 'a' && hours === 12) hours = 0
  return Date.UTC(y, m - 1, d, hours, minutes) - tzOffsetMs()
}

// ---------- appointment lists sorted by the appointment's own date and time ----------
// Slots are saved as text ("8_6_2025", "11:00 AM"), so a numeric key is computed on the fly:
// year*100000000 + month*1000000 + day*10000 + minutes of the day. Records that cannot be read get key 0 (shown last when newest first).
const slotKeyStages = () => {
  const part = (i) => ({ $convert: { input: { $arrayElemAt: [{ $split: [{ $ifNull: ['$slotDate', ''] }, '_'] }, i] }, to: 'int', onError: 0, onNull: 0 } })
  const timeMatch = { $regexFind: { input: { $toString: { $ifNull: ['$slotTime', { $ifNull: ['$time', ''] }] } }, regex: String.raw`(\d{1,2})[:.](\d{2})\s*([apAP])?` } }
  const hour = { $convert: { input: { $arrayElemAt: ['$$m.captures', 0] }, to: 'int', onError: 0, onNull: 0 } }
  const minute = { $convert: { input: { $arrayElemAt: ['$$m.captures', 1] }, to: 'int', onError: 0, onNull: 0 } }
  const mer = { $toLower: { $ifNull: [{ $arrayElemAt: ['$$m.captures', 2] }, ''] } }
  const hour24 = { $switch: { branches: [
    { case: { $and: [{ $eq: [mer, 'p'] }, { $lt: [hour, 12] }] }, then: { $add: [hour, 12] } },
    { case: { $and: [{ $eq: [mer, 'a'] }, { $eq: [hour, 12] }] }, then: 0 },
  ], default: hour } }
  return [{ $addFields: { _slotKey: { $let: { vars: { m: timeMatch }, in: { $add: [
    { $multiply: [part(2), 100000000] }, { $multiply: [part(1), 1000000] }, { $multiply: [part(0), 10000] },
    { $cond: [{ $ne: ['$$m', null] }, { $add: [{ $multiply: [hour24, 60] }, minute] }, 0] },
  ] } } } } }]
}

const dayKey = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''))
  return m ? Number(m[1]) * 100000000 + Number(m[2]) * 1000000 + Number(m[3]) * 10000 : null
}

// query: sort=newest|oldest (appointment date), from / to = YYYY-MM-DD (appointment date), docId
export const findAppointments = async (model, filter, query, skip, limit) => {
  const f = { ...filter }
  if (/^[a-f\d]{24}$/i.test(String(query.docId || ''))) f.docId = String(query.docId)
  const from = dayKey(query.from)
  const to = dayKey(query.to)
  const keyRange = {}
  if (from !== null) keyRange.$gte = from
  if (to !== null) keyRange.$lt = to + 10000 // up to the end of that day
  const dir = query.sort === 'oldest' ? 1 : -1
  const stages = [
    { $match: f },
    ...slotKeyStages(),
    ...(Object.keys(keyRange).length ? [{ $match: { _slotKey: keyRange } }] : []),
  ]
  const [rows, count] = await Promise.all([
    model.aggregate([...stages, { $sort: { _slotKey: dir, date: dir, _id: dir } }, { $skip: skip }, { $limit: limit }, { $project: { _slotKey: 0, 'paymentDetails.mockState': 0, 'paymentDetails.redirectUrl': 0 } }]),
    model.aggregate([...stages, { $count: 'n' }]),
  ])
  return { appointments: rows, total: count[0]?.n || 0 }
}
