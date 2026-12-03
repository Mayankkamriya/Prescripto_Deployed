// Finds appointments with missing details and repairs what can be recovered.
//
//   node scripts/repairAppointments.js            -> report only, nothing is changed
//   node scripts/repairAppointments.js --apply    -> fill the missing details in the database
//   node scripts/repairAppointments.js --apply --close-broken
//        also cancels (without refund logic) unpaid appointments that have no slot date/time and so can never be used
//
// Missing patient/doctor details and the amount are copied back from the user and doctor records.
// A missing slot date or time cannot be guessed: those appointments are only listed (or closed with --close-broken).
import 'dotenv/config'
import mongoose from 'mongoose'
import appointmentModel from '../models/appointmentModel.js'
import doctorModel from '../models/doctorModel.js'
import userModel from '../models/userModel.js'

const apply = process.argv.includes('--apply')
const closeBroken = process.argv.includes('--close-broken')
const isId = (id) => /^[a-f\d]{24}$/i.test(String(id))

await mongoose.connect(process.env.MONGODB_URL)

const broken = await appointmentModel.find({
  $or: [
    { userData: { $exists: false } }, { 'userData.name': { $exists: false } },
    { docData: { $exists: false } }, { 'docData.name': { $exists: false } },
    { amount: { $exists: false } }, { slotDate: { $exists: false } }, { slotTime: { $exists: false } },
    { date: { $exists: false } }, { docId: { $exists: false } },
  ],
}).lean()

console.log(`Appointments checked with problems: ${broken.length} of ${await appointmentModel.estimatedDocumentCount()}`)

const stats = { fixable: 0, fixed: 0, noSlot: [], orphan: [], closed: 0 }
for (const raw of broken) {
  // older records: doctorId / time instead of docId / slotTime
  const a = { ...raw, docId: raw.docId || raw.doctorId, slotTime: raw.slotTime || raw.time }
  const [doc, user] = await Promise.all([
    isId(a.docId) ? doctorModel.findById(a.docId).select('-password -slots_booked').lean() : null,
    isId(a.userId) ? userModel.findById(a.userId).select('-password').lean() : null,
  ])
  const set = {}
  if (!a.docData?.name && doc) set.docData = doc
  if (!a.userData?.name && user) set.userData = user
  if (a.amount == null && doc) set.amount = doc.fees
  if (!raw.docId && a.docId) set.docId = a.docId
  if (!raw.slotTime && a.slotTime) set.slotTime = a.slotTime
  if (a.date == null) set.date = a._id.getTimestamp().getTime()

  if (!a.docData?.name && !doc) stats.orphan.push(String(a._id) + ' (doctor no longer exists)')
  if (!a.userData?.name && !user) stats.orphan.push(String(a._id) + ' (user no longer exists)')

  if (Object.keys(set).length) {
    stats.fixable++
    if (apply) {
      await appointmentModel.updateOne({ _id: a._id }, { $set: set })
      stats.fixed++
    }
  }
  if (!a.slotDate || !a.slotTime) {
    stats.noSlot.push(String(a._id))
    if (apply && closeBroken && !a.payment && !a.cancelled) {
      await appointmentModel.updateOne({ _id: a._id }, { $set: { cancelled: true, cancelReason: 'Incomplete record closed by maintenance' } })
      stats.closed++
    }
  }
}

console.log(apply ? `Repaired: ${stats.fixed}` : `Can be repaired (run with --apply): ${stats.fixable}`)
console.log(`Missing slot date or time (cannot be recovered): ${stats.noSlot.length}`, stats.noSlot.slice(0, 20))
console.log(`Missing doctor or user record: ${stats.orphan.length}`, stats.orphan.slice(0, 20))
if (closeBroken) console.log(`Closed unusable unpaid records: ${stats.closed}`)
if (!apply) console.log('Dry run only: nothing was changed.')
await mongoose.disconnect()
