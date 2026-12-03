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

// release a booked slot on a doctor (atomic)
export const releaseSlot = (doctorModel, docId, slotDate, slotTime) =>
  doctorModel.findByIdAndUpdate(docId, { $pull: { [`slots_booked.${slotDate}`]: slotTime } })
