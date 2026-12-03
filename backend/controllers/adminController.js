import validator from "validator"
import bcrypt from "bcrypt"
import { uploadBuffer } from "../config/cloudinary.js"
import doctorModel from "../models/doctorModel.js";
import jwt from 'jsonwebtoken'
import appointmentModel from "../models/appointmentModel.js";
import userModel from "../models/userModel.js";
import { getPagination, pageInfo, buildAppointmentFilter } from "../utils/helpers.js";
import { cancelAppointmentAtomic } from "../services/appointmentService.js";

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

    if (email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
      const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' })
      res.json({ success: true, token })
    } else {
      res.json({ success: false, message: "Invalid Credential" })
    }
  } catch (error) {
    console.error('Error authenticate admin:', error);
    return res.status(500).json({ success: false, message: 'Failed to authenticate admin', error: error.message });
  }
}

// API to get all doctors list for admin panel
export const allDoctors = async (req, res) => {
  try {
    const doctors = await doctorModel.find({}).select('-password -slots_booked')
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

    const filter = buildAppointmentFilter(req.query)

    const [appointments, total] = await Promise.all([
      appointmentModel.find(filter).sort({ date: -1 }).skip(skip).limit(limit).select('-paymentDetails.mockState -paymentDetails.redirectUrl'),
      appointmentModel.countDocuments(filter)
    ])
    res.json({ success: true, appointments, ...pageInfo(total, page, limit) })
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
}

// API for appointment cancellation (a paid appointment is refunded)
export const appointmentcancel = async (req, res) => {
  try {
    const { appointmentId } = req.body
    const cancelled = await cancelAppointmentAtomic({ _id: appointmentId }, 'The appointment was cancelled by the hospital')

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
    const appointmentData = await appointmentModel.findById(appointmentId)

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
    const [doctors, patients, appointments, latestAppointments] = await Promise.all([
      doctorModel.countDocuments({}),
      userModel.countDocuments({}),
      appointmentModel.countDocuments({}),
      appointmentModel.find({}).sort({ date: -1 }).limit(5).select('-paymentDetails.mockState -paymentDetails.redirectUrl')
    ])

    res.json({ success: true, dashData: { doctors, appointments, patients, latestAppointments } })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}
