import express from 'express'
import crypto from 'crypto'
import { runMaintenance, sendReminders } from '../services/appointmentService.js'

const cronRouter = express.Router()

// Called by Vercel Cron (it sends "Authorization: Bearer <CRON_SECRET>") or any external scheduler.
// Disabled until CRON_SECRET is set.
const authCron = (req, res, next) => {
  const secret = process.env.CRON_SECRET
  if (!secret) return res.status(403).json({ success: false, message: 'CRON_SECRET is not configured' })

  const given = Buffer.from(String(req.headers.authorization || ''))
  const wanted = Buffer.from(`Bearer ${secret}`)
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) {
    return res.status(401).json({ success: false, message: 'Unauthorized' })
  }
  next()
}

cronRouter.get('/maintenance', authCron, async (req, res) => {
  try {
    const maintenance = await runMaintenance({ force: true })
    const reminders = await sendReminders()
    res.json({ success: true, maintenance, reminders })
  } catch (error) {
    console.log('cron failed:', error.message)
    res.status(500).json({ success: false, message: error.message })
  }
})

export default cronRouter
