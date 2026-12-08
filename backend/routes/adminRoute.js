import express from 'express'
import {addDoctor,allDoctors,loginAdmin, appointmentsAdmin, appointmentcancel, appointmentcomplete, adminDashboard, adminAnalytics} from '../controllers/adminController.js'
import upload from '../middlewares/multer.js'
import authAdmin from '../middlewares/authmiddleware.js'
import validate from '../middlewares/validate.js'
import rateLimit from '../middlewares/rateLimit.js'
import maintenance from '../middlewares/maintenance.js'
import { getEmailLog, getEmailLogPreview, getEmailSettings, saveEmailSettings, sendTestEmail, sendEmailAsAdmin } from '../controllers/emailController.js'
import { changeAvailablity } from '../controllers/doctorContoller.js'
import { adminLoginSchema, addDoctorSchema, appointmentIdSchema, listQuerySchema, analyticsQuerySchema, emailLogQuerySchema, emailSettingsSchema, testEmailSchema, sendEmailSchema } from '../validators/schemas.js'

const adminRouter = express.Router()

const addLimit = rateLimit({ name: 'admin-add-doctor', windowMs: 60 * 60 * 1000, max: 30, message: 'Too many doctors added in a short time, please try again later' })
const writeLimit = rateLimit({ name: 'admin-write', windowMs: 10 * 60 * 1000, max: 120, message: 'Too many actions, please wait a few minutes' })
const loginLimit = rateLimit({ name: 'admin-auth', windowMs: 15 * 60 * 1000, max: 8, message: 'Too many attempts, please try again in 15 minutes' })

adminRouter.post('/add-doctor', authAdmin, addLimit, upload.single('Image'), validate(addDoctorSchema), addDoctor)
adminRouter.post('/loginAdmin', loginLimit, validate(adminLoginSchema), loginAdmin)
adminRouter.post('/all-doctors', authAdmin, allDoctors)
adminRouter.post('/change-availability', authAdmin, writeLimit, changeAvailablity)
adminRouter.get('/appointments', authAdmin, validate(listQuerySchema, 'query'), maintenance, appointmentsAdmin)
adminRouter.post('/cancel-appointment', authAdmin, writeLimit, validate(appointmentIdSchema), appointmentcancel)
adminRouter.post('/complete-appointment', authAdmin, writeLimit, validate(appointmentIdSchema), appointmentcomplete)
adminRouter.get('/dashboard', authAdmin, adminDashboard)
adminRouter.get('/analytics', authAdmin, validate(analyticsQuerySchema, 'query'), adminAnalytics)

const sendLimit = rateLimit({ name: 'email-send', windowMs: 10 * 60 * 1000, max: 20, message: 'You are sending emails too fast, please wait a few minutes' })
const settingsLimit = rateLimit({ name: 'email-settings', windowMs: 10 * 60 * 1000, max: 10, message: 'Too many changes, please wait a few minutes' })
const testLimit = rateLimit({ name: 'email-test', windowMs: 10 * 60 * 1000, max: 5, message: 'Too many test emails, please wait a few minutes' })

adminRouter.get('/email-settings', authAdmin, getEmailSettings)
adminRouter.get('/email-log', authAdmin, validate(emailLogQuerySchema, 'query'), getEmailLog)
adminRouter.get('/email-log/:id', authAdmin, getEmailLogPreview)
adminRouter.post('/email-settings', authAdmin, settingsLimit, validate(emailSettingsSchema), saveEmailSettings)
adminRouter.post('/email-settings/test', authAdmin, testLimit, validate(testEmailSchema), sendTestEmail)
adminRouter.post('/send-email', authAdmin, sendLimit, validate(sendEmailSchema), sendEmailAsAdmin)

export default adminRouter
