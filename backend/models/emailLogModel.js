import mongoose from 'mongoose'

// A short history of the emails the system sent (who, to whom, did it work), so admins can see why an email never arrived.
// Entries delete themselves after 90 days. The email body is kept only for the admin preview.
const emailLogSchema = new mongoose.Schema({
  appointmentId: { type: String },
  to: { type: String },
  subject: { type: String },
  kind: { type: String },                         // manual | booking | payment | cancel | reminder | test ...
  by: { type: String },                           // admin | doctor | system
  byName: { type: String },                       // who pressed the button: the doctor's name, 'Admin', or 'Automatic'
  byId: { type: String },                         // the doctor's id when a doctor sent it
  patientName: { type: String },
  doctorName: { type: String },
  status: { type: String, enum: ['sent', 'failed', 'skipped'] },
  error: { type: String },
  html: { type: String },                         // the email as it was built, for the admin preview
  at: { type: Date, default: Date.now, index: { expireAfterSeconds: 90 * 86400 } },
})

const emailLogModel = mongoose.models.emaillog || mongoose.model('emaillog', emailLogSchema)

export default emailLogModel
