import crypto from 'crypto'
import nodemailer from 'nodemailer'
import mongoose from 'mongoose'
import hospitalModel from '../models/hospitalModel.js'

/*
 * Chooses the mail account for an email.
 *  - A hospital with Gmail settings (address + 16 letter app password, saved by its admin) sends from its own account.
 *  - A hospital WITHOUT settings sends nothing (its patients never get mail from another hospital's address).
 *  - Records that belong to no hospital (older data) use the platform SMTP from the environment, if there is one.
 *
 * The app password is encrypted at rest with AES-256-GCM. The key is EMAIL_SECRET (recommended), otherwise JWT_SECRET.
 */

const secretKey = () => crypto.createHash('sha256').update(String(process.env.EMAIL_SECRET || process.env.JWT_SECRET || 'prescripto')).digest()

export const encryptSecret = (plain) => {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey(), iv)
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.')
}

export const decryptSecret = (stored) => {
  try {
    const [iv, tag, data] = String(stored).split('.').map((p) => Buffer.from(p, 'base64'))
    const decipher = crypto.createDecipheriv('aes-256-gcm', secretKey(), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return null // wrong key or damaged value: treated as "not configured"
  }
}

// Gmail SMTP. The host/port can be changed with env vars (used by the automated tests, never needed in production).
const gmailTransport = (user, pass) => {
  const port = Number(process.env.HOSPITAL_SMTP_PORT) || 465
  return nodemailer.createTransport({
    host: process.env.HOSPITAL_SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: process.env.HOSPITAL_SMTP_SECURE ? process.env.HOSPITAL_SMTP_SECURE === 'true' : port === 465,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  })
}

// Google shows the app password as four groups of four letters; spaces are only for reading
export const cleanAppPassword = (value) => String(value || '').replace(/\s+/g, '')
export const isValidAppPassword = (value) => /^[a-z]{16}$/i.test(cleanAppPassword(value))

// Checks with Gmail that the address and app password really work. Returns null when fine, or a readable problem.
export const verifyGmail = async (user, appPassword) => {
  try {
    await gmailTransport(user, cleanAppPassword(appPassword)).verify()
    return null
  } catch (error) {
    if (error.responseCode === 535 || /Invalid login|Username and Password not accepted|BadCredentials/i.test(error.message)) {
      return 'Gmail did not accept this email and app password. Check that 2-step verification is on and that you copied the 16 letter app password, not your normal password.'
    }
    if (/ETIMEDOUT|ECONNREFUSED|ENOTFOUND|timeout/i.test(error.message)) return 'Could not reach Gmail from the server. Please try again in a moment.'
    return `Gmail check failed: ${error.message}`
  }
}

// ---- platform (environment) SMTP, for records that belong to no hospital ----
let platformTransport = null
let warned = false
const platformMailer = () => {
  if (!process.env.SMTP_HOST) {
    if (!warned) { console.log('Platform email is not configured (SMTP_HOST missing)'); warned = true }
    return null
  }
  if (!platformTransport) {
    const port = Number(process.env.SMTP_PORT) || 587
    platformTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 8000, socketTimeout: 8000,
    })
  }
  return { transport: platformTransport, from: process.env.MAIL_FROM || process.env.SMTP_USER, brand: 'Prescripto', notifyEmail: null, hospitalId: null }
}

// ---- per hospital mailer, cached for a minute so a burst of emails reads the database once ----
const cache = new Map() // hospitalId -> { at, value }
const transports = new Map() // `${user}:${updatedAt}` -> transport

export const invalidateMailer = (hospitalId) => cache.delete(String(hospitalId))

const isId = (id) => /^[a-f\d]{24}$/i.test(String(id || '')) && mongoose.isValidObjectId(id)

/*
 * Returns { transport, from, brand, notifyEmail, hospitalId } or null when this hospital cannot send mail.
 * `reason` (second result) says why, for the logs and for the message shown to the admin.
 */
export const getMailer = async (hospitalId) => {
  if (!hospitalId) {
    const m = platformMailer()
    return { mailer: m, reason: m ? null : 'Email is not set up' }
  }
  const key = String(hospitalId)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 60000) return hit.value

  let value
  const hospital = isId(key) ? await hospitalModel.findById(key).lean() : null
  const s = hospital?.emailSettings
  if (!hospital) {
    value = { mailer: null, reason: 'Hospital not found' }
  } else if (!s?.enabled || !s.fromEmail || !s.appPasswordEnc) {
    value = { mailer: null, reason: 'Email is not set up for this hospital. The hospital admin can add the Gmail details under Email settings.' }
  } else {
    const pass = decryptSecret(s.appPasswordEnc)
    if (!pass) {
      value = { mailer: null, reason: 'The saved Gmail app password cannot be read. Please enter it again in Email settings.' }
    } else {
      const tKey = `${s.fromEmail}:${s.updatedAt}`
      if (!transports.has(tKey)) transports.set(tKey, gmailTransport(s.fromEmail, pass))
      value = {
        mailer: {
          transport: transports.get(tKey),
          from: `"${(s.fromName || hospital.name).replace(/["\r\n]/g, '')}" <${s.fromEmail}>`,
          brand: hospital.name,
          notifyEmail: s.notifyEmail || null,
          hospitalId: key,
        },
        reason: null,
      }
    }
  }
  cache.set(key, { at: Date.now(), value })
  return value
}
