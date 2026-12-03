import crypto from 'crypto'
import appointmentModel from '../models/appointmentModel.js'
import { createPayment as createGatewayPayment, getPaymentStatus, getMode } from './paymentService.js'

const getBackendUrl = (req) => {
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0]
  return `${proto}://${req.get('host')}`
}

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || process.env.VITE_FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')

const paymentRedirect = (res, status, appointmentId = '') =>
  res.redirect(`${getFrontendUrl()}/PaymentSuccess?status=${status}&appointmentId=${appointmentId}`)

// API to start a payment for an appointment (returns the gateway url)
export const createPayment = async (req, res) => {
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

    const orderId = `ORD${Date.now()}${crypto.randomBytes(4).toString('hex')}`
    const base = getBackendUrl(req)

    const { redirectUrl } = await createGatewayPayment({
      orderId,
      amountPaise: Math.round(appointment.amount * 100),
      callbackUrl: `${base}/api/user/payment-callback?orderId=${orderId}`,
      mockCheckoutUrl: `${base}/api/user/mock-checkout?orderId=${orderId}`,
    })

    await appointmentModel.findByIdAndUpdate(appointmentId, {
      paymentDetails: { orderId, amount: appointment.amount, state: 'PENDING', date: Date.now() },
    })

    res.json({ success: true, url: redirectUrl })
  } catch (error) {
    console.log('create payment error:', error.response?.data || error.message)
    res.json({ success: false, message: 'Could not start the payment, please try again' })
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
    if (appointment.payment) return paymentRedirect(res, 'success', appointmentId)

    const result = await getPaymentStatus({ orderId, mockState: appointment.paymentDetails.mockState })
    const amountOk = result.amountPaise === null || result.amountPaise === Math.round(appointment.amount * 100)

    if (result.state === 'COMPLETED' && amountOk) {
      await appointmentModel.findByIdAndUpdate(appointmentId, {
        payment: true,
        'paymentDetails.state': 'COMPLETED',
        'paymentDetails.transactionId': result.transactionId,
        'paymentDetails.date': Date.now(),
      })
      return paymentRedirect(res, 'success', appointmentId)
    }

    if (result.state === 'PENDING') return paymentRedirect(res, 'pending', appointmentId)

    await appointmentModel.findByIdAndUpdate(appointmentId, { 'paymentDetails.state': 'FAILED' })
    return paymentRedirect(res, 'failed', appointmentId)
  } catch (error) {
    console.log('payment callback error:', error.response?.data || error.message)
    return paymentRedirect(res, 'failed')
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
