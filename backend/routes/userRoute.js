import express from 'express'
import { registerUser, loginUser, getProfile, updateProfile, bookAppointment, listAppointment, cancelAppointment, rescheduleAppointment, getInvoice } from '../controllers/userController.js'
import { createPayment, paymentCallback, paymentWebhook, paymentSummary, mockCheckout, mockPay } from '../services/paymentHandlers.js'
import authUser from '../middlewares/authUser.js'
import upload from '../middlewares/multer.js'
import validate from '../middlewares/validate.js'
import rateLimit from '../middlewares/rateLimit.js'
import maintenance from '../middlewares/maintenance.js'
import { registerSchema, loginSchema, updateProfileSchema, bookAppointmentSchema, appointmentIdSchema, appointmentIdQuerySchema, listQuerySchema, rescheduleSchema } from '../validators/schemas.js'

const userRouter = express.Router()

const authLimit = rateLimit({ name: 'user-auth', windowMs: 15 * 60 * 1000, max: 15, message: 'Too many attempts, please try again in 15 minutes' })
const registerLimit = rateLimit({ name: 'user-register', windowMs: 60 * 60 * 1000, max: 10, message: 'Too many sign-ups from this network, please try again later' })
const bookLimit = rateLimit({ name: 'book', windowMs: 60 * 60 * 1000, max: 30 })
const payLimit = rateLimit({ name: 'pay', windowMs: 10 * 60 * 1000, max: 15 })

userRouter.post('/register', registerLimit, validate(registerSchema), registerUser)
userRouter.post('/login', authLimit, validate(loginSchema), loginUser)

userRouter.get('/getProfile', authUser, getProfile)
userRouter.post('/update-profile', upload.single('image'), authUser, validate(updateProfileSchema), updateProfile)
userRouter.post('/book-appointment', authUser, bookLimit, validate(bookAppointmentSchema), maintenance, bookAppointment)

userRouter.get('/appointments', authUser, validate(listQuerySchema, 'query'), maintenance, listAppointment)
userRouter.post('/reschedule-appointment', authUser, bookLimit, validate(rescheduleSchema), maintenance, rescheduleAppointment)
userRouter.get('/invoice', authUser, validate(appointmentIdQuerySchema, 'query'), getInvoice)
userRouter.post('/cancel-appointment', authUser, validate(appointmentIdSchema), cancelAppointment)

// payments
userRouter.post('/create-order', authUser, payLimit, validate(appointmentIdSchema), createPayment)
userRouter.get('/payment-summary', authUser, validate(appointmentIdQuerySchema, 'query'), paymentSummary)
userRouter.all('/payment-callback', paymentCallback) // gateway redirect, verified server-side
userRouter.post('/phonepe-webhook', paymentWebhook) // gateway server-to-server notification, verified server-side
userRouter.get('/mock-checkout', mockCheckout) // test gateway page
userRouter.get('/mock-pay', mockPay)

export default userRouter
