import crypto from 'crypto'
import nodemailer from 'nodemailer'
import siteSettingsModel from '../models/siteSettingsModel.js'

/*
 * Chooses the mail account for an email: the Gmail address + 16 letter app password saved by the admin under
 * Email settings, or (if none is saved) the SMTP_* variables from the environment.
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
  const port = Number(process.env.GMAIL_SMTP_PORT) || 465
  return nodemailer.createTransport({
    host: process.env.GMAIL_SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: process.env.GMAIL_SMTP_SECURE ? process.env.GMAIL_SMTP_SECURE === 'true' : port === 465,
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

// ---- platform (environment) SMTP, used only when no Gmail account was saved in Email settings ----
let platformTransport = null
let warned = false
const platformMailer = () => {
  if (!process.env.SMTP_HOST) {
    if (!warned) { console.log('Email is not configured: set it up under Email settings in the admin panel'); warned = true }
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
  return { transport: platformTransport, from: process.env.MAIL_FROM || process.env.SMTP_USER, brand: 'Prescripto', notifyEmail: null }
}

// ---- the site mailer, cached for a minute so a burst of emails reads the database once ----
let cache = null // { at, value }
const transports = new Map() // `${user}:${updatedAt}` -> transport

export const invalidateMailer = () => { cache = null }

/*
 * Returns { mailer, reason }. mailer = { transport, from, brand, notifyEmail } or null when nothing can be sent.
 * `reason` says why, for the logs and for the message shown to the admin.
 */
export const getMailer = async () => {
  if (cache && Date.now() - cache.at < 60000) return cache.value

  const site = await siteSettingsModel.findOne({ key: 'site' }).lean()
  const s = site?.emailSettings
  let value
  if (s?.enabled && s.fromEmail && s.appPasswordEnc) {
    const pass = decryptSecret(s.appPasswordEnc)
    if (!pass) {
      value = { mailer: null, reason: 'The saved Gmail app password cannot be read. Please enter it again in Email settings.' }
    } else {
      const tKey = `${s.fromEmail}:${s.updatedAt}`
      if (!transports.has(tKey)) transports.set(tKey, gmailTransport(s.fromEmail, pass))
      value = {
        mailer: {
          transport: transports.get(tKey),
          from: `"${(s.fromName || 'Prescripto').replace(/["\r\n]/g, '')}" <${s.fromEmail}>`,
          brand: s.fromName || 'Prescripto',
          notifyEmail: s.notifyEmail || null,
        },
        reason: null,
      }
    }
  } else {
    const m = platformMailer()
    value = { mailer: m, reason: m ? null : 'Email is not set up. Add the Gmail details under Email settings.' }
  }
  cache = { at: Date.now(), value }
  return value
}
