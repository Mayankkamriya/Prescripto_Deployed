import axios from 'axios'

/*
 * Payment gateway wrapper.
 *
 * MODE (PAYMENT_MODE env, optional):
 *   "mock"    - built-in test gateway, no credentials needed (default when no PhonePe keys are set)
 *   "phonepe" - PhonePe Standard Checkout v2 (default when PHONEPE_CLIENT_ID + PHONEPE_CLIENT_SECRET are set)
 *
 * PhonePe environment (PHONEPE_ENV env, optional): "sandbox" (default, test mode) or "production".
 */

export const getMode = () => {
  const forced = (process.env.PAYMENT_MODE || '').toLowerCase()
  if (forced === 'mock' || forced === 'phonepe') return forced
  return process.env.PHONEPE_CLIENT_ID && process.env.PHONEPE_CLIENT_SECRET ? 'phonepe' : 'mock'
}

const isProduction = () => (process.env.PHONEPE_ENV || 'sandbox').toLowerCase() === 'production'

const urls = () =>
  isProduction()
    ? {
        token: 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token',
        base: 'https://api.phonepe.com/apis/pg/checkout/v2',
        payments: 'https://api.phonepe.com/apis/pg/payments/v2',
      }
    : {
        token: 'https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token',
        base: 'https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2',
        payments: 'https://api-preprod.phonepe.com/apis/pg-sandbox/payments/v2',
      }

// ---- PhonePe OAuth token (cached until it expires) ----
let cachedToken = null

const getAccessToken = async () => {
  const now = Math.floor(Date.now() / 1000)
  if (cachedToken && cachedToken.expiresAt - 60 > now) return cachedToken.value

  const body = new URLSearchParams({
    client_id: process.env.PHONEPE_CLIENT_ID,
    client_version: process.env.PHONEPE_CLIENT_VERSION || '1',
    client_secret: process.env.PHONEPE_CLIENT_SECRET,
    grant_type: 'client_credentials',
  })
  const { data } = await axios.post(urls().token, body.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  })
  cachedToken = { value: data.access_token, expiresAt: data.expires_at }
  return cachedToken.value
}

/**
 * Start a payment. Returns the url the browser must be sent to.
 * amountPaise: amount in paise (INR * 100)
 */
export const createPayment = async ({ orderId, amountPaise, callbackUrl, mockCheckoutUrl }) => {
  if (getMode() === 'mock') return { redirectUrl: mockCheckoutUrl }

  const token = await getAccessToken()
  const { data } = await axios.post(
    `${urls().base}/pay`,
    {
      merchantOrderId: orderId,
      amount: amountPaise,
      expireAfter: 900,
      paymentFlow: {
        type: 'PG_CHECKOUT',
        message: 'Appointment payment',
        merchantUrls: { redirectUrl: callbackUrl },
      },
    },
    { headers: { 'Content-Type': 'application/json', Authorization: `O-Bearer ${token}` } }
  )
  if (!data.redirectUrl) throw new Error('PhonePe did not return a redirect url')
  return { redirectUrl: data.redirectUrl }
}

/**
 * Ask the gateway for the real state of an order.
 * Returns { state: 'COMPLETED' | 'FAILED' | 'PENDING', amountPaise, transactionId }
 */
export const getPaymentStatus = async ({ orderId, mockState }) => {
  if (getMode() === 'mock') {
    return { state: mockState || 'PENDING', amountPaise: null, transactionId: `MOCKTXN_${orderId}` }
  }

  const token = await getAccessToken()
  const { data } = await axios.get(`${urls().base}/order/${encodeURIComponent(orderId)}/status`, {
    headers: { 'Content-Type': 'application/json', Authorization: `O-Bearer ${token}` },
  })
  const attempt = Array.isArray(data.paymentDetails) ? data.paymentDetails[0] : null
  return {
    state: data.state || 'PENDING',
    amountPaise: typeof data.amount === 'number' ? data.amount : null,
    transactionId: attempt?.transactionId || data.orderId || orderId,
  }
}

/**
 * Refund a paid order (full amount).
 * Returns { state: 'COMPLETED' | 'PENDING' | 'FAILED' }
 */
export const refundPayment = async ({ orderId, refundId, amountPaise }) => {
  if (getMode() === 'mock') return { state: 'COMPLETED' }

  const token = await getAccessToken()
  const { data } = await axios.post(
    `${urls().payments}/refund`,
    { merchantRefundId: refundId, originalMerchantOrderId: orderId, amount: amountPaise },
    { headers: { 'Content-Type': 'application/json', Authorization: `O-Bearer ${token}` } }
  )
  return { state: data.state || 'PENDING' }
}

export const getRefundStatus = async ({ refundId }) => {
  if (getMode() === 'mock') return { state: 'COMPLETED' }

  const token = await getAccessToken()
  const { data } = await axios.get(`${urls().payments}/refund/${encodeURIComponent(refundId)}/status`, {
    headers: { 'Content-Type': 'application/json', Authorization: `O-Bearer ${token}` },
  })
  return { state: data.state || 'PENDING' }
}
