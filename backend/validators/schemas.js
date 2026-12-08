import { z } from 'zod'

const text = (label, min, max) =>
  z.string({ required_error: `${label} is required`, invalid_type_error: `${label} must be text` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`)

const objectId = (label = 'id') =>
  z.string({ required_error: `${label} is required`, invalid_type_error: `${label} is invalid` })
    .regex(/^[a-f\d]{24}$/i, `${label} is invalid`)

const email = z.string({ required_error: 'Email is required', invalid_type_error: 'Email is invalid' })
  .trim().max(120, 'Email is too long').email('Please enter a valid email')

// bcrypt only uses the first 72 bytes of a password
const newPassword = (min = 8) => z.string({ required_error: 'Password is required', invalid_type_error: 'Password is invalid' })
  .min(min, `Password must be at least ${min} characters`).max(72, 'Password must be at most 72 characters')

const fees = z.coerce.number({ invalid_type_error: 'Fees must be a number' })
  .positive('Fees must be more than 0').max(100000, 'Fees are too high')

// a JSON string like {"line1":"..","line2":".."}
const addressJson = z.string({ required_error: 'Address is required' }).refine((value) => {
  try {
    const a = JSON.parse(value)
    return a && typeof a === 'object' && !Array.isArray(a) &&
      Object.values(a).every((v) => typeof v === 'string' && v.length <= 200)
  } catch {
    return false
  }
}, 'Address is invalid')

export const registerSchema = z.object({ name: text('Name', 2, 60), email, password: newPassword(8) })

export const loginSchema = z.object({
  email,
  password: z.string({ required_error: 'Password is required' }).min(1, 'Password is required').max(72, 'Invalid credentials'),
})

export const adminLoginSchema = z.object({
  email: z.string({ required_error: 'Email is required' }).max(120),
  password: z.string({ required_error: 'Password is required' }).max(200),
})

export const updateProfileSchema = z.object({
  name: text('Name', 2, 60),
  phone: z.string({ required_error: 'Phone is required' }).trim().regex(/^[0-9+\-\s()]{7,20}$/, 'Please enter a valid phone number'),
  dob: z.string({ required_error: 'Date of birth is required' }).refine((v) => {
    if (v === 'Not Selected') return true // the default for new accounts
    const d = new Date(v)
    return !isNaN(d.getTime()) && d <= new Date() && d.getFullYear() > 1900
  }, 'Please enter a valid date of birth'),
  gender: z.enum(['Male', 'Female', 'Other', 'Not Selected'], { errorMap: () => ({ message: 'Please select a valid gender' }) }),
  address: addressJson.optional(),
})

export const bookAppointmentSchema = z.object({
  docId: objectId('Doctor'),
  slotDate: z.string({ required_error: 'Slot date is required' }).regex(/^\d{1,2}_\d{1,2}_\d{4}$/, 'Slot date is invalid'),
  slotTime: z.string({ required_error: 'Slot time is required' }).trim().min(3, 'Slot time is invalid').max(15, 'Slot time is invalid'),
})

export const appointmentIdSchema = z.object({ appointmentId: objectId('Appointment') })
export const appointmentIdQuerySchema = appointmentIdSchema

export const addDoctorSchema = z.object({
  name: text('Name', 2, 60),
  email,
  password: newPassword(8),
  speciality: text('Speciality', 2, 60),
  degree: text('Degree', 2, 100),
  experience: text('Experience', 1, 30),
  about: text('About', 5, 1000),
  fees,
  address: addressJson,
})

export const doctorUpdateProfileSchema = z.object({
  fees: z.coerce.number({ invalid_type_error: 'Fees must be a number' }).min(0, 'Fees cannot be negative').max(100000, 'Fees are too high'),
  address: z.object({ line1: z.string().max(200).optional(), line2: z.string().max(200).optional() }, { invalid_type_error: 'Address is invalid' }),
  available: z.boolean({ invalid_type_error: 'Availability is invalid' }),
})

// list filters used by the appointment lists (query string)
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(['', 'upcoming', 'completed', 'cancelled', 'paid', 'unpaid']).optional(),
  search: z.string().max(60).optional(),
  sort: z.enum(['', 'newest', 'oldest']).optional(),
  from: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date is invalid')]).optional(),
  to: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date is invalid')]).optional(),
  docId: z.union([z.literal(''), objectId('Doctor')]).optional(),
})

export const analyticsQuerySchema = z.object({ days: z.coerce.number().int().min(7).max(90).optional() })

export const rescheduleSchema = z.object({
  appointmentId: objectId('Appointment'),
  slotDate: z.string({ required_error: 'Slot date is required' }).regex(/^\d{1,2}_\d{1,2}_\d{4}$/, 'Slot date is invalid'),
  slotTime: z.string({ required_error: 'Slot time is required' }).trim().min(3, 'Slot time is invalid').max(15, 'Slot time is invalid'),
})

// ---- email ----
const optionalEmail = z.union([z.literal(''), email]).optional()

export const emailSettingsSchema = z.object({
  enabled: z.boolean({ required_error: 'Choose whether email is on', invalid_type_error: 'Choose whether email is on' }),
  fromEmail: email,
  fromName: z.string().trim().max(60, 'Sender name must be at most 60 characters').optional(),
  notifyEmail: optionalEmail,
  appPassword: z.string().max(40, 'The app password is too long').optional(),
})

export const testEmailSchema = z.object({ to: optionalEmail })

export const sendEmailSchema = z.object({
  appointmentId: objectId('Appointment').optional(),
  to: email,
  subject: text('Subject', 3, 120),
  message: text('Message', 1, 3000),
})

export const emailLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(['', 'sent', 'failed', 'skipped']).optional(),
  by: z.enum(['', 'admin', 'doctor', 'system']).optional(),
  kind: z.enum(['', 'manual', 'booking', 'payment', 'cancel', 'reminder', 'test']).optional(),
  search: z.string().max(60).optional(),
})

export const doctorListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  speciality: z.string().max(40).optional(),
  search: z.string().max(60).optional(),
  available: z.enum(['', 'true']).optional(),
  sort: z.enum(['', 'low', 'high']).optional(),
  exclude: objectId('Doctor').optional(),
})

export const doctorIdParamSchema = z.object({ id: objectId('Doctor') })
