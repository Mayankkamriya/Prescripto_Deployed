import doctorModel from '../models/doctorModel.js'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import appointmentModel from '../models/appointmentModel.js'
import { getPagination, pageInfo, encodeData, buildAppointmentFilter, nearbySlotDates } from '../utils/helpers.js'
import { cancelAppointmentAtomic } from '../services/appointmentService.js'
import { withDetails } from '../services/appointmentView.js'
import hospitalModel from '../models/hospitalModel.js'

const changeAvailablity = async (req, res) => {
  try {
    const { docId } = req.body
    const docData = await doctorModel.findById(docId)
    if (!docData) {
      return res.json({ success: false, message: 'Doctor not found' })
    }

    await doctorModel.findByIdAndUpdate(docId, { available: !docData.available })
    res.json({ success: true, message: 'Availablity changes' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// public doctors list (all doctors, the website paginates it on screen).
// Each doctor gets `slots_booked` built from the active appointments of the coming days,
// so the slot picker works without a second copy of the data stored on the doctor.
const doctorList = async (req, res) => {
  try {
    // doctors of a hospital that was switched off are not shown to patients
    const hospitals = await hospitalModel.find({}).select('name active').lean()
    const inactive = hospitals.filter((h) => !h.active).map((h) => String(h._id))
    const hospitalNames = new Map(hospitals.map((h) => [String(h._id), h.name]))
    const doctors = await doctorModel.find(inactive.length ? { hospitalId: { $nin: inactive } } : {}).select(['-password', '-email', '-slots_booked']).lean()
    doctors.forEach((doctor) => { doctor.hospitalName = hospitalNames.get(String(doctor.hospitalId)) || '' })

    const booked = await appointmentModel.aggregate([
      { $match: { cancelled: false, slotDate: { $in: nearbySlotDates(-1, 8) } } },
      { $group: { _id: { docId: '$docId', slotDate: '$slotDate' }, times: { $push: '$slotTime' } } },
    ])
    const slotsByDoctor = {}
    for (const row of booked) {
      slotsByDoctor[row._id.docId] = slotsByDoctor[row._id.docId] || {}
      slotsByDoctor[row._id.docId][row._id.slotDate] = row.times
    }
    doctors.forEach((doctor) => { doctor.slots_booked = slotsByDoctor[String(doctor._id)] || {} })

    res.json({ success: true, data: encodeData(doctors) });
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

    const [appointments, total] = await Promise.all([
      appointmentModel.find(filter).sort({ date: -1 }).skip(skip).limit(limit).select('-paymentDetails.mockState -paymentDetails.redirectUrl'),
      appointmentModel.countDocuments(filter)
    ])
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

    res.json({ success: true, message: 'Profile Updated' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

export {changeAvailablity,doctorList, loginDoctor,
   appointmentsDoctors, appointmentComplete,
   appointmentCancel, doctorDashboard, doctorProfile,
   updateDoctorProfile }
