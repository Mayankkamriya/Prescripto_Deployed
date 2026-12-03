import express from 'express'
import { doctorList, loginDoctor, appointmentsDoctors, appointmentComplete, appointmentCancel, doctorDashboard, doctorProfile, updateDoctorProfile } from '../controllers/doctorContoller.js'
import authDoctor from '../middlewares/authDoctor.js'
import validate from '../middlewares/validate.js'
import rateLimit from '../middlewares/rateLimit.js'
import maintenance from '../middlewares/maintenance.js'
import { loginSchema, appointmentIdSchema, doctorUpdateProfileSchema, listQuerySchema } from '../validators/schemas.js'

const doctorRouter = express.Router()

const authLimit = rateLimit({ name: 'doctor-auth', windowMs: 15 * 60 * 1000, max: 15, message: 'Too many attempts, please try again in 15 minutes' })

doctorRouter.get('/list', maintenance, doctorList)
doctorRouter.post('/login', authLimit, validate(loginSchema), loginDoctor)
doctorRouter.get('/appointments', authDoctor, validate(listQuerySchema, 'query'), appointmentsDoctors)
doctorRouter.post('/complete-appointment', authDoctor, validate(appointmentIdSchema), appointmentComplete)
doctorRouter.post('/cancel-appointment', authDoctor, validate(appointmentIdSchema), appointmentCancel)
doctorRouter.get('/dashboard', authDoctor, doctorDashboard)
doctorRouter.get('/profile', authDoctor, doctorProfile)
doctorRouter.post('/update-profile', authDoctor, validate(doctorUpdateProfileSchema), updateDoctorProfile)

export default doctorRouter
