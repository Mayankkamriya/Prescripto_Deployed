import express from 'express'
import {addDoctor,allDoctors,loginAdmin, appointmentsAdmin, appointmentcancel, appointmentcomplete, adminDashboard, adminAnalytics, changeDoctorAvailability} from '../controllers/adminController.js'
import upload from '../middlewares/multer.js'
import authAdmin, { requireSuperAdmin } from '../middlewares/authmiddleware.js'
import { listHospitals, createHospital, updateHospital, getEmailSettings, saveEmailSettings, sendTestEmail, sendEmailAsAdmin } from '../controllers/hospitalController.js'
import validate from '../middlewares/validate.js'
import rateLimit from '../middlewares/rateLimit.js'
import maintenance from '../middlewares/maintenance.js'
import { adminLoginSchema, addDoctorSchema, appointmentIdSchema, listQuerySchema, analyticsQuerySchema, createHospitalSchema, updateHospitalSchema, hospitalQuerySchema, emailSettingsSchema, testEmailSchema, sendEmailSchema } from '../validators/schemas.js'

const adminRouter = express.Router()

const loginLimit = rateLimit({ name: 'admin-auth', windowMs: 15 * 60 * 1000, max: 8, message: 'Too many attempts, please try again in 15 minutes' })

adminRouter.post('/add-doctor', authAdmin, upload.single('Image'), validate(addDoctorSchema), addDoctor)
adminRouter.post('/loginAdmin', loginLimit, validate(adminLoginSchema), loginAdmin)
adminRouter.post('/all-doctors', authAdmin, allDoctors)
adminRouter.post('/change-availability', authAdmin, changeDoctorAvailability)
adminRouter.get('/appointments', authAdmin, validate(listQuerySchema, 'query'), maintenance, appointmentsAdmin)
adminRouter.post('/cancel-appointment', authAdmin, validate(appointmentIdSchema), appointmentcancel)
adminRouter.post('/complete-appointment', authAdmin, validate(appointmentIdSchema), appointmentcomplete)
adminRouter.get('/dashboard', authAdmin, adminDashboard)
adminRouter.get('/analytics', authAdmin, validate(analyticsQuerySchema, 'query'), adminAnalytics)

const sendLimit = rateLimit({ name: 'email-send', windowMs: 10 * 60 * 1000, max: 20, message: 'You are sending emails too fast, please wait a few minutes' })
const settingsLimit = rateLimit({ name: 'email-settings', windowMs: 10 * 60 * 1000, max: 10, message: 'Too many changes, please wait a few minutes' })
const testLimit = rateLimit({ name: 'email-test', windowMs: 10 * 60 * 1000, max: 5, message: 'Too many test emails, please wait a few minutes' })
const hospitalLimit = rateLimit({ name: 'hospital-write', windowMs: 10 * 60 * 1000, max: 20, message: 'Too many changes, please wait a few minutes' })

adminRouter.get('/hospitals', authAdmin, requireSuperAdmin, listHospitals)
adminRouter.post('/hospitals', authAdmin, requireSuperAdmin, hospitalLimit, validate(createHospitalSchema), createHospital)
adminRouter.post('/hospitals/update', authAdmin, requireSuperAdmin, hospitalLimit, validate(updateHospitalSchema), updateHospital)
adminRouter.get('/email-settings', authAdmin, validate(hospitalQuerySchema, 'query'), getEmailSettings)
adminRouter.post('/email-settings', authAdmin, settingsLimit, validate(emailSettingsSchema), saveEmailSettings)
adminRouter.post('/email-settings/test', authAdmin, testLimit, validate(testEmailSchema), sendTestEmail)
adminRouter.post('/send-email', authAdmin, sendLimit, validate(sendEmailSchema), sendEmailAsAdmin)

export default adminRouter
