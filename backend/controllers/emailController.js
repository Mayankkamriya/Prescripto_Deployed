import doctorModel from '../models/doctorModel.js'
import appointmentModel from '../models/appointmentModel.js'
import emailLogModel from '../models/emailLogModel.js'
import siteSettingsModel from '../models/siteSettingsModel.js'
import { withDetails } from '../services/appointmentView.js'
import { LOGO_CID, LOGO_PNG } from '../services/emailLogo.js'
import { escapeRegex } from '../utils/helpers.js'
import { consumeQuota } from '../middlewares/rateLimit.js'
import { encryptSecret, decryptSecret, isValidAppPassword, cleanAppPassword, verifyGmail, invalidateMailer } from '../services/mailer.js'
import { sendEmail, sendCustomEmail, layout } from '../services/emailService.js'

// ---------------------------------------------------------------- email settings (admin) ----------------------------------------------------------------

const settingsView = async (site) => {
  const s = site?.emailSettings || {}
  const since = new Date(Date.now() - 24 * 3600 * 1000)
  const [sentToday, recent] = await Promise.all([
    emailLogModel.countDocuments({ status: 'sent', at: { $gte: since } }),
    emailLogModel.find({}).sort({ at: -1 }).limit(15).select('-__v').lean(),
  ])
  return {
    enabled: !!s.enabled,
    fromEmail: s.fromEmail || '',
    fromName: s.fromName || '',
    notifyEmail: s.notifyEmail || '',
    passwordSet: !!s.appPasswordEnc, // the password itself is never sent to the browser
    dailyLimit: Number(process.env.EMAIL_DAILY_LIMIT) || 400,
    sentToday,
    recent,
  }
}

export const getEmailSettings = async (req, res) => {
  try {
    const site = await siteSettingsModel.findOne({ key: 'site' }).lean()
    res.json({ success: true, settings: await settingsView(site) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not load the email settings' })
  }
}

export const saveEmailSettings = async (req, res) => {
  try {
    const site = await siteSettingsModel.findOne({ key: 'site' }).lean()
    const { enabled, fromEmail, fromName, notifyEmail, appPassword } = req.body
    const current = site?.emailSettings || {}
    const next = {
      enabled,
      fromEmail: fromEmail.trim().toLowerCase(),
      fromName: (fromName || '').trim(),
      notifyEmail: (notifyEmail || '').trim().toLowerCase(),
      appPasswordEnc: current.appPasswordEnc,
      updatedAt: Date.now(),
    }

    if (appPassword) {
      if (!isValidAppPassword(appPassword)) {
        return res.json({ success: false, message: 'The app password must be 16 letters (Google shows it as 4 groups of 4, spaces are fine).' })
      }
      next.appPasswordEnc = encryptSecret(cleanAppPassword(appPassword))
    } else if (next.fromEmail !== (current.fromEmail || '')) {
      // a saved password belongs to the old address, so it must be typed again for a new one
      next.appPasswordEnc = undefined
    }

    if (enabled) {
      if (!next.appPasswordEnc) return res.json({ success: false, message: 'Enter the 16 letter Gmail app password to turn email on.' })
      // prove the login works before saving it, so a typo is caught now and not on the first patient email
      const password = appPassword ? cleanAppPassword(appPassword) : decryptSecret(next.appPasswordEnc)
      const problem = await verifyGmail(next.fromEmail, password)
      if (problem) return res.json({ success: false, message: problem })
    }

    const saved = await siteSettingsModel.findOneAndUpdate({ key: 'site' }, { $set: { emailSettings: next } }, { upsert: true, new: true }).lean()
    invalidateMailer()
    res.json({ success: true, message: enabled ? 'Email settings saved. Emails will now be sent from this Gmail account.' : 'Email settings saved. Email is turned off.', settings: await settingsView(saved) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not save the email settings' })
  }
}

export const sendTestEmail = async (req, res) => {
  try {
    const site = await siteSettingsModel.findOne({ key: 'site' }).lean()
    const to = req.body.to || site?.emailSettings?.notifyEmail || site?.emailSettings?.fromEmail
    const result = await sendEmail({
      to, kind: 'test', by: 'admin', byName: 'Admin',
      subject: 'Test email from Prescripto',
      html: layout('It works', '<p>This is a test email. Your site can now send emails to patients and doctors from this address.</p>'),
    })
    if (result.ok) return res.json({ success: true, message: `Test email sent to ${to}` })
    res.json({ success: false, message: result.error || 'The test email could not be sent' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not send the test email' })
  }
}

// every email the site tried to send, newest first, with who triggered it: filters + paging
export const getEmailLog = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20))
    const { status, by, kind, search } = req.query
    const filter = {}
    if (status) filter.status = status
    if (by) filter.by = by
    if (kind) filter.kind = kind
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i')
      filter.$or = [{ to: rx }, { subject: rx }, { byName: rx }, { patientName: rx }, { doctorName: rx }]
    }
    const [logs, total] = await Promise.all([
      emailLogModel.find(filter).sort({ at: -1 }).skip((page - 1) * limit).limit(limit).select('-__v -html').lean(), // the body is loaded only when the admin opens a preview
      emailLogModel.countDocuments(filter),
    ])
    res.json({ success: true, logs, page, pages: Math.max(1, Math.ceil(total / limit)), total })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not load the email log' })
  }
}

export const getEmailLogPreview = async (req, res) => {
  try {
    const entry = await emailLogModel.findById(req.params.id).select('html subject to at').lean()
    if (!entry) return res.json({ success: false, message: 'This email is no longer in the log' })
    // the logo travels inside the email as an inline image; show it in the preview too
    const html = (entry.html || '').split(`cid:${LOGO_CID}`).join(`data:image/png;base64,${LOGO_PNG.toString('base64')}`)
    res.json({ success: true, html, subject: entry.subject, to: entry.to, at: entry.at })
  } catch (error) {
    res.json({ success: false, message: 'Could not load the preview' })
  }
}

// ---------------------------------------------------------------- email typed by an admin or a doctor ----------------------------------------------------------------

// at most 5 emails to the same address per hour, so the form cannot be used to spam one person
const recipientQuota = (to) => consumeQuota(`manual-to:${String(to).toLowerCase()}`, 3600 * 1000, 5)
const TOO_MANY = 'You have already sent several emails to this address in the last hour. Please wait a while.'

export const sendEmailAsAdmin = async (req, res) => {
  try {
    const { appointmentId, to, subject, message } = req.body
    const found = appointmentId ? await appointmentModel.findById(appointmentId).lean() : null
    const appointment = found ? (await withDetails([found]))[0] : null
    if (appointmentId && !appointment) return res.json({ success: false, message: 'Appointment not found' })

    if (!(await recipientQuota(to)).allowed) return res.json({ success: false, message: TOO_MANY })
    res.json(await sendCustomEmail({ by: 'admin', byName: 'Admin', context: { patientName: appointment?.userData?.name, doctorName: appointment?.docData?.name }, appointmentId, appointment, to, subject, message, senderName: 'Prescripto' }))
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not send the email' })
  }
}

export const sendEmailAsDoctor = async (req, res) => {
  try {
    const { appointmentId, to, subject, message, docId } = req.body
    const doctor = await doctorModel.findById(docId).select('name email').lean()
    if (!doctor) return res.json({ success: false, message: 'Doctor not found' })

    // a doctor can only email about their own appointments
    const found = appointmentId ? await appointmentModel.findOne({ _id: appointmentId, docId: String(doctor._id) }).lean() : null
    const appointment = found ? (await withDetails([found]))[0] : null
    if (appointmentId && !appointment) return res.json({ success: false, message: 'Appointment not found' })

    if (!(await recipientQuota(to)).allowed) return res.json({ success: false, message: TOO_MANY })
    res.json(await sendCustomEmail({ by: 'doctor', byName: doctor.name, byId: doctor._id, context: { patientName: appointment?.userData?.name, doctorName: doctor.name }, appointmentId, appointment, to, subject, message, replyTo: doctor.email, senderName: doctor.name }))
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not send the email' })
  }
}
