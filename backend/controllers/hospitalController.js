import bcrypt from 'bcrypt'
import hospitalModel from '../models/hospitalModel.js'
import doctorModel from '../models/doctorModel.js'
import appointmentModel from '../models/appointmentModel.js'
import emailLogModel from '../models/emailLogModel.js'
import { adminScope, isSuperAdmin } from '../utils/scope.js'
import { consumeQuota } from '../middlewares/rateLimit.js'
import { encryptSecret, isValidAppPassword, cleanAppPassword, verifyGmail, invalidateMailer } from '../services/mailer.js'
import { sendEmail, sendCustomEmail } from '../services/emailService.js'

const isId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''))

// ---------------------------------------------------------------- hospitals (super admin) ----------------------------------------------------------------

const publicHospital = (h, counts = {}) => ({
  _id: h._id,
  name: h.name,
  adminEmail: h.adminEmail,
  active: h.active,
  createdAt: h.createdAt,
  emailEnabled: !!(h.emailSettings?.enabled && h.emailSettings?.fromEmail && h.emailSettings?.appPasswordEnc),
  emailFrom: h.emailSettings?.fromEmail || '',
  doctors: counts.doctors || 0,
  appointments: counts.appointments || 0,
})

export const listHospitals = async (req, res) => {
  try {
    const [hospitals, doctorCounts, appointmentCounts] = await Promise.all([
      hospitalModel.find({}).sort({ createdAt: -1 }).lean(),
      doctorModel.aggregate([{ $group: { _id: '$hospitalId', n: { $sum: 1 } } }]),
      appointmentModel.aggregate([{ $group: { _id: '$hospitalId', n: { $sum: 1 } } }]),
    ])
    const d = new Map(doctorCounts.map((x) => [String(x._id), x.n]))
    const a = new Map(appointmentCounts.map((x) => [String(x._id), x.n]))
    res.json({
      success: true,
      hospitals: hospitals.map((h) => publicHospital(h, { doctors: d.get(String(h._id)), appointments: a.get(String(h._id)) })),
      // records created before hospitals existed
      unassigned: { doctors: d.get('undefined') || 0, appointments: a.get('undefined') || 0 },
    })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not load hospitals' })
  }
}

export const createHospital = async (req, res) => {
  try {
    const { name, adminEmail, adminPassword } = req.body
    const email = adminEmail.trim().toLowerCase()
    if (email === String(process.env.ADMIN_EMAIL || '').toLowerCase()) {
      return res.json({ success: false, message: 'This email belongs to the super admin. Use a different one.' })
    }
    if (await hospitalModel.exists({ adminEmail: email })) {
      return res.json({ success: false, message: 'Another hospital already uses this admin email' })
    }
    const hospital = await hospitalModel.create({ name: name.trim(), adminEmail: email, adminPassword: await bcrypt.hash(adminPassword, 10) })
    res.json({ success: true, message: 'Hospital created', hospital: publicHospital(hospital.toObject()) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.code === 11000 ? 'Another hospital already uses this admin email' : 'Could not create the hospital' })
  }
}

export const updateHospital = async (req, res) => {
  try {
    const { hospitalId, name, adminEmail, adminPassword, active } = req.body
    const hospital = await hospitalModel.findById(hospitalId)
    if (!hospital) return res.json({ success: false, message: 'Hospital not found' })

    if (name !== undefined) hospital.name = name.trim()
    if (active !== undefined) hospital.active = active
    if (adminEmail !== undefined) {
      const email = adminEmail.trim().toLowerCase()
      if (email === String(process.env.ADMIN_EMAIL || '').toLowerCase()) return res.json({ success: false, message: 'This email belongs to the super admin. Use a different one.' })
      if (await hospitalModel.exists({ adminEmail: email, _id: { $ne: hospital._id } })) return res.json({ success: false, message: 'Another hospital already uses this admin email' })
      hospital.adminEmail = email
    }
    if (adminPassword) hospital.adminPassword = await bcrypt.hash(adminPassword, 10)
    await hospital.save()
    invalidateMailer(hospital._id) // the sender name follows the hospital name
    res.json({ success: true, message: 'Hospital updated', hospital: publicHospital(hospital.toObject()) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.code === 11000 ? 'Another hospital already uses this admin email' : 'Could not update the hospital' })
  }
}

// ---------------------------------------------------------------- email settings ----------------------------------------------------------------

// the hospital an admin is working with: their own, or (super admin) the one they picked
const targetHospital = async (req, requested) => {
  const id = isSuperAdmin(req) ? requested : req.admin.hospitalId
  if (!isId(id)) return null
  return hospitalModel.findById(id)
}

const settingsView = async (hospital) => {
  const s = hospital.emailSettings || {}
  const since = new Date(Date.now() - 24 * 3600 * 1000)
  const [sentToday, recent] = await Promise.all([
    emailLogModel.countDocuments({ hospitalId: String(hospital._id), status: 'sent', at: { $gte: since } }),
    emailLogModel.find({ hospitalId: String(hospital._id) }).sort({ at: -1 }).limit(15).select('-__v -hospitalId').lean(),
  ])
  return {
    hospitalId: hospital._id,
    hospitalName: hospital.name,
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
    const hospital = await targetHospital(req, req.query.hospitalId)
    if (!hospital) return res.json({ success: false, message: isSuperAdmin(req) ? 'Choose a hospital first' : 'Hospital not found' })
    res.json({ success: true, settings: await settingsView(hospital) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not load the email settings' })
  }
}

export const saveEmailSettings = async (req, res) => {
  try {
    const hospital = await targetHospital(req, req.body.hospitalId)
    if (!hospital) return res.json({ success: false, message: isSuperAdmin(req) ? 'Choose a hospital first' : 'Hospital not found' })

    const { enabled, fromEmail, fromName, notifyEmail, appPassword } = req.body
    const current = hospital.emailSettings || {}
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
      const password = appPassword ? cleanAppPassword(appPassword) : (await import('../services/mailer.js')).decryptSecret(next.appPasswordEnc)
      const problem = await verifyGmail(next.fromEmail, password)
      if (problem) return res.json({ success: false, message: problem })
    }

    hospital.emailSettings = next
    await hospital.save()
    invalidateMailer(hospital._id)
    res.json({ success: true, message: enabled ? 'Email settings saved. Emails will now be sent from this Gmail account.' : 'Email settings saved. Email is turned off.', settings: await settingsView(hospital) })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not save the email settings' })
  }
}

export const sendTestEmail = async (req, res) => {
  try {
    const hospital = await targetHospital(req, req.body.hospitalId)
    if (!hospital) return res.json({ success: false, message: isSuperAdmin(req) ? 'Choose a hospital first' : 'Hospital not found' })
    const to = req.body.to || hospital.emailSettings?.notifyEmail || hospital.emailSettings?.fromEmail
    const result = await sendEmail({
      to, hospitalId: hospital._id, kind: 'test', by: 'admin',
      subject: `Test email from ${hospital.name}`,
      html: (brand) => `<div style="font-family:Arial,sans-serif"><h2 style="color:#5061ff">It works</h2><p>This is a test email. Your hospital can now send emails to patients and doctors from this address.</p><p style="color:#9ca3af;font-size:12px">${brand}</p></div>`.replace(/<script/gi, ''),
    })
    if (result.ok) return res.json({ success: true, message: `Test email sent to ${to}` })
    res.json({ success: false, message: result.error || 'The test email could not be sent' })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not send the test email' })
  }
}

// ---------------------------------------------------------------- email typed by an admin or a doctor ----------------------------------------------------------------

// at most 5 emails to the same address per hour per hospital, so the form cannot be used to spam one person
const recipientQuota = (hospitalId, to) => consumeQuota(`manual-to:${hospitalId || 'platform'}:${String(to).toLowerCase()}`, 3600 * 1000, 5)

export const sendEmailAsAdmin = async (req, res) => {
  try {
    const { appointmentId, to, subject, message } = req.body
    let hospitalId = req.admin.hospitalId

    if (appointmentId) {
      const appointment = await appointmentModel.findOne({ _id: appointmentId, ...adminScope(req) }).select('hospitalId').lean()
      if (!appointment) return res.json({ success: false, message: 'Appointment not found' })
      hospitalId = appointment.hospitalId // the super admin sends from the hospital the appointment belongs to
    } else if (isSuperAdmin(req)) {
      hospitalId = req.body.hospitalId
    }

    const quota = await recipientQuota(hospitalId, to)
    if (!quota.allowed) return res.json({ success: false, message: 'You have already sent several emails to this address in the last hour. Please wait a while.' })

    const hospital = hospitalId && isId(hospitalId) ? await hospitalModel.findById(hospitalId).select('name').lean() : null
    res.json(await sendCustomEmail({ hospitalId, by: 'admin', appointmentId, to, subject, message, senderName: hospital?.name }))
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not send the email' })
  }
}

export const sendEmailAsDoctor = async (req, res) => {
  try {
    const { appointmentId, to, subject, message, docId } = req.body
    const doctor = await doctorModel.findById(docId).select('name email hospitalId').lean()
    if (!doctor) return res.json({ success: false, message: 'Doctor not found' })

    // a doctor can only email about their own appointments
    if (appointmentId && !(await appointmentModel.exists({ _id: appointmentId, docId: String(doctor._id) }))) {
      return res.json({ success: false, message: 'Appointment not found' })
    }

    const quota = await recipientQuota(doctor.hospitalId, to)
    if (!quota.allowed) return res.json({ success: false, message: 'You have already sent several emails to this address in the last hour. Please wait a while.' })

    res.json(await sendCustomEmail({ hospitalId: doctor.hospitalId, by: 'doctor', appointmentId, to, subject, message, replyTo: doctor.email, senderName: doctor.name }))
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: 'Could not send the email' })
  }
}
