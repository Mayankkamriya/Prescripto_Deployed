import bcrypt from 'bcrypt'
import userModel from '../models/userModel.js'
import doctorModel from '../models/doctorModel.js'
import appointmentModel from '../models/appointmentModel.js'
import { uploadBuffer } from '../config/cloudinary.js'
import jwt from 'jsonwebtoken';
import validator from 'validator'
import { getPagination, pageInfo, encodeData, buildAppointmentFilter, slotToTimestamp } from '../utils/helpers.js'
import { HOLD_MINUTES, cancelAppointmentAtomic } from '../services/appointmentService.js'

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

        // friendly early check (the unique index below is the real guarantee)
        const taken = await appointmentModel.exists({ docId, slotDate, slotTime, cancelled: false })
        if (taken) return res.json({ success: false, message: 'Slot not available' })

        let appointment
        try {
            appointment = await new appointmentModel({
                userId,
                docId,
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

export {registerUser, loginUser, getProfile, updateProfile,
    bookAppointment, listAppointment, cancelAppointment }
