import { getMailer } from './mailer.js'
import { consumeQuota } from '../middlewares/rateLimit.js'
import emailLogModel from '../models/emailLogModel.js'
import { LOGO_CID, LOGO_PNG } from './emailLogo.js'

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

  const content = html(BRAND) // the exact email, kept in the log so the admin can preview it
  base.html = content.slice(0, 40000)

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
    await mailer.transport.sendMail({ from: mailer.from, to: recipient, subject: oneLine(subject), html: content, attachments: [{ filename: 'prescripto-logo.png', content: LOGO_PNG, cid: LOGO_CID, contentDisposition: 'inline' }], replyTo: replyTo || undefined })
    await log({ ...base, status: 'sent' })
    return { ok: true }
  } catch (error) {
    console.log('Email failed:', error.message)
    const friendly = error.responseCode === 535 ? 'Gmail rejected the saved login. The app password may have been revoked: enter it again in Email settings.' : error.message
    await log({ ...base, status: 'failed', error: friendly.slice(0, 300) })
    return { ok: false, error: friendly }
  }
}

const slotText = (a) => (a.slotDate ? `${String(a.slotDate).replace(/_/g, '/')}${a.slotTime ? ` at ${a.slotTime}` : ''}` : a.slotTime || 'Not set')

// ---- branding: every email uses this one template (Prescripto header, content card, footer) ----
const BRAND = 'Prescripto'
const COLOR = '#5061ff'
const siteUrl = () => String(process.env.FRONTEND_URL || '').replace(/\/+$/, '')
const appointmentsLink = (label) => (siteUrl() ? { label, url: `${siteUrl()}/my-appointment` } : null)

export const layout = (title, body, cta) => () =>
  `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f3f4f8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;font-family:Arial,Helvetica,sans-serif;color:#374151">
<tr><td style="background:#ffffff;padding:22px 28px;border-bottom:4px solid ${COLOR}">
  <img src="cid:${LOGO_CID}" alt="${BRAND}" width="170" style="display:block;border:0;height:auto;max-width:170px">
</td></tr>
<tr><td style="padding:28px">
  <h2 style="margin:0 0 14px;font-size:20px;color:#111827">${esc(title)}</h2>
  <div style="font-size:15px;line-height:1.6">${body}</div>
  ${cta ? `<p style="margin:24px 0 4px"><a href="${esc(cta.url)}" style="background:${COLOR};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold;font-size:14px;display:inline-block">${esc(cta.label)}</a></p>` : ''}
</td></tr>
<tr><td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px 28px;font-size:12px;color:#9ca3af;line-height:1.5">
  ${BRAND} &middot; Trusted doctors, simple booking.<br>
  ${siteUrl() ? `<a href="${esc(siteUrl())}" style="color:#9ca3af">${esc(siteUrl().replace(/^https?:\/\//, ''))}</a><br>` : ''}
  This email was sent by ${BRAND}. Please do not share it if it contains personal details.
</td></tr>
</table></td></tr></table></body></html>`

const row = (label, value) => (value ? `<tr><td style="padding:6px 0;color:#6b7280;width:110px;vertical-align:top">${label}</td><td style="padding:6px 0;color:#111827;font-weight:bold">${esc(value)}</td></tr>` : '')

const statusText = (a) => (a.cancelled ? 'Cancelled' : a.isCompleted ? 'Completed' : 'Upcoming')
const paymentText = (a) => {
  if (a.payment) return a.refund?.state === 'COMPLETED' ? 'Paid (refunded)' : a.refund?.state ? 'Paid (refund in progress)' : 'Paid'
  return a.cancelled ? 'Not paid' : 'Awaiting payment'
}

// everything the patient or doctor needs to know about one appointment
const details = (a) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6ff;border:1px solid #e3e6ff;border-radius:8px;padding:10px 16px;margin:14px 0;font-size:14px">
   ${row('Doctor', [a.docData?.name, a.docData?.speciality].filter(Boolean).join(' - '))}${row('Patient', a.userData?.name)}${row('Date &amp; time', slotText(a))}${row('Fees', a.amount != null ? `₹${a.amount}` : '')}${row('Payment', paymentText(a))}${row('Status', statusText(a))}${row('Booking ID', `#${String(a._id).slice(-6).toUpperCase()}`)}</table>`

const send = (a, to, subject, kind, html) => sendEmail({ to, subject, html, kind, appointmentId: a._id, context: { patientName: a.userData?.name, doctorName: a.docData?.name } })

// the optional notify inbox (Email settings) also gets a copy of what matters
const copyToSite = async (a, subject, kind, html) => {
  const { mailer } = await getMailer()
  if (mailer?.notifyEmail) await send(a, mailer.notifyEmail, subject, kind, html)
}

// the slot is reserved but not paid yet
export const notifyBookingReserved = async (a) => {
  const html = layout('Slot reserved', `<p>Your slot is reserved for 15 minutes. Please complete the payment to confirm it, otherwise the slot is released.</p>${details(a)}`, appointmentsLink('Complete payment'))
  return send(a, a.userData?.email, 'Complete your payment to confirm the appointment', 'booking', html)
}

// payment received: receipt for the patient, news for the doctor and the notify inbox
export const notifyBookingConfirmed = async (a) => {
  await send(a, a.userData?.email, 'Appointment confirmed', 'payment', layout('Appointment confirmed', `<p>Your payment of ₹${esc(a.amount)} was received and your appointment is confirmed.</p>${details(a)}<p>Your invoice is available in My Appointments.</p>`, appointmentsLink('View my appointment')))
  const forStaff = layout('New appointment', `<p>A new paid appointment has been booked.</p>${details(a)}`)
  await send(a, a.docData?.email, 'New appointment booked', 'booking', forStaff)
  await copyToSite(a, 'New paid appointment', 'booking', forStaff)
}

export const notifyPaymentFailed = async (a) =>
  send(a, a.userData?.email, 'Your payment was not completed', 'payment',
    layout('Payment not completed', `<p>We did not receive your payment. No money was taken. Your slot is held for a short time, so you can try again from My Appointments.</p>${details(a)}`, appointmentsLink('Try payment again')))

export const notifyCancelled = async (a, { refunded } = {}) => {
  const note = refunded ? '<p>Your payment is being refunded to the original payment method.</p>' : ''
  await send(a, a.userData?.email, 'Appointment cancelled', 'cancel', layout('Appointment cancelled', `<p>${esc(a.cancelReason || 'Your appointment was cancelled.')}</p>${details(a)}${note}`, appointmentsLink('View my appointments')))
  await send(a, a.docData?.email, 'Appointment cancelled', 'cancel', layout('Appointment cancelled', `<p>An appointment with you was cancelled.</p>${details(a)}`))
}

export const notifyRescheduled = async (a, from) => {
  const html = layout('Appointment rescheduled', `<p>The appointment was moved from ${esc(slotText(from))}.</p>${details(a)}`, appointmentsLink('View my appointment'))
  await send(a, a.userData?.email, 'Appointment rescheduled', 'booking', html)
  await send(a, a.docData?.email, 'Appointment rescheduled', 'booking', html)
}

// true when the reminder is dealt with (sent, or there is no mail account to send it from)
export const notifyReminder = async (a) => {
  const result = await send(a, a.userData?.email, 'Appointment reminder', 'reminder', layout('Appointment reminder', `<p>This is a reminder of your upcoming appointment.</p>${details(a)}`, appointmentsLink('View my appointment')))
  return result.ok || result.skipped
}

// ---- email typed by an admin or doctor ----
const paragraphs = (message) => String(message).split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')

export const sendCustomEmail = async ({ by, byName, byId, context, appointmentId, appointment, to, subject, message, replyTo, senderName }) => {
  const toPatient = appointment && String(to).trim().toLowerCase() === String(appointment.userData?.email || '').toLowerCase()
  const result = await sendEmail({
    to, subject, kind: 'manual', by, byName, byId, context, appointmentId, replyTo,
    html: layout(oneLine(subject), `${paragraphs(message)}${appointment ? `<p style="margin:18px 0 0;font-size:13px;color:#6b7280;text-transform:uppercase;letter-spacing:.5px">Appointment details</p>${details(appointment)}` : ''}${senderName ? `<p style="color:#6b7280;font-size:13px;margin-top:18px;border-top:1px solid #e5e7eb;padding-top:12px">Sent by ${esc(senderName)}</p>` : ''}`, toPatient ? appointmentsLink('View my appointments') : null),
  })
  if (result.ok) return { success: true, message: `Email sent to ${to}` }
  return { success: false, message: result.error || 'The email could not be sent' }
}
