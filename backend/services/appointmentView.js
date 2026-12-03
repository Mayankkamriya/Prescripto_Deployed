import mongoose from 'mongoose'
import doctorModel from '../models/doctorModel.js'
import userModel from '../models/userModel.js'

const isId = (id) => mongoose.isValidObjectId(id) && /^[a-f\d]{24}$/i.test(String(id))

// Records from an older version of the app store only ids: `doctorId` instead of `docId`, `time` instead of `slotTime`,
// and no copied patient/doctor details. They are translated to the current shape here.
// `bookedAt` is when the booking was made: the saved date, or for very old records the time stored inside their id.
const bookedAtOf = (a) => (typeof a.date === 'number' ? a.date : a._id?.getTimestamp ? a._id.getTimestamp().getTime() : undefined)
const normalize = (a) => ({ ...a, docId: a.docId || a.doctorId, slotTime: a.slotTime || a.time, bookedAt: bookedAtOf(a) })

// Old or damaged appointment records can be missing the copied patient/doctor details. For display only,
// fill the gaps from the live user and doctor records, so the lists show real names instead of "Unknown".
// Nothing is written to the database here (the repair script does that).
export const withDetails = async (appointments) => {
  const list = appointments.map((a) => normalize(a?.toObject ? a.toObject() : a))
  const needDocs = new Set()
  const needUsers = new Set()
  for (const a of list) {
    if ((!a.docData?.name || a.amount == null) && isId(a.docId)) needDocs.add(String(a.docId))
    if ((!a.userData?.name || !a.userData?.dob) && isId(a.userId)) needUsers.add(String(a.userId))
  }
  if (!needDocs.size && !needUsers.size) return list

  const [docs, users] = await Promise.all([
    needDocs.size ? doctorModel.find({ _id: { $in: [...needDocs] } }).select('name image speciality fees').lean() : [],
    needUsers.size ? userModel.find({ _id: { $in: [...needUsers] } }).select('name image dob email phone').lean() : [],
  ])
  const docById = new Map(docs.map((d) => [String(d._id), d]))
  const userById = new Map(users.map((u) => [String(u._id), u]))

  return list.map((a) => {
    const doc = docById.get(String(a.docId))
    const user = userById.get(String(a.userId))
    return {
      ...a,
      docData: a.docData?.name ? a.docData : doc ? { ...(a.docData || {}), name: doc.name, image: doc.image, speciality: doc.speciality, fees: doc.fees } : a.docData,
      // fill only what is missing, so details saved with the booking are never replaced
      userData: user ? { name: user.name, image: user.image, dob: user.dob, email: user.email, phone: user.phone, ...(a.userData || {}), ...(a.userData?.name ? {} : { name: user.name }), ...(a.userData?.dob && a.userData.dob !== 'Not Selected' ? {} : { dob: user.dob }) } : a.userData,
      amount: a.amount ?? doc?.fees,
    }
  })
}
