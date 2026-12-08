import mongoose from 'mongoose'

// One document (key 'site') with the website-wide settings. For now that is the Gmail account emails are sent from.
// The Gmail app password is stored encrypted (see services/mailer.js) and is never sent back to any client.
const siteSettingsSchema = new mongoose.Schema({
  key: { type: String, default: 'site', unique: true },
  emailSettings: {
    enabled: { type: Boolean, default: false },
    fromEmail: { type: String, trim: true },     // the Gmail address emails are sent from
    fromName: { type: String, trim: true },      // shown as the sender name, defaults to "Prescripto"
    notifyEmail: { type: String, trim: true },   // optional: this inbox also gets a copy of paid-booking emails
    appPasswordEnc: { type: String },            // encrypted 16 letter Google app password
    updatedAt: { type: Number },
  },
})

const siteSettingsModel = mongoose.models.sitesettings || mongoose.model('sitesettings', siteSettingsSchema)

export default siteSettingsModel
