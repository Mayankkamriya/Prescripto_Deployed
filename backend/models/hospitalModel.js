import mongoose from 'mongoose'

// One document per hospital. The hospital admin logs in with adminEmail / adminPassword (stored hashed).
// The Gmail app password is stored encrypted (see services/mailer.js) and is never sent back to any client.
const hospitalSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  adminEmail: { type: String, required: true, unique: true, lowercase: true, trim: true },
  adminPassword: { type: String, required: true },
  active: { type: Boolean, default: true },

  emailSettings: {
    enabled: { type: Boolean, default: false },
    fromEmail: { type: String, trim: true },     // the Gmail address emails are sent from
    fromName: { type: String, trim: true },      // shown as the sender name, defaults to the hospital name
    notifyEmail: { type: String, trim: true },   // optional: the hospital also gets a copy of booking / payment emails here
    appPasswordEnc: { type: String },            // encrypted 16 letter Google app password
    updatedAt: { type: Number },
  },

  createdAt: { type: Number, default: () => Date.now() },
})

const hospitalModel = mongoose.models.hospital || mongoose.model('hospital', hospitalSchema)

export default hospitalModel
