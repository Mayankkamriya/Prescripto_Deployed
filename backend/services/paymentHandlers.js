import crypto from 'crypto'
import appointmentModel from '../models/appointmentModel.js'
import { createPayment as createGatewayPayment, getMode } from './paymentService.js'
import { settlePayment } from './appointmentService.js'

const getBackendUrl = (req) => {
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0]
  return `${proto}://${req.get('host')}`
}

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || process.env.VITE_FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')

const paymentRedirect = (res, status, appointmentId = '') =>
  res.redirect(`${getFrontendUrl()}/PaymentSuccess?status=${status}&appointmentId=${appointmentId}`)

const REUSE_WINDOW_MS = 10 * 60 * 1000 // a pending order younger than this is reused, not duplicated

// API to start a payment for an appointment (returns the gateway url).
// Idempotent: clicking Pay twice (or two tabs) never creates two orders.
export const createPayment = async (req, res) => {
  let claimedOrderId = null
  let claimedAppointmentId = null
  try {
    const { appointmentId, userId } = req.body
    const appointment = await appointmentModel.findById(appointmentId)

    if (!appointment || appointment.userId !== userId) {
      return res.json({ success: false, message: 'Appointment not found' })
    }
    if (appointment.cancelled) {
      return res.json({ success: false, message: 'Appointment is cancelled' })
    }
    if (appointment.payment) {
      return res.json({ success: false, message: 'Appointment is already paid' })
    }

    // a payment that was started earlier may already be finished: check before making a new one
    if (appointment.paymentDetails?.orderId && appointment.paymentDetails.state === 'PENDING') {
      const settled = await settlePayment(appointment)
      if (settled?.payment) return res.json({ success: false, message: 'Appointment is already paid' })
    }

    const orderId = `ORD${Date.now()}${crypto.randomBytes(4).toString('hex')}`
    const now = Date.now()

    // atomically claim the right to create an order: only succeeds if there is no live pending order
    const claimed = await appointmentModel.findOneAndUpdate(
      {
        _id: appointmentId, payment: false, cancelled: false,
        $or: [
          { 'paymentDetails.orderId': { $exists: false } },
          { 'paymentDetails.state': { $nin: ['INITIATING', 'PENDING'] } },
          { 'paymentDetails.date': { $lt: now - REUSE_WINDOW_MS } },
        ],
      },
      { paymentDetails: { orderId, amount: appointment.amount, state: 'INITIATING', date: now } },
      { new: true }
    )

    if (!claimed) {
      // somebody else already started the payment: send the user to that same payment page
      const existing = await appointmentModel.findById(appointmentId)
      if (existing?.paymentDetails?.redirectUrl && existing.paymentDetails.state === 'PENDING') {
        return res.json({ success: true, url: existing.paymentDetails.redirectUrl })
      }
      return res.json({ success: false, message: 'A payment is already being started, please wait a moment' })
    }
    claimedOrderId = orderId
    claimedAppointmentId = appointmentId

    const base = getBackendUrl(req)
    const { redirectUrl } = await createGatewayPayment({
      orderId,
      amountPaise: Math.round(appointment.amount * 100),
      callbackUrl: `${base}/api/user/payment-callback?orderId=${orderId}`,
      mockCheckoutUrl: `${base}/api/user/mock-checkout?orderId=${orderId}`,
    })

    await appointmentModel.findOneAndUpdate(
      { _id: appointmentId, 'paymentDetails.orderId': orderId },
      { 'paymentDetails.state': 'PENDING', 'paymentDetails.redirectUrl': redirectUrl, 'paymentDetails.date': Date.now() }
    )

    res.json({ success: true, url: redirectUrl })
  } catch (error) {
    console.log('create payment error:', error.response?.data || error.message)
    if (claimedOrderId) {
      // the gateway did not accept the order: free the claim so the user can retry straight away
      await appointmentModel.findOneAndUpdate(
        { _id: claimedAppointmentId, 'paymentDetails.orderId': claimedOrderId },
        { 'paymentDetails.state': 'FAILED' }
      ).catch(() => {})
    }
    res.json({ success: false, message: 'Could not start the payment, please try again' })
  }
}

// Short summary shown on the payment result page. A payment that is still pending is re-checked with
// the gateway first, so the page can flip from "pending" to "paid" without the user doing anything.
export const paymentSummary = async (req, res) => {
  try {
    const { appointmentId, userId } = req.body
    let appointment = await appointmentModel.findById(String(req.query.appointmentId || appointmentId))
    if (!appointment || appointment.userId !== userId) {
      return res.json({ success: false, message: 'Appointment not found' })
    }

    if (!appointment.payment && appointment.paymentDetails?.state === 'PENDING') {
      appointment = (await settlePayment(appointment).catch(() => null)) || appointment
    }

    res.json({
      success: true,
      appointment: {
        id: appointment._id,
        doctorName: appointment.docData?.name,
        speciality: appointment.docData?.speciality,
        doctorImage: appointment.docData?.image,
        slotDate: appointment.slotDate,
        slotTime: appointment.slotTime,
        amount: appointment.amount,
        paid: appointment.payment,
        cancelled: appointment.cancelled,
        paymentState: appointment.paymentDetails?.state,
        transactionId: appointment.paymentDetails?.transactionId,
        paidAt: appointment.payment ? appointment.paymentDetails?.date : undefined,
      },
    })
  } catch (error) {
    console.log('payment summary error:', error.message)
    res.json({ success: false, message: 'Could not load the payment details' })
  }
}

// Gateway redirects the browser here after payment. The url is never trusted:
// the real state is fetched from the gateway and the amount is verified.
export const paymentCallback = async (req, res) => {
  try {
    const orderId = String(req.query.orderId || '')
    const appointment = await appointmentModel.findOne({ 'paymentDetails.orderId': orderId })
    if (!appointment) return paymentRedirect(res, 'failed')

    const appointmentId = String(appointment._id)
    const settled = await settlePayment(appointment)

    if (settled?.payment) return paymentRedirect(res, 'success', appointmentId)
    if (settled?.paymentDetails?.state === 'PENDING') return paymentRedirect(res, 'pending', appointmentId)
    return paymentRedirect(res, 'failed', appointmentId)
  } catch (error) {
    console.log('payment callback error:', error.response?.data || error.message)
    return paymentRedirect(res, 'failed')
  }
}

// PhonePe server-to-server notification. Nothing in the body is trusted: it only tells us WHICH order
// to re-check, and the real status always comes from the gateway API.
export const paymentWebhook = async (req, res) => {
  try {
    const user = process.env.PHONEPE_WEBHOOK_USER
    const pass = process.env.PHONEPE_WEBHOOK_PASS
    if (user && pass) {
      const expected = crypto.createHash('sha256').update(`${user}:${pass}`).digest('hex')
      if (String(req.headers.authorization || '').replace(/^SHA256\(|\)$/gi, '') !== expected) {
        return res.status(401).json({ success: false })
      }
    }

    const payload = req.body?.payload || {}
    const orderId = payload.merchantOrderId || payload.originalMerchantOrderId
    if (orderId) {
      const appointment = await appointmentModel.findOne({ 'paymentDetails.orderId': String(orderId) })
      if (appointment) await settlePayment(appointment)
    }
    res.json({ success: true })
  } catch (error) {
    console.log('webhook error:', error.message)
    res.json({ success: true }) // never make the gateway retry forever because of our own error
  }
}

// ---------- Built-in test gateway (only active when the mode resolves to "mock") ----------

const validOrderId = (id) => /^[\w-]{5,80}$/.test(String(id || ''))

export const mockCheckout = async (req, res) => {
  const orderId = req.query.orderId
  if (getMode() !== 'mock' || !validOrderId(orderId)) return res.status(404).send('Not found')

  const appointment = await appointmentModel.findOne({ 'paymentDetails.orderId': orderId })
  if (!appointment) return res.status(404).send('Order not found')

  res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Test Payment Gateway</title>
<style>body{font-family:sans-serif;background:#f3f4f6;display:flex;justify-content:center;padding-top:80px}
.card{background:#fff;padding:32px;border-radius:12px;max-width:360px;width:90%;box-shadow:0 2px 10px #0002;text-align:center}
.tag{background:#fef3c7;color:#92400e;padding:2px 10px;border-radius:99px;font-size:12px}
a{display:block;padding:12px;border-radius:8px;margin-top:12px;text-decoration:none;color:#fff}
.ok{background:#16a34a}.bad{background:#dc2626}.pend{background:#6b7280}</style></head><body><div class="card">
<span class="tag">TEST MODE - no real money</span>
<h2>Complete payment</h2>
<p>Amount: <b>&#8377;${Number(appointment.amount)}</b></p>
<a class="ok" href="/api/user/mock-pay?orderId=${orderId}&result=COMPLETED">Pay successfully</a>
<a class="bad" href="/api/user/mock-pay?orderId=${orderId}&result=FAILED">Simulate failure</a>
<a class="pend" href="/api/user/mock-pay?orderId=${orderId}&result=PENDING">Simulate pending</a>
</div></body></html>`)
}

export const mockPay = async (req, res) => {
  const { orderId, result } = req.query
  if (getMode() !== 'mock' || !validOrderId(orderId) || !['COMPLETED', 'FAILED', 'PENDING'].includes(result)) {
    return res.status(404).send('Not found')
  }
  await appointmentModel.findOneAndUpdate({ 'paymentDetails.orderId': orderId }, { 'paymentDetails.mockState': result })
  res.redirect(`/api/user/payment-callback?orderId=${orderId}`)
}
