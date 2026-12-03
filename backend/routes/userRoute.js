import express from 'express'
import { registerUser, loginUser, getProfile, updateProfile, bookAppointment, listAppointment, cancelAppointment } from '../controllers/userController.js'
import { createPayment, paymentCallback, mockCheckout, mockPay } from '../services/paymentHandlers.js'
import authUser from '../middlewares/authUser.js'
import upload from '../middlewares/multer.js'

const userRouter = express.Router()

userRouter.post('/register' ,registerUser)
userRouter.post('/login' ,loginUser)

userRouter.get('/getProfile', authUser ,getProfile)
userRouter.post('/update-profile', upload.single('image'), authUser, updateProfile)
userRouter.post('/book-appointment', authUser, bookAppointment)

userRouter.get('/appointments', authUser, listAppointment)
userRouter.post('/cancel-appointment', authUser, cancelAppointment)

// payments
userRouter.post('/create-order', authUser, createPayment)
userRouter.all('/payment-callback', paymentCallback) // gateway redirect, verified server-side
userRouter.get('/mock-checkout', mockCheckout) // test gateway page
userRouter.get('/mock-pay', mockPay)

export default userRouter
