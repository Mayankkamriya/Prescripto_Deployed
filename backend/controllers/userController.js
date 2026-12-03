import bcrypt from 'bcrypt'
import userModel from '../models/userModel.js'
import doctorModel from '../models/doctorModel.js'
import appointmentModel from '../models/appointmentModel.js'
import { uploadBuffer } from '../config/cloudinary.js'
import jwt from 'jsonwebtoken';
import validator from 'validator'
import { getPagination, pageInfo, encodeData, releaseSlot } from '../utils/helpers.js'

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

// API to book Appointment
const bookAppointment = async (req, res) => {
    try {
        const { userId, docId, slotDate, slotTime } = req.body

        if (!docId || !/^\d{1,2}_\d{1,2}_\d{4}$/.test(slotDate || '') || !slotTime) {
            return res.json({ success: false, message: 'Invalid slot' })
        }

        const userData = await userModel.findById(userId).select('-password')
        if (!userData) {
            return res.json({ success: false, message: 'User not found' })
        }

        // reserve the slot atomically, so two people can never book the same slot
        const slotKey = `slots_booked.${slotDate}`
        const docData = await doctorModel.findOneAndUpdate(
            { _id: docId, available: true, [slotKey]: { $ne: slotTime } },
            { $push: { [slotKey]: slotTime } },
            { new: true }
        ).select('-password -slots_booked').lean()

        if (!docData) {
            const doctor = await doctorModel.findById(docId)
            if (!doctor) return res.json({ success: false, message: 'Doctor not found' })
            if (!doctor.available) return res.json({ success: false, message: 'Doctor not available' })
            return res.json({ success: false, message: 'Slot not available' })
        }

        try {
            await new appointmentModel({
                userId,
                docId,
                userData,
                docData,
                amount: docData.fees,
                slotTime,
                slotDate,
                date: Date.now()
            }).save()
        } catch (saveError) {
            await releaseSlot(doctorModel, docId, slotDate, slotTime) // undo the reservation
            throw saveError
        }

        res.json({ success: true, message: 'Appointment Booked' })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

//API to get user appointments for frontend my-appointments page (paginated)
const listAppointment = async (req, res) => {
    try {
        const { userId } = req.body
        const { page, limit, skip } = getPagination(req.query, 5)

        const [appointments, total] = await Promise.all([
            appointmentModel.find({ userId })
                .select('-userData -docData.slots_booked -docData.fees -docData.experience -docData.email -docData.degree -docData.about -paymentDetails.mockState')
                .sort({ date: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            appointmentModel.countDocuments({ userId })
        ])

        res.json({ success: true, data: encodeData(appointments), ...pageInfo(total, page, limit) });
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to cancel appointment
const cancelAppointment = async (req, res) => {
    try {
        const { userId, appointmentId } = req.body
        const appointmentData = await appointmentModel.findById(appointmentId)

        if (!appointmentData) {
            return res.json({ success: false, message: 'Appointment not found' })
        }

        // verify appointment user
        if (appointmentData.userId !== userId) {
            return res.json({ success: false, message: 'Unauthorized action' })
        }

        if (appointmentData.cancelled) {
            return res.json({ success: false, message: 'Appointment is already cancelled' })
        }
        if (appointmentData.isCompleted) {
            return res.json({ success: false, message: 'Appointment is already completed' })
        }

        await appointmentModel.findByIdAndUpdate(appointmentId, { cancelled: true })

        // releasing doctor slot
        const { docId, slotDate, slotTime } = appointmentData
        await releaseSlot(doctorModel, docId, slotDate, slotTime)

        res.json({ success: true, message: 'Appointment Cancelled' })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

export {registerUser, loginUser, getProfile, updateProfile,
    bookAppointment, listAppointment, cancelAppointment }
