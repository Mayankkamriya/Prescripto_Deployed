import validator from "validator"
import bcrypt from "bcrypt"
import { uploadBuffer } from "../config/cloudinary.js"
import doctorModel from "../models/doctorModel.js";
import jwt from 'jsonwebtoken'
import appointmentModel from "../models/appointmentModel.js";
import userModel from "../models/userModel.js";
import { getPagination, pageInfo, buildAppointmentFilter } from "../utils/helpers.js";
import { cancelAppointmentAtomic } from "../services/appointmentService.js";
import { withDetails } from "../services/appointmentView.js";
import hospitalModel from "../models/hospitalModel.js";
import { adminScope, isSuperAdmin } from "../utils/scope.js";

export const addDoctor = async (req, res) => {
  try {
    const { name, email, password, speciality, degree, experience, about, fees, address } = req.body;
    const image = req.file; // Image will be here if uploaded using multer

    // check for all data to add doctor
    if (!name || !email || !password || !speciality || !degree || !experience || !about || !fees || !address) {
      return res.json({ success: false, message: "Missing Detail" })
    }

    // validating email format
    if (!validator.isEmail(email)) {
      return res.json({ success: false, message: "Please enter valid email" })
    }

    // validating strong password
    if (password.length < 8) {
      return res.json({ success: false, message: "Please enter a strong password (at least 8 characters)" })
    }

    if (!image) {
      return res.json({ success: false, message: "Missing image file" });
    }

    let parsedAddress
    try {
      parsedAddress = JSON.parse(address)
    } catch {
      return res.json({ success: false, message: "Invalid address" })
    }

    if (await doctorModel.findOne({ email })) {
      return res.json({ success: false, message: "A doctor with this email already exists" })
    }

    // a hospital admin adds doctors to their own hospital; the super admin chooses the hospital
    const hospitalId = isSuperAdmin(req) ? (req.body.hospitalId || undefined) : req.admin.hospitalId
    if (hospitalId) {
      const hospital = /^[a-f\d]{24}$/i.test(String(hospitalId)) ? await hospitalModel.findById(hospitalId).select('_id').lean() : null
      if (!hospital) return res.json({ success: false, message: "Hospital not found" })
    }

    // hashing doctor password
    const salt = await bcrypt.genSalt(10)
    const hashedPassword = await bcrypt.hash(password, salt)

    // upload image to cloudinary (from memory)
    const imageUrl = await uploadBuffer(image.buffer)

    const newDoctor = new doctorModel({
      image: imageUrl,
      name,
      email,
      password: hashedPassword,
      speciality,
      degree,
      experience,
      about,
      fees: Number(fees),
      address: parsedAddress,
      hospitalId: hospitalId ? String(hospitalId) : undefined,
      date: Date.now()
    })
    await newDoctor.save() // save data in DataBase

    return res.status(201).json({ success: true, message: 'Doctor added successfully!' });
  } catch (error) {
    console.error('Error adding doctor:', error);
    return res.status(500).json({ success: false, message: 'Failed to add doctor', error: error.message });
  }
};

export const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body

    // the platform owner (credentials in the environment)
    if (email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
      const token = jwt.sign({ role: 'superadmin' }, process.env.JWT_SECRET, { expiresIn: '1d' })
      return res.json({ success: true, token, role: 'superadmin', hospitalName: 'All hospitals' })
    }

    // the admin of one hospital (credentials stored in the database)
    const hospital = await hospitalModel.findOne({ adminEmail: String(email || '').trim().toLowerCase() })
    // always run bcrypt, so a wrong email and a wrong password take the same time
    const hash = hospital?.adminPassword || '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidi'
    const match = await bcrypt.compare(String(password || ''), hash).catch(() => false)
    if (hospital && match) {
      if (!hospital.active) return res.json({ success: false, message: "This hospital account is not active. Please contact the platform admin." })
      const token = jwt.sign({ role: 'admin', hid: String(hospital._id) }, process.env.JWT_SECRET, { expiresIn: '1d' })
      return res.json({ success: true, token, role: 'admin', hospitalName: hospital.name })
    }
    res.json({ success: false, message: "Invalid Credential" })
  } catch (error) {
    console.error('Error authenticate admin:', error);
    return res.status(500).json({ success: false, message: 'Failed to authenticate admin', error: error.message });
  }
}

// API to get all doctors list for admin panel
export const allDoctors = async (req, res) => {
  try {
    const doctors = await doctorModel.find(adminScope(req, req.body?.hospitalId)).select('-password -slots_booked').lean()

    // the super admin sees which hospital each doctor belongs to
    if (isSuperAdmin(req)) {
      const hospitals = await hospitalModel.find({}).select('name').lean()
      const names = new Map(hospitals.map((h) => [String(h._id), h.name]))
      for (const d of doctors) d.hospitalName = names.get(String(d.hospitalId)) || ''
    }
    res.json({ success: true, doctors })
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

//API to get all appointments list (paginated)
export const appointmentsAdmin = async (req, res) => {
  try {
    const { page, limit, skip } = getPagination(req.query, 10)

    const filter = buildAppointmentFilter(req.query, adminScope(req, req.query.hospitalId))

    const [appointments, total] = await Promise.all([
      appointmentModel.find(filter).sort({ date: -1 }).skip(skip).limit(limit).select('-paymentDetails.mockState -paymentDetails.redirectUrl'),
      appointmentModel.countDocuments(filter)
    ])
    res.json({ success: true, appointments: await withDetails(appointments), ...pageInfo(total, page, limit) })
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
}

// API for appointment cancellation (a paid appointment is refunded)
export const appointmentcancel = async (req, res) => {
  try {
    const { appointmentId } = req.body
    const cancelled = await cancelAppointmentAtomic({ _id: appointmentId, ...adminScope(req) }, 'The appointment was cancelled by the hospital')

    if (!cancelled) {
      return res.json({ success: false, message: "Appointment not found or already closed" })
    }
    res.json({ success: true, message: cancelled.payment ? 'Appointment cancelled, payment is being refunded' : 'Appointment Cancelled' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// API for appointment complete
export const appointmentcomplete = async (req, res) => {
  try {
    const { appointmentId } = req.body
    const appointmentData = await appointmentModel.findOne({ _id: appointmentId, ...adminScope(req) })

    if (!appointmentData) {
      return res.json({ success: false, message: "Appointment not found" });
    }
    if (appointmentData.cancelled) {
      return res.json({ success: false, message: "Appointment is cancelled" });
    }
    if (!appointmentData.payment && appointmentData.expiresAt) {
      return res.json({ success: false, message: "Appointment is not paid yet" });
    }
    await appointmentModel.findByIdAndUpdate(appointmentId, { isCompleted: true })

    res.json({ success: true, message: 'Appointment complete' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

//API to get dashboard data for admin panel
export const adminDashboard = async (req, res) => {
  try {
    const scope = adminScope(req, req.query?.hospitalId)
    const [doctors, patients, appointments, latestAppointments] = await Promise.all([
      doctorModel.countDocuments(scope),
      // patients are accounts of the whole platform, so a hospital counts the patients who booked with it
      req.admin.role === 'admin' ? appointmentModel.distinct('userId', scope).then((ids) => ids.length) : userModel.countDocuments({}),
      appointmentModel.countDocuments(scope),
      appointmentModel.find(scope).sort({ date: -1 }).limit(5).select('-paymentDetails.mockState -paymentDetails.redirectUrl')
    ])

    res.json({ success: true, dashData: { doctors, appointments, patients, latestAppointments: await withDetails(latestAppointments) } })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// Payments and booking analytics for the admin dashboard (last `days` days, default 30)
export const adminAnalytics = async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days) || 30, 7), 90)
    const offsetMin = Number(process.env.APP_TZ_OFFSET_MIN ?? 330)
    const tz = `${offsetMin < 0 ? '-' : '+'}${String(Math.floor(Math.abs(offsetMin) / 60)).padStart(2, '0')}:${String(Math.abs(offsetMin) % 60).padStart(2, '0')}`
    const since = Date.now() - days * 86400000
    const day = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: { $toDate: field }, timezone: tz } })
    const paidAt = { $ifNull: ['$paymentDetails.date', '$date'] }

    const scope = adminScope(req, req.query.hospitalId)
    const [r] = await appointmentModel.aggregate([{ $match: scope }, {
      $facet: {
        revenue: [
          { $match: { payment: true } },
          { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ],
        revenueRange: [
          { $match: { payment: true, $expr: { $gte: [paidAt, since] } } },
          { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ],
        refunds: [
          { $match: { 'refund.state': { $exists: true } } },
          { $group: { _id: '$refund.state', count: { $sum: 1 }, amount: { $sum: { $ifNull: ['$refund.amount', '$amount'] } } } },
        ],
        status: [
          { $group: {
            _id: {
              $switch: { branches: [
                { case: '$cancelled', then: 'cancelled' },
                { case: '$isCompleted', then: 'completed' },
                { case: '$payment', then: 'upcoming' },
              ], default: 'unpaid' },
            },
            count: { $sum: 1 },
          } },
        ],
        paymentStates: [
          { $match: { 'paymentDetails.state': { $exists: true } } },
          { $group: { _id: '$paymentDetails.state', count: { $sum: 1 } } },
        ],
        bookingsByDay: [
          { $match: { date: { $gte: since } } },
          { $group: { _id: day('$date'), bookings: { $sum: 1 } } },
        ],
        revenueByDay: [
          { $match: { payment: true, $expr: { $gte: [paidAt, since] } } },
          { $group: { _id: day(paidAt), revenue: { $sum: '$amount' }, paid: { $sum: 1 } } },
        ],
        topDoctors: [
          { $match: { payment: true } },
          { $group: { _id: '$docId', name: { $first: '$docData.name' }, revenue: { $sum: '$amount' }, paid: { $sum: 1 } } },
          { $sort: { revenue: -1 } },
          { $limit: 5 },
        ],
      },
    }])

    const sum = (rows, key = 'count') => (rows || []).reduce((n, x) => n + (x[key] || 0), 0)
    const byKey = (rows, key = 'count') => Object.fromEntries((rows || []).map((x) => [x._id, x[key]]))
    const bookings = byKey(r.bookingsByDay, 'bookings')
    const revenue = byKey(r.revenueByDay, 'revenue')

    // one point per day, including days with no activity
    const series = []
    for (let i = days - 1; i >= 0; i--) {
      const key = new Date(Date.now() + offsetMin * 60000 - i * 86400000).toISOString().slice(0, 10)
      series.push({ date: key, bookings: bookings[key] || 0, revenue: revenue[key] || 0 })
    }

    // names for doctors whose appointment records have no copied doctor details
    const unnamed = r.topDoctors.filter((d) => !d.name && /^[a-f\d]{24}$/i.test(String(d._id)))
    if (unnamed.length) {
      const docs = await doctorModel.find({ _id: { $in: unnamed.map((d) => d._id) } }).select('name').lean()
      const names = new Map(docs.map((d) => [String(d._id), d.name]))
      for (const d of unnamed) d.name = names.get(String(d._id))
    }

    const refunds = r.refunds || []
    res.json({
      success: true,
      analytics: {
        days,
        totalRevenue: r.revenue[0]?.total || 0,
        paidAppointments: r.revenue[0]?.count || 0,
        rangeRevenue: r.revenueRange[0]?.total || 0,
        rangePaid: r.revenueRange[0]?.count || 0,
        refunded: { count: sum(refunds), amount: sum(refunds, 'amount'), byState: byKey(refunds) },
        status: byKey(r.status),
        paymentStates: byKey(r.paymentStates),
        series,
        topDoctors: r.topDoctors.map((d) => ({ id: d._id, name: d.name || 'Unknown doctor', revenue: d.revenue, paid: d.paid })),
      },
    })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// API for the admin to switch a doctor on or off. A hospital admin can only change their own doctors.
export const changeDoctorAvailability = async (req, res) => {
  try {
    const doctor = await doctorModel.findOne({ _id: req.body.docId, ...adminScope(req) })
    if (!doctor) return res.json({ success: false, message: 'Doctor not found' })
    await doctorModel.findByIdAndUpdate(doctor._id, { available: !doctor.available })
    res.json({ success: true, message: 'Availablity changes' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}
