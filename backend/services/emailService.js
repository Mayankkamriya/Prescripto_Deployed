import { getMailer } from './mailer.js'
import { consumeQuota } from '../middlewares/rateLimit.js'
import emailLogModel from '../models/emailLogModel.js'

/*
 * Email notifications and manual emails.
 * Emails are sent from the Gmail account saved under Email settings (see services/mailer.js). A failing email never breaks a
 * booking or payment: the problem is logged (visible to the admin) and the flow carries on.
 * There is a daily cap so a bug or abuse can never burn through Gmail's own sending limit.
 */

const DAILY_LIMIT = () => Number(process.env.EMAIL_DAILY_LIMIT) || 400 // Gmail allows about 500 a day

const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const oneLine = (text) => String(text ?? '').replace(/[\r\n]+/g, ' ').trim()
const looksLikeEmail = (value) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(String(value || '').trim())

const log = (entry) => emailLogModel.create(entry).catch(() => {})

/*
 * Core sender. Returns { ok, skipped, error }:
 *   ok      - the mail server accepted the message
 *   skipped - nothing was sent on purpose (no email settings, bad address, daily cap) - `error` says why
 */
export const sendEmail = async ({ to, subject, html, kind = 'system', by = 'system', byName, byId, context = {}, appointmentId, replyTo }) => {
  const recipient = String(to || '').trim()
  const base = { appointmentId: appointmentId ? String(appointmentId) : undefined, to: recipient, subject: oneLine(subject), kind, by, byName: byName || (by === 'system' ? 'Automatic' : by), byId: byId ? String(byId) : undefined, patientName: context.patientName, doctorName: context.doctorName }

  if (!looksLikeEmail(recipient)) return { ok: false, skipped: true, error: 'No valid email address' } // nothing worth logging

  const { mailer, reason } = await getMailer()
  if (!mailer) {
    await log({ ...base, status: 'skipped', error: reason })
    return { ok: false, skipped: true, error: reason }
  }

  const quota = await consumeQuota('email-day:site', 24 * 3600 * 1000, DAILY_LIMIT())
  if (!quota.allowed) {
    const error = `Daily email limit reached (${quota.max} a day). Emails will work again tomorrow.`
    await log({ ...base, status: 'skipped', error })
    return { ok: false, skipped: true, error }
  }

  try {
    await mailer.transport.sendMail({ from: mailer.from, to: recipient, subject: oneLine(subject), html: html(mailer.brand), replyTo: replyTo || undefined })
    await log({ ...base, status: 'sent' })
    return { ok: true }
  } catch (error) {
    console.log('Email failed:', error.message)
    const friendly = error.responseCode === 535 ? 'Gmail rejected the saved login. The app password may have been revoked: enter it again in Email settings.' : error.message
    await log({ ...base, status: 'failed', error: friendly.slice(0, 300) })
    return { ok: false, error: friendly }
  }
}

const slotText = (a) => `${String(a.slotDate || '').replace(/_/g, '/')} at ${a.slotTime}`

const layout = (title, body) => (brand) =>
  `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;padding:24px">
     <h2 style="color:#5061ff;margin-top:0">${esc(title)}</h2>${body}
     <p style="color:#9ca3af;font-size:12px;margin-top:24px">${esc(brand)}</p></div>`

const details = (a) =>
  `<p><b>Doctor:</b> ${esc(a.docData?.name)}<br><b>Patient:</b> ${esc(a.userData?.name)}<br>
   <b>When:</b> ${esc(slotText(a))}<br><b>Fees:</b> ₹${esc(a.amount)}</p>`

const send = (a, to, subject, kind, html) => sendEmail({ to, subject, html, kind, appointmentId: a._id, context: { patientName: a.userData?.name, doctorName: a.docData?.name } })

// the optional notify inbox (Email settings) also gets a copy of what matters
const copyToSite = async (a, subject, kind, html) => {
  const { mailer } = await getMailer()
  if (mailer?.notifyEmail) await send(a, mailer.notifyEmail, subject, kind, html)
}

// the slot is reserved but not paid yet
export const notifyBookingReserved = async (a) => {
  const html = layout('Slot reserved', `<p>Your slot is reserved for 15 minutes. Please complete the payment to confirm it, otherwise the slot is released.</p>${details(a)}`)
  return send(a, a.userData?.email, 'Complete your payment to confirm the appointment', 'booking', html)
}

// payment received: receipt for the patient, news for the doctor and the notify inbox
export const notifyBookingConfirmed = async (a) => {
  await send(a, a.userData?.email, 'Appointment confirmed', 'payment', layout('Appointment confirmed', `<p>Your payment of ₹${esc(a.amount)} was received and your appointment is confirmed.</p>${details(a)}<p>Your invoice is available in My Appointments.</p>`))
  const forStaff = layout('New appointment', `<p>A new paid appointment has been booked.</p>${details(a)}`)
  await send(a, a.docData?.email, 'New appointment booked', 'booking', forStaff)
  await copyToSite(a, 'New paid appointment', 'booking', forStaff)
}

export const notifyPaymentFailed = async (a) =>
  send(a, a.userData?.email, 'Your payment was not completed', 'payment',
    layout('Payment not completed', `<p>We did not receive your payment. No money was taken. Your slot is held for a short time, so you can try again from My Appointments.</p>${details(a)}`))

export const notifyCancelled = async (a, { refunded } = {}) => {
  const note = refunded ? '<p>Your payment is being refunded to the original payment method.</p>' : ''
  await send(a, a.userData?.email, 'Appointment cancelled', 'cancel', layout('Appointment cancelled', `<p>${esc(a.cancelReason || 'Your appointment was cancelled.')}</p>${details(a)}${note}`))
  await send(a, a.docData?.email, 'Appointment cancelled', 'cancel', layout('Appointment cancelled', `<p>An appointment with you was cancelled.</p>${details(a)}`))
}

export const notifyRescheduled = async (a, from) => {
  const html = layout('Appointment rescheduled', `<p>The appointment was moved from ${esc(slotText(from))}.</p>${details(a)}`)
  await send(a, a.userData?.email, 'Appointment rescheduled', 'booking', html)
  await send(a, a.docData?.email, 'Appointment rescheduled', 'booking', html)
}

// true when the reminder is dealt with (sent, or there is no mail account to send it from)
export const notifyReminder = async (a) => {
  const result = await send(a, a.userData?.email, 'Appointment reminder', 'reminder', layout('Appointment reminder', `<p>This is a reminder of your upcoming appointment.</p>${details(a)}`))
  return result.ok || result.skipped
}

// ---- email typed by an admin or doctor ----
const paragraphs = (message) => String(message).split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')

export const sendCustomEmail = async ({ by, byName, byId, context, appointmentId, to, subject, message, replyTo, senderName }) => {
  const result = await sendEmail({
    to, subject, kind: 'manual', by, byName, byId, context, appointmentId, replyTo,
    html: layout(oneLine(subject), `${paragraphs(message)}${senderName ? `<p style="color:#6b7280;font-size:13px">Sent by ${esc(senderName)}</p>` : ''}`),
  })
  if (result.ok) return { success: true, message: `Email sent to ${to}` }
  return { success: false, message: result.error || 'The email could not be sent' }
}
