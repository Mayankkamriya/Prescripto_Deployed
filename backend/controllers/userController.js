import bcrypt from 'bcrypt'
import userModel from '../models/userModel.js'
import doctorModel from '../models/doctorModel.js'
import appointmentModel from '../models/appointmentModel.js'
import { uploadBuffer } from '../config/cloudinary.js'
import jwt from 'jsonwebtoken';
import validator from 'validator'
import { getPagination, pageInfo, encodeData, buildAppointmentFilter, slotToTimestamp } from '../utils/helpers.js'
import { HOLD_MINUTES, cancelAppointmentAtomic } from '../services/appointmentService.js'
import { withDetails } from '../services/appointmentView.js'
import hospitalModel from '../models/hospitalModel.js'
import { notifyBookingReserved, notifyRescheduled } from '../services/emailService.js'

const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' })

//API to register user
const registerUser = async (req, res) => {
    try {
        const { name, email, password } = req.body

        if (!name || !password || !email) {
            return res.json({ success: false, message: "Missing Details" })
        }

        if (!validator.isEmail(email)) {
            return res.json({ success: false, message: "enter a valid email" })
        }

        if (password.length < 8) {
            return res.json({ success: false, message: "enter a strong password of atleast 8 character" })
        }

        const existing = await userModel.findOne({ email })
        if (existing) {
            return res.json({ success: false, message: "Email is already registered" })
        }

        // hashing user password
        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(password, salt)

        const newUser = new userModel({ name, email, password: hashedPassword })
        const user = await newUser.save()

        res.json({ success: true, token: signToken(user._id) })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API for user login
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body
        const user = await userModel.findOne({ email })

        if (!user) {
            return res.json({ success: false, message: 'User does not exist' })
        }

        const isMatch = await bcrypt.compare(password, user.password)

        if (isMatch) {
            res.json({ success: true, token: signToken(user._id) })
        } else {
            res.json({ success: false, message: "Invalid credentials" })
        }
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to get user profile data
const getProfile = async (req, res) => {
    try {
        const { userId } = req.body
        const userData = await userModel.findById(userId).select('-password')

        res.json({ success: true, data: encodeData(userData) });
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to update user profile
const updateProfile = async (req, res) => {
    try {
        const { userId, name, phone, address, dob, gender } = req.body
        const imageFile = req.file

        if (!name || !phone || !dob || !gender) {
            return res.json({ success: false, message: "Data Missing" })
        }

        const update = { name, phone, dob, gender }
        if (address) update.address = JSON.parse(address)
        if (imageFile) update.image = await uploadBuffer(imageFile.buffer)

        await userModel.findByIdAndUpdate(userId, update)
        res.json({ success: true, message: "Profile Updated" })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to book Appointment.
// The slot is protected by a unique database index (one active appointment per doctor/date/time), so two
// people can never hold the same slot. The slot is held for HOLD_MINUTES while the patient pays.
const bookAppointment = async (req, res) => {
    try {
        const { userId, docId, slotDate, slotTime } = req.body

        const slotAt = slotToTimestamp(slotDate, slotTime)
        if (!docId || isNaN(slotAt)) {
            return res.json({ success: false, message: 'Invalid slot' })
        }
        if (slotAt < Date.now() - 5 * 60000 || slotAt > Date.now() + 9 * 86400000) {
            return res.json({ success: false, message: 'This slot is not open for booking' })
        }

        const userData = await userModel.findById(userId).select('-password')
        if (!userData) {
            return res.json({ success: false, message: 'User not found' })
        }

        const docData = await doctorModel.findById(docId).select('-password -slots_booked').lean()
        if (!docData) return res.json({ success: false, message: 'Doctor not found' })
        if (!docData.available) return res.json({ success: false, message: 'Doctor not available' })
        if (docData.hospitalId && !(await hospitalModel.exists({ _id: docData.hospitalId, active: true }))) {
            return res.json({ success: false, message: 'This hospital is not taking bookings right now' })
        }

        // friendly early check (the unique index below is the real guarantee)
        const taken = await appointmentModel.exists({ docId, slotDate, slotTime, cancelled: false })
        if (taken) return res.json({ success: false, message: 'Slot not available' })

        let appointment
        try {
            appointment = await new appointmentModel({
                userId,
                docId,
                hospitalId: docData.hospitalId,
                userData,
                docData,
                amount: docData.fees,
                slotTime,
                slotDate,
                date: Date.now(),
                expiresAt: Date.now() + HOLD_MINUTES * 60000,
            }).save()
        } catch (saveError) {
            if (saveError.code === 11000) { // lost the race to another booking
                return res.json({ success: false, message: 'Slot not available' })
            }
            throw saveError
        }

        await notifyBookingReserved(appointment)

        res.json({
            success: true,
            message: 'Slot reserved',
            appointmentId: appointment._id,
            expiresAt: appointment.expiresAt,
        })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

//API to get user appointments for frontend my-appointments page (paginated, filterable)
const listAppointment = async (req, res) => {
    try {
        const { userId } = req.body
        const { page, limit, skip } = getPagination(req.query, 5)
        const filter = buildAppointmentFilter(req.query, { userId })

        const [appointments, total] = await Promise.all([
            appointmentModel.find(filter)
                .select('-userData -docData.slots_booked -docData.fees -docData.experience -docData.email -docData.degree -docData.about -paymentDetails.mockState -paymentDetails.redirectUrl -paymentDetails.orderId -reminderSent')
                .sort({ date: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            appointmentModel.countDocuments(filter)
        ])

        res.json({ success: true, data: encodeData(appointments), ...pageInfo(total, page, limit) });
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to cancel appointment (a paid appointment is refunded)
const cancelAppointment = async (req, res) => {
    try {
        const { userId, appointmentId } = req.body

        const cancelled = await cancelAppointmentAtomic({ _id: appointmentId, userId }, 'You cancelled this appointment')
        if (!cancelled) {
            const existing = await appointmentModel.findById(appointmentId)
            if (!existing || existing.userId !== userId) return res.json({ success: false, message: 'Appointment not found' })
            if (existing.isCompleted) return res.json({ success: false, message: 'Appointment is already completed' })
            return res.json({ success: false, message: 'Appointment is already cancelled' })
        }

        res.json({
            success: true,
            message: cancelled.payment ? 'Appointment cancelled, your payment will be refunded' : 'Appointment Cancelled',
        })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

const MAX_RESCHEDULES = 2
const MIN_NOTICE_MS = 2 * 3600000 // an appointment cannot be moved in its last 2 hours

// API to move an appointment to another slot of the same doctor (the fee stays the same, so no refund is needed).
// The unique slot index decides races, exactly like a new booking.
const rescheduleAppointment = async (req, res) => {
    try {
        const { userId, appointmentId, slotDate, slotTime } = req.body

        const current = await appointmentModel.findById(appointmentId)
        if (!current || current.userId !== userId) return res.json({ success: false, message: 'Appointment not found' })
        if (current.cancelled) return res.json({ success: false, message: 'Appointment is cancelled' })
        if (current.isCompleted) return res.json({ success: false, message: 'Appointment is already completed' })
        if ((current.rescheduleCount || 0) >= MAX_RESCHEDULES) {
            return res.json({ success: false, message: `An appointment can be rescheduled only ${MAX_RESCHEDULES} times` })
        }
        if (current.slotDate === slotDate && current.slotTime === slotTime) {
            return res.json({ success: false, message: 'Please choose a different slot' })
        }

        const oldAt = slotToTimestamp(current.slotDate, current.slotTime)
        if (!isNaN(oldAt) && oldAt - Date.now() < MIN_NOTICE_MS) {
            return res.json({ success: false, message: 'This appointment starts soon and can no longer be moved' })
        }

        const newAt = slotToTimestamp(slotDate, slotTime)
        if (isNaN(newAt) || newAt < Date.now() + 5 * 60000 || newAt > Date.now() + 9 * 86400000) {
            return res.json({ success: false, message: 'This slot is not open for booking' })
        }

        const doctor = await doctorModel.findById(current.docId).select('available').lean()
        if (!doctor?.available) return res.json({ success: false, message: 'Doctor not available' })
        if (await appointmentModel.exists({ docId: current.docId, slotDate, slotTime, cancelled: false })) {
            return res.json({ success: false, message: 'Slot not available' })
        }

        let updated
        try {
            updated = await appointmentModel.findOneAndUpdate(
                { _id: appointmentId, userId, cancelled: false, isCompleted: false, slotDate: current.slotDate, slotTime: current.slotTime, rescheduleCount: { $lt: MAX_RESCHEDULES } },
                {
                    $set: {
                        slotDate, slotTime, reminderSent: false,
                        // an unpaid appointment gets a fresh payment hold on its new slot
                        ...(current.payment ? {} : { expiresAt: Date.now() + HOLD_MINUTES * 60000 }),
                    },
                    $inc: { rescheduleCount: 1 },
                    $push: { rescheduleHistory: { slotDate: current.slotDate, slotTime: current.slotTime, at: Date.now() } },
                },
                { new: true }
            )
        } catch (saveError) {
            if (saveError.code === 11000) return res.json({ success: false, message: 'Slot not available' })
            throw saveError
        }
        if (!updated) return res.json({ success: false, message: 'The appointment changed, please refresh and try again' })

        await notifyRescheduled(updated, current)

        res.json({ success: true, message: 'Appointment rescheduled', slotDate, slotTime, expiresAt: updated.expiresAt })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: 'Could not reschedule the appointment' })
    }
}

// API to get the invoice of a paid appointment (shown as a printable page in the frontend)
const getInvoice = async (req, res) => {
    try {
        const { userId } = req.body
        const found = await appointmentModel.findById(String(req.query.appointmentId)).lean()
        if (!found || found.userId !== userId) return res.json({ success: false, message: 'Appointment not found' })
        if (!found.payment) return res.json({ success: false, message: 'An invoice is available after payment' })

        const [a] = await withDetails([found])
        const paidAt = a.paymentDetails?.date || a.date
        const month = new Date(paidAt).toISOString().slice(0, 7).replace('-', '')
        res.json({
            success: true,
            invoice: {
                number: `INV-${month}-${String(a._id).slice(-6).toUpperCase()}`,
                issuedAt: paidAt,
                patient: { name: a.userData?.name, email: a.userData?.email, phone: a.userData?.phone },
                doctor: { name: a.docData?.name, speciality: a.docData?.speciality },
                slotDate: a.slotDate,
                slotTime: a.slotTime,
                amount: a.amount,
                transactionId: a.paymentDetails?.transactionId,
                cancelled: !!a.cancelled,
                refund: a.refund?.state ? { state: a.refund.state, amount: a.refund.amount ?? a.amount, date: a.refund.date } : undefined,
            },
        })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: 'Could not load the invoice' })
    }
}

export {registerUser, loginUser, getProfile, updateProfile,
    bookAppointment, listAppointment, cancelAppointment, rescheduleAppointment, getInvoice }
