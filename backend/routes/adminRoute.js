import express from 'express'
import {addDoctor,allDoctors,loginAdmin, appointmentsAdmin, appointmentcancel, appointmentcomplete, adminDashboard, adminAnalytics} from '../controllers/adminController.js'
import upload from '../middlewares/multer.js'
import authAdmin from '../middlewares/authmiddleware.js'
import validate from '../middlewares/validate.js'
import rateLimit from '../middlewares/rateLimit.js'
import maintenance from '../middlewares/maintenance.js'
import { changeAvailablity } from '../controllers/doctorContoller.js'
import { adminLoginSchema, addDoctorSchema, appointmentIdSchema, listQuerySchema, analyticsQuerySchema } from '../validators/schemas.js'

const adminRouter = express.Router()

const loginLimit = rateLimit({ name: 'admin-auth', windowMs: 15 * 60 * 1000, max: 8, message: 'Too many attempts, please try again in 15 minutes' })

adminRouter.post('/add-doctor', authAdmin, upload.single('Image'), validate(addDoctorSchema), addDoctor)
adminRouter.post('/loginAdmin', loginLimit, validate(adminLoginSchema), loginAdmin)
adminRouter.post('/all-doctors', authAdmin, allDoctors)
adminRouter.post('/change-availability', authAdmin, changeAvailablity)
adminRouter.get('/appointments', authAdmin, validate(listQuerySchema, 'query'), maintenance, appointmentsAdmin)
adminRouter.post('/cancel-appointment', authAdmin, validate(appointmentIdSchema), appointmentcancel)
adminRouter.post('/complete-appointment', authAdmin, validate(appointmentIdSchema), appointmentcomplete)
adminRouter.get('/dashboard', authAdmin, adminDashboard)
adminRouter.get('/analytics', authAdmin, validate(analyticsQuerySchema, 'query'), adminAnalytics)

export default adminRouter
