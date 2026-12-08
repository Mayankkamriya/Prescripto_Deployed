import mongoose from 'mongoose'

// A short history of the emails the system sent (who, to whom, did it work), so admins can see why an email never arrived.
// Entries delete themselves after 90 days. The message body is not stored.
const emailLogSchema = new mongoose.Schema({
  hospitalId: { type: String, index: true },
  appointmentId: { type: String },
  to: { type: String },
  subject: { type: String },
  kind: { type: String },                         // manual | booking | payment | cancel | reminder | test ...
  by: { type: String },                           // admin | doctor | system
  status: { type: String, enum: ['sent', 'failed', 'skipped'] },
  error: { type: String },
  at: { type: Date, default: Date.now, index: { expireAfterSeconds: 90 * 86400 } },
})

const emailLogModel = mongoose.models.emaillog || mongoose.model('emaillog', emailLogSchema)

export default emailLogModel
