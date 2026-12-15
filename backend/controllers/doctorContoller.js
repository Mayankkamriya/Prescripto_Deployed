import doctorModel from '../models/doctorModel.js'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import appointmentModel from '../models/appointmentModel.js'
import { cacheGet, cacheSet, cacheVersion, cacheBump } from '../services/cache.js'
import { getRedis } from '../config/redis.js'
import { getPagination, pageInfo, encodeData, buildAppointmentFilter, findAppointments, nearbySlotDates, escapeRegex } from '../utils/helpers.js'
import { cancelAppointmentAtomic } from '../services/appointmentService.js'
import { withDetails } from '../services/appointmentView.js'

const changeAvailablity = async (req, res) => {
  try {
    const { docId } = req.body
    const docData = await doctorModel.findById(docId)
    if (!docData) {
      return res.json({ success: false, message: 'Doctor not found' })
    }

    await doctorModel.findByIdAndUpdate(docId, { available: !docData.available })
    await cacheBump('doctors')
    res.json({ success: true, message: 'Availablity changes' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// The slot picker needs to know which times are taken: build `slots_booked` from the active appointments of the
// coming days, only for the doctors asked for (so the list does not scan everybody's appointments).
const withBookedSlots = async (doctors) => {
  const ids = doctors.map((d) => String(d._id))
  const booked = ids.length
    ? await appointmentModel.aggregate([
        { $match: { cancelled: false, docId: { $in: ids }, slotDate: { $in: nearbySlotDates(-1, 8) } } },
        { $group: { _id: { docId: '$docId', slotDate: '$slotDate' }, times: { $push: '$slotTime' } } },
      ])
    : []
  const slotsByDoctor = {}
  for (const row of booked) {
    slotsByDoctor[row._id.docId] = slotsByDoctor[row._id.docId] || {}
    slotsByDoctor[row._id.docId][row._id.slotDate] = row.times
  }
  doctors.forEach((doctor) => { doctor.slots_booked = slotsByDoctor[String(doctor._id)] || {} })
  return doctors
}

// public doctors list.
// With ?limit= it is paged and filtered on the server (speciality, search, available=true, sort=low|high, exclude=id)
// and sends only what a card needs, so a page loads quickly however many doctors exist.
// Without ?limit it returns everything with slots, as before (kept so an older website version keeps working).
const doctorList = async (req, res) => {
  try {
    if (!req.query.limit) {
      const doctors = await doctorModel.find({}).select(['-password', '-email', '-slots_booked']).lean()
      await withBookedSlots(doctors)
      return res.json({ success: true, data: encodeData(doctors) })
    }

    const { page, limit, skip } = getPagination(req.query, 12)
    const { speciality, search, available, sort, exclude } = req.query
    const filter = {}
    if (speciality) filter.speciality = String(speciality)
    if (available === 'true') filter.available = true
    if (exclude) filter._id = { $ne: exclude }
    if (search) {
      const rx = new RegExp(escapeRegex(String(search).slice(0, 60)), 'i')
      filter.$or = [{ name: rx }, { speciality: rx }]
    }
    // the same pages are asked for again and again: answer from Redis when we can (cacheBump() empties it when doctors change)
    const cacheKey = `doctors:list:${await cacheVersion('doctors')}:${JSON.stringify({ page, limit, speciality: speciality || '', search: search || '', available: available === 'true', sort: sort || '', exclude: exclude || '' })}`
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=120') // the CDN may also keep it for a short while
    const cached = await cacheGet(cacheKey)
    if (cached) {
      res.setHeader('X-Cache', 'HIT')
      return res.type('json').send(cached)
    }

    const order = sort === 'low' ? { fees: 1, _id: 1 } : sort === 'high' ? { fees: -1, _id: 1 } : { _id: 1 }

    const [doctors, total] = await Promise.all([
      doctorModel.find(filter).sort(order).skip(skip).limit(limit).select('name image speciality available fees experience degree').lean(),
      doctorModel.countDocuments(filter),
    ])

    const body = JSON.stringify({ success: true, data: encodeData(doctors), ...pageInfo(total, page, limit) })
    await cacheSet(cacheKey, body, 30)
    res.setHeader('X-Cache', getRedis() ? 'MISS' : 'BYPASS')
    res.type('json').send(body)
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// one doctor with the booked slots of the coming days (used by the booking page; never cached because slots change)
const doctorById = async (req, res) => {
  try {
    const doctor = await doctorModel.findById(req.params.id).select(['-password', '-email', '-slots_booked']).lean()
    if (!doctor) return res.json({ success: false, message: 'Doctor not found' })
    await withBookedSlots([doctor])
    res.json({ success: true, data: encodeData(doctor) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

//API for doctor login
const loginDoctor = async (req, res) => {
  try {
    const { email, password } = req.body
    const doctor = await doctorModel.findOne({ email })

    if (!doctor) {
      return res.json({ success: false, message: 'Doctor not exist' })
    }

    const isMatch = await bcrypt.compare(password, doctor.password)

    if (isMatch) {
      const token = jwt.sign({ id: doctor._id }, process.env.JWT_SECRET, { expiresIn: '7d' })
      res.json({ success: true, token })
    } else {
      res.json({ success: false, message: 'Invalid Credentials' })
    }
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// API to get doctor appointments for doctor pannel (paginated)
const appointmentsDoctors = async (req, res) => {
  try {
    const { docId } = req.body
    const { page, limit, skip } = getPagination(req.query, 10)

    const filter = buildAppointmentFilter(req.query, { docId })

    const { appointments, total } = await findAppointments(appointmentModel, filter, { ...req.query, docId: undefined }, skip, limit)
    res.json({ success: true, appointments: await withDetails(appointments), ...pageInfo(total, page, limit) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

//API to mark appointment complete for doctor panel
const appointmentComplete = async (req, res) => {
  try {
    const { docId, appointmentId } = req.body
    const appointmentData = await appointmentModel.findById(appointmentId)

    if (!appointmentData || appointmentData.docId !== docId) {
      return res.json({ success: false, message: 'Mark Failed' })
    }
    if (appointmentData.cancelled) {
      return res.json({ success: false, message: 'Appointment is cancelled' })
    }
    if (!appointmentData.payment && appointmentData.expiresAt) {
      return res.json({ success: false, message: 'Appointment is not paid yet' })
    }

    await appointmentModel.findByIdAndUpdate(appointmentId, { isCompleted: true })
    return res.json({ success: true, message: 'Appointment Completed' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

//API to cancel appointment for doctor panel (a paid appointment is refunded)
const appointmentCancel = async (req, res) => {
  try {
    const { docId, appointmentId } = req.body
    const cancelled = await cancelAppointmentAtomic({ _id: appointmentId, docId }, 'The doctor cancelled this appointment')

    if (!cancelled) {
      return res.json({ success: false, message: 'Cancellation Failed' })
    }
    return res.json({ success: true, message: cancelled.payment ? 'Appointment Cancelled, payment is being refunded' : 'Appointment Cancelled' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

//API to get dashbord data for doctor panel
const doctorDashboard = async (req, res) => {
  try {
    const { docId } = req.body

    const [earningsResult, appointments, patients, latest] = await Promise.all([
      appointmentModel.aggregate([
        { $match: { docId, $or: [{ isCompleted: true }, { payment: true }] } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      appointmentModel.countDocuments({ docId }),
      appointmentModel.distinct('userId', { docId }),
      appointmentModel.find({ docId }).sort({ date: -1 }).limit(5).select('-paymentDetails.mockState -paymentDetails.redirectUrl')
    ])

    res.json({
      success: true,
      dashData: {
        earnings: earningsResult[0]?.total || 0,
        appointments,
        patients: patients.length,
        latestAppoitnments: await withDetails(latest)
      }
    })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// API to get doctor profile from Doctor Panel
const doctorProfile = async (req, res) => {
  try {
    const { docId } = req.body
    const ProfileData = await doctorModel.findById(docId).select('-password')

    res.json({ success: true, ProfileData })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// API to get update profile from Doctor Panel
const updateDoctorProfile = async (req, res) => {
  try {
    const { docId, fees, address, available } = req.body
    await doctorModel.findByIdAndUpdate(docId, { fees, address, available })
    await cacheBump('doctors')

    res.json({ success: true, message: 'Profile Updated' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

export {changeAvailablity,doctorList, doctorById, loginDoctor,
   appointmentsDoctors, appointmentComplete,
   appointmentCancel, doctorDashboard, doctorProfile,
   updateDoctorProfile }
