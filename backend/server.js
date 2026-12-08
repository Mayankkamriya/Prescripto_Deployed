import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import connectDB from './config/mongodb.js'
import { memoryLimit } from './middlewares/rateLimit.js'
import adminRouter from './routes/adminRoute.js'
import doctorRouter from './routes/doctorRoute.js'
import userRouter from './routes/userRoute.js'
import cronRouter from './routes/cronRoute.js'

const app = express()
const port = process.env.PORT || 5000

// middleware
app.use(express.json())
app.use(cors())

// safety net for the whole API: one address may make 300 requests a minute (checked before the database is touched)
app.use('/api', memoryLimit({ name: 'api', windowMs: 60 * 1000, max: 300, message: 'Too many requests, please slow down and try again in a minute' }))

// make sure the DB is connected before any route runs (needed for serverless)
app.use(async (req, res, next) => {
  try {
    await connectDB()
    next()
  } catch (error) {
    console.error('DB connection failed:', error.message)
    res.status(500).json({ success: false, message: 'Database connection failed' })
  }
})

// api endpoints
app.use('/api/admin', adminRouter)
app.use('/api/doctor', doctorRouter)
app.use('/api/user', userRouter)
app.use('/api/cron', cronRouter)

app.get('/', (req, res) => {
  res.send('API WORKING')
})

// Vercel runs the exported app as a serverless function, so only listen locally
if (!process.env.VERCEL) {
  app.listen(port, () => console.log('Server Started', port))
}

export default app
