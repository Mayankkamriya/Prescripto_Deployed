import crypto from 'crypto'
import axios from 'axios'

/*
 * Payment gateway wrapper.
 *
 * MODE (PAYMENT_MODE env, optional):
 *   "mock"    - built-in test gateway, no credentials needed (default when no PhonePe keys are set)
 *   "phonepe" - PhonePe Standard Checkout v2 (default when PHONEPE_CLIENT_ID + PHONEPE_CLIENT_SECRET are set)
 *   "phonepe-v1" - PhonePe classic API with a merchant id and salt key (default when PHONEPE_MERCHANT_ID + PHONEPE_SALT_KEY are set
 *                  and no v2 keys are). PHONEPE_SALT_INDEX defaults to 1.
 *
 * PhonePe environment (PHONEPE_ENV env, optional): "sandbox" (default, test mode) or "production".
 */

export const getMode = () => {
  const forced = (process.env.PAYMENT_MODE || '').toLowerCase()
  if (forced === 'mock' || forced === 'phonepe' || forced === 'phonepe-v1') return forced
  if (process.env.PHONEPE_CLIENT_ID && process.env.PHONEPE_CLIENT_SECRET) return 'phonepe'
  return process.env.PHONEPE_MERCHANT_ID && process.env.PHONEPE_SALT_KEY ? 'phonepe-v1' : 'mock'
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

// ---- PhonePe classic API (merchant id + salt key). Every request is signed: sha256(body + path + saltKey) + "###" + saltIndex ----
const v1Base = () => (isProduction() ? 'https://api.phonepe.com/apis/hermes' : 'https://api-preprod.phonepe.com/apis/pg-sandbox')
const v1Sign = (text) => `${crypto.createHash('sha256').update(text + process.env.PHONEPE_SALT_KEY).digest('hex')}###${process.env.PHONEPE_SALT_INDEX || '1'}`
const V1_USER = 'MUID' // the classic API wants a user id; the app does not need to share real ones

const v1Post = async (path, payload) => {
  const request = Buffer.from(JSON.stringify({ merchantId: process.env.PHONEPE_MERCHANT_ID, ...payload })).toString('base64')
  const { data } = await axios.post(v1Base() + path, { request }, { headers: { 'Content-Type': 'application/json', 'X-VERIFY': v1Sign(request + path) } })
  return data
}

const v1Get = async (path) => {
  const { data } = await axios.get(v1Base() + path, { headers: { 'Content-Type': 'application/json', 'X-VERIFY': v1Sign(path), 'X-MERCHANT-ID': process.env.PHONEPE_MERCHANT_ID } })
  return data
}

const v1State = (data) => {
  const code = String(data?.code || '')
  if (code === 'PAYMENT_SUCCESS') return 'COMPLETED'
  if (code === 'PAYMENT_PENDING' || code === 'INTERNAL_SERVER_ERROR' || code === 'TOO_MANY_REQUESTS') return 'PENDING'
  if (code === 'TRANSACTION_NOT_FOUND') return 'PENDING' // the user may not have reached the payment page yet
  return 'FAILED' // PAYMENT_ERROR, PAYMENT_DECLINED, TIMED_OUT, AUTHORIZATION_FAILED ...
}

/**
 * Start a payment. Returns the url the browser must be sent to.
 * amountPaise: amount in paise (INR * 100)
 */
export const createPayment = async ({ orderId, amountPaise, callbackUrl, mockCheckoutUrl }) => {
  if (getMode() === 'mock') return { redirectUrl: mockCheckoutUrl }

  if (getMode() === 'phonepe-v1') {
    const data = await v1Post('/pg/v1/pay', {
      merchantTransactionId: orderId, merchantUserId: V1_USER, amount: amountPaise,
      redirectUrl: callbackUrl, redirectMode: 'REDIRECT', callbackUrl, paymentInstrument: { type: 'PAY_PAGE' },
    })
    const url = data?.data?.instrumentResponse?.redirectInfo?.url
    if (!data?.success || !url) throw new Error('PhonePe did not return a redirect url')
    return { redirectUrl: url }
  }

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

  if (getMode() === 'phonepe-v1') {
    const mid = process.env.PHONEPE_MERCHANT_ID
    const data = await v1Get(`/pg/v1/status/${mid}/${encodeURIComponent(orderId)}`).catch((error) => error.response?.data || Promise.reject(error))
    return { state: v1State(data), amountPaise: typeof data?.data?.amount === 'number' ? data.data.amount : null, transactionId: data?.data?.transactionId || orderId }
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

  if (getMode() === 'phonepe-v1') {
    const data = await v1Post('/pg/v1/refund', { merchantUserId: V1_USER, originalTransactionId: orderId, merchantTransactionId: refundId, amount: amountPaise, callbackUrl: process.env.PHONEPE_REFUND_CALLBACK_URL || 'https://example.com/refund-callback' })
    if (!data?.success) throw new Error(data?.message || data?.code || 'PhonePe refused the refund')
    return { state: v1State({ code: data.code === 'PAYMENT_SUCCESS' ? 'PAYMENT_SUCCESS' : 'PAYMENT_PENDING' }) }
  }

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

  if (getMode() === 'phonepe-v1') {
    const data = await v1Get(`/pg/v1/status/${process.env.PHONEPE_MERCHANT_ID}/${encodeURIComponent(refundId)}`).catch((error) => error.response?.data || Promise.reject(error))
    return { state: v1State(data) }
  }

  const token = await getAccessToken()
  const { data } = await axios.get(`${urls().payments}/refund/${encodeURIComponent(refundId)}/status`, {
    headers: { 'Content-Type': 'application/json', Authorization: `O-Bearer ${token}` },
  })
  return { state: data.state || 'PENDING' }
}
