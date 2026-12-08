import crypto from 'crypto'
import appointmentModel from '../models/appointmentModel.js'
import { getPaymentStatus, refundPayment, getRefundStatus } from './paymentService.js'
import { notifyBookingConfirmed, notifyCancelled, notifyReminder, notifyPaymentFailed } from './emailService.js'
import { slotDateString, slotToTimestamp } from '../utils/helpers.js'

export const HOLD_MINUTES = 15 // how long a slot is held while waiting for payment
const GRACE_MS = 2 * 60 * 1000 // extra time before an unpaid appointment is cancelled

const errText = (error) => error.response?.data?.message || error.response?.data?.code || error.message

// ---------------- refunds ----------------

// Start a full refund for a paid appointment. Safe to call many times: only the first call starts it.
export const startRefund = async (appointment) => {
  if (!appointment?.payment || !appointment.paymentDetails?.orderId) return null

  const refundId = `RFD${Date.now()}${crypto.randomBytes(4).toString('hex')}`
  const claimed = await appointmentModel.findOneAndUpdate(
    { _id: appointment._id, 'refund.state': { $exists: false } },
    { refund: { id: refundId, state: 'PENDING', amount: appointment.amount, date: Date.now() } },
    { new: true }
  )
  if (!claimed) return null // a refund was already started

  try {
    const result = await refundPayment({
      orderId: appointment.paymentDetails.orderId,
      refundId,
      amountPaise: Math.round(appointment.amount * 100),
    })
    await appointmentModel.findByIdAndUpdate(appointment._id, { 'refund.state': result.state })
  } catch (error) {
    console.log('refund failed:', errText(error))
    await appointmentModel.findByIdAndUpdate(appointment._id, { 'refund.state': 'FAILED', 'refund.error': String(errText(error)).slice(0, 200) })
  }
  return appointmentModel.findById(appointment._id)
}

// ---------------- cancelling ----------------

/*
 * Cancel an appointment atomically. Only a still-active appointment matching `filter` can be cancelled,
 * so two cancels can never both win. The slot is freed automatically: the unique slot index ignores
 * cancelled appointments. A paid appointment is refunded.
 * Returns the cancelled appointment, or null if nothing matched.
 */
export const cancelAppointmentAtomic = async (filter, reason) => {
  const cancelled = await appointmentModel.findOneAndUpdate(
    { ...filter, cancelled: false, isCompleted: false },
    { cancelled: true, cancelReason: reason },
    { new: true }
  )
  if (!cancelled) return null

  let latest = cancelled
  if (cancelled.payment) latest = (await startRefund(cancelled)) || cancelled
  await notifyCancelled(latest, { refunded: !!cancelled.payment })
  return latest
}

// ---------------- payment settlement ----------------

/*
 * Ask the gateway what really happened to the appointment's order and update the appointment.
 * Used by the redirect callback, the webhook and the background reconcile, so the logic is in one place.
 * The gateway answer is the only thing trusted, never the request that triggered this.
 */
export const settlePayment = async (appointment) => {
  const orderId = appointment.paymentDetails?.orderId
  if (!orderId || appointment.payment) return appointment

  const result = await getPaymentStatus({ orderId, mockState: appointment.paymentDetails.mockState })
  const amountOk = result.amountPaise === null || result.amountPaise === Math.round(appointment.amount * 100)

  if (result.state === 'COMPLETED' && amountOk) {
    // only one caller can flip payment false -> true (callback + webhook + reconcile can all arrive together)
    const paid = await appointmentModel.findOneAndUpdate(
      { _id: appointment._id, payment: false },
      {
        payment: true,
        'paymentDetails.state': 'COMPLETED',
        'paymentDetails.transactionId': result.transactionId,
        'paymentDetails.date': Date.now(),
      },
      { new: true }
    )
    if (!paid) return appointmentModel.findById(appointment._id)

    if (paid.cancelled) {
      // paid after the appointment was cancelled (e.g. the hold expired): give the money back
      return (await startRefund(paid)) || paid
    }
    await notifyBookingConfirmed(paid)
    return paid
  }

  if (result.state === 'PENDING') return appointment

  const failedState = result.state === 'COMPLETED' ? 'AMOUNT_MISMATCH' : 'FAILED'
  if (failedState === 'AMOUNT_MISMATCH') console.log('payment amount mismatch for order', orderId)
  const failed = await appointmentModel.findOneAndUpdate(
    { _id: appointment._id, payment: false, 'paymentDetails.state': { $ne: failedState } }, // so the failure email goes out only once
    { 'paymentDetails.state': failedState },
    { new: true }
  )
  if (failed) await notifyPaymentFailed(failed)
  return failed || appointmentModel.findById(appointment._id) // someone else settled it in the meantime
}

// ---------------- background jobs (run lazily on requests + by the cron endpoint) ----------------

const safe = async (label, fn) => {
  try {
    return await fn()
  } catch (error) {
    console.log(`${label} failed:`, errText(error))
    return 0
  }
}

// unpaid appointments whose hold ran out are cancelled, which frees the slot
const expireUnpaid = async () => {
  const expired = await appointmentModel.find({
    payment: false, cancelled: false, isCompleted: false,
    expiresAt: { $lt: Date.now() - GRACE_MS },
  }).limit(50)

  let count = 0
  for (const appointment of expired) {
    // the customer may have paid and the redirect got lost: check with the gateway first
    if (appointment.paymentDetails?.orderId) {
      const settled = await safe('settle before expiry', () => settlePayment(appointment))
      if (settled?.payment) continue
    }
    const cancelled = await cancelAppointmentAtomic({ _id: appointment._id, payment: false }, 'Cancelled because the payment was not completed in time')
    if (cancelled) count++
  }
  return count
}

// payments left "pending" (browser closed, redirect lost) are checked with the gateway
const reconcilePending = async () => {
  // an order that was never sent to the gateway (server crashed) is a failed attempt
  await appointmentModel.updateMany(
    { payment: false, 'paymentDetails.state': 'INITIATING', 'paymentDetails.date': { $lt: Date.now() - 5 * 60000 } },
    { 'paymentDetails.state': 'FAILED' }
  )

  const pending = await appointmentModel.find({
    payment: false,
    'paymentDetails.state': 'PENDING',
    'paymentDetails.date': { $lt: Date.now() - 2 * 60000, $gt: Date.now() - 6 * 3600000 },
  }).limit(50)

  let count = 0
  for (const appointment of pending) {
    const settled = await safe('reconcile payment', () => settlePayment(appointment))
    if (settled?.payment) count++
  }
  return count
}

// refunds still "pending" are checked with the gateway
const reconcileRefunds = async () => {
  const refunds = await appointmentModel.find({
    'refund.state': 'PENDING',
    'refund.date': { $lt: Date.now() - 2 * 60000 },
  }).limit(50)

  for (const appointment of refunds) {
    await safe('reconcile refund', async () => {
      const result = await getRefundStatus({ refundId: appointment.refund.id })
      if (result.state !== 'PENDING') {
        await appointmentModel.findByIdAndUpdate(appointment._id, { 'refund.state': result.state })
      }
    })
  }
  return refunds.length
}

let lastRun = 0

// The public doctor list only needs freed slots, so it skips the slow gateway checks (those run on other requests and the cron).
let lastLight = 0
export const expireHoldsOnly = async () => {
  if (Date.now() - lastLight < 15000) return null
  lastLight = Date.now()
  return safe('expire unpaid', expireUnpaid)
}

// Cheap to call often: runs at most once every 30 seconds per server instance.
export const runMaintenance = async ({ force = false } = {}) => {
  if (!force && Date.now() - lastRun < 30000) return null
  lastRun = Date.now()
  return {
    expired: await safe('expire unpaid', expireUnpaid),
    reconciled: await safe('reconcile pending', reconcilePending),
    refundsChecked: await safe('reconcile refunds', reconcileRefunds),
  }
}

// Remind patients of confirmed appointments in the next ~30 hours (each appointment only once).
export const sendReminders = async () => {
  const now = Date.now()
  const candidates = await appointmentModel.find({
    cancelled: false, isCompleted: false, reminderSent: { $ne: true },
    $or: [{ payment: true }, { expiresAt: { $exists: false } }],
    slotDate: { $in: [slotDateString(now), slotDateString(now + 86400000), slotDateString(now + 2 * 86400000)] },
  }).limit(200)

  let sent = 0
  for (const appointment of candidates) {
    const when = slotToTimestamp(appointment.slotDate, appointment.slotTime)
    if (!(when > now && when - now <= 30 * 3600000)) continue

    // claim first so two runs can never send the same reminder twice
    const claimed = await appointmentModel.findOneAndUpdate({ _id: appointment._id, reminderSent: { $ne: true } }, { reminderSent: true })
    if (!claimed) continue
    const ok = await notifyReminder(appointment)
    if (ok) sent++
    else await appointmentModel.findByIdAndUpdate(appointment._id, { reminderSent: false }) // try again next run
  }
  return sent
}
