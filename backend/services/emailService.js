import nodemailer from 'nodemailer'

/*
 * Email notifications. Optional: when SMTP_HOST is not set, emails are skipped (and logged once).
 * Env: SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASS, MAIL_FROM
 * A failing email never breaks the booking/payment flow.
 */

let transporter = null
let warned = false

const getTransporter = () => {
  if (!process.env.SMTP_HOST) {
    if (!warned) {
      console.log('Email is not configured (SMTP_HOST missing): notification emails are skipped')
      warned = true
    }
    return null
  }
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 8000,
      socketTimeout: 8000,
    })
  }
  return transporter
}

const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export const emailConfigured = () => !!getTransporter()

export const sendEmail = async ({ to, subject, html }) => {
  const mailer = getTransporter()
  if (!mailer || !to) return false
  try {
    await mailer.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, html })
    return true
  } catch (error) {
    console.log('Email failed:', error.message)
    return false
  }
}

const slotText = (a) => `${String(a.slotDate).replace(/_/g, '/')} at ${a.slotTime}`

const layout = (title, body) =>
  `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;padding:24px">
     <h2 style="color:#5f6FFF;margin-top:0">${esc(title)}</h2>${body}
     <p style="color:#9ca3af;font-size:12px;margin-top:24px">Prescripto</p></div>`

const details = (a) =>
  `<p><b>Doctor:</b> ${esc(a.docData?.name)}<br><b>Patient:</b> ${esc(a.userData?.name)}<br>
   <b>When:</b> ${esc(slotText(a))}<br><b>Fees:</b> ₹${esc(a.amount)}</p>`

export const notifyBookingConfirmed = async (a) => {
  await sendEmail({ to: a.userData?.email, subject: 'Appointment confirmed', html: layout('Appointment confirmed', `<p>Your payment was received and your appointment is confirmed.</p>${details(a)}`) })
  await sendEmail({ to: a.docData?.email, subject: 'New appointment booked', html: layout('New appointment', `<p>A new appointment has been booked with you.</p>${details(a)}`) })
}

export const notifyCancelled = async (a, { refunded } = {}) => {
  const note = refunded ? '<p>Your payment is being refunded to the original payment method.</p>' : ''
  await sendEmail({ to: a.userData?.email, subject: 'Appointment cancelled', html: layout('Appointment cancelled', `<p>${esc(a.cancelReason || 'Your appointment was cancelled.')}</p>${details(a)}${note}`) })
}

export const notifyReminder = async (a) => {
  return sendEmail({ to: a.userData?.email, subject: 'Appointment reminder', html: layout('Appointment reminder', `<p>This is a reminder of your upcoming appointment.</p>${details(a)}`) })
}
