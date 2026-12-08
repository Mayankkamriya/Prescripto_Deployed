import express from 'express'
import { doctorList, doctorById, loginDoctor, appointmentsDoctors, appointmentComplete, appointmentCancel, doctorDashboard, doctorProfile, updateDoctorProfile } from '../controllers/doctorContoller.js'
import { sendEmailAsDoctor } from '../controllers/emailController.js'
import authDoctor from '../middlewares/authDoctor.js'
import validate from '../middlewares/validate.js'
import rateLimit, { memoryLimit } from '../middlewares/rateLimit.js'
import { lightMaintenance } from '../middlewares/maintenance.js'
import { loginSchema, appointmentIdSchema, doctorUpdateProfileSchema, listQuerySchema, sendEmailSchema, doctorListQuerySchema, doctorIdParamSchema } from '../validators/schemas.js'

const doctorRouter = express.Router()

const authLimit = rateLimit({ name: 'doctor-auth', windowMs: 15 * 60 * 1000, max: 15, message: 'Too many attempts, please try again in 15 minutes' })

// public reads: a light per-address limit on top of the API-wide one
const publicRead = memoryLimit({ name: 'doctor-read', windowMs: 60 * 1000, max: 120, message: 'Too many requests, please slow down and try again in a minute' })
const writeLimit = rateLimit({ name: 'doctor-write', windowMs: 10 * 60 * 1000, max: 60, message: 'Too many actions, please wait a few minutes' })

doctorRouter.get('/list', publicRead, validate(doctorListQuerySchema, 'query'), lightMaintenance, doctorList)
doctorRouter.get('/by-id/:id', publicRead, (req, res, next) => validate(doctorIdParamSchema)({ body: req.params }, res, next), doctorById)
doctorRouter.post('/login', authLimit, validate(loginSchema), loginDoctor)
doctorRouter.get('/appointments', authDoctor, validate(listQuerySchema, 'query'), appointmentsDoctors)
doctorRouter.post('/complete-appointment', authDoctor, writeLimit, validate(appointmentIdSchema), appointmentComplete)
doctorRouter.post('/cancel-appointment', authDoctor, writeLimit, validate(appointmentIdSchema), appointmentCancel)
doctorRouter.get('/dashboard', authDoctor, doctorDashboard)
doctorRouter.get('/profile', authDoctor, doctorProfile)
doctorRouter.post('/update-profile', authDoctor, writeLimit, validate(doctorUpdateProfileSchema), updateDoctorProfile)

const sendLimit = rateLimit({ name: 'doctor-email-send', windowMs: 10 * 60 * 1000, max: 15, message: 'You are sending emails too fast, please wait a few minutes' })
doctorRouter.post('/send-email', authDoctor, sendLimit, validate(sendEmailSchema), sendEmailAsDoctor)

export default doctorRouter
