import { runMaintenance } from '../services/appointmentService.js'

// Expires unpaid holds and settles stuck payments before the request is served.
// Throttled to once per 30 seconds per instance and never fails the request.
const maintenance = async (req, res, next) => {
  try {
    await runMaintenance()
  } catch (error) {
    console.log('maintenance failed:', error.message)
  }
  next()
}

export default maintenance
