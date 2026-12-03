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
