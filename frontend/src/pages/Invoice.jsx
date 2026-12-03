import { useContext, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { AppContext } from '../context/AppContext'
import { Badge, Button, ErrorState, Skeleton } from '../components/ui.jsx'
import { formatSlotDate } from '../utils/slots.js'

// Printable invoice. "Download / print" opens the browser print dialog, where the patient can choose "Save as PDF".
const Invoice = () => {
  const { appointmentId } = useParams()
  const { backendUrl, token, currencySymbol } = useContext(AppContext)
  const [invoice, setInvoice] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await axios.get(`${backendUrl}/api/user/invoice`, { params: { appointmentId }, headers: { token } })
      if (data.success) setInvoice(data.invoice)
      else setError(data.message || 'Could not load the invoice')
    } catch (e) {
      setError(e.response?.data?.message || e.message)
    }
    setLoading(false)
  }

  useEffect(() => {
    if (token) load()
    else { setLoading(false); setError('Please log in to see your invoice.') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId, token])

  const money = (n) => `${currencySymbol}${Number(n ?? 0).toFixed(2)}`

  return (
    <div className='max-w-2xl mx-auto my-8'>
      <div className='flex items-center justify-between mb-4 print:hidden'>
        <Link to='/my-appointment' className='text-sm text-primary underline'>← My appointments</Link>
        <Button size='sm' disabled={!invoice} onClick={() => window.print()}>Download / print</Button>
      </div>

      {loading ? (
        <div className='border rounded-xl p-8 space-y-4' aria-hidden='true'>
          <Skeleton className='h-6 w-1/3' /><Skeleton className='h-4 w-1/2' /><Skeleton className='h-32 w-full' />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={token ? load : undefined} />
      ) : (
        <article className='border rounded-xl bg-white p-6 sm:p-10 print:border-0 print:p-0' aria-label={`Invoice ${invoice.number}`}>
          <header className='flex flex-wrap justify-between gap-4 border-b pb-5'>
            <div>
              <p className='text-2xl font-semibold text-primary'>Prescripto</p>
              <p className='text-xs text-gray-500'>Hospital appointment receipt</p>
            </div>
            <div className='text-sm text-right'>
              <p className='font-semibold text-gray-900'>Invoice {invoice.number}</p>
              <p className='text-gray-500'>Issued {new Date(invoice.issuedAt).toLocaleDateString()}</p>
              <div className='mt-1'><Badge tone={invoice.cancelled ? 'red' : 'green'}>{invoice.cancelled ? 'Cancelled' : 'Paid'}</Badge></div>
            </div>
          </header>

          <section className='grid sm:grid-cols-2 gap-6 py-5 text-sm'>
            <div>
              <p className='text-xs uppercase tracking-wide text-gray-500'>Billed to</p>
              <p className='mt-1 font-medium text-gray-900'>{invoice.patient.name || 'Patient'}</p>
              {invoice.patient.email && <p className='text-gray-600'>{invoice.patient.email}</p>}
              {/[1-9]/.test(invoice.patient.phone || '') && <p className='text-gray-600'>{invoice.patient.phone}</p>}
            </div>
            <div>
              <p className='text-xs uppercase tracking-wide text-gray-500'>Consultation</p>
              <p className='mt-1 font-medium text-gray-900'>{invoice.doctor.name || 'Doctor'}</p>
              <p className='text-gray-600'>{invoice.doctor.speciality}</p>
              <p className='text-gray-600'>{formatSlotDate(invoice.slotDate)} | {invoice.slotTime}</p>
            </div>
          </section>

          <table className='w-full text-sm border-t'>
            <thead>
              <tr className='text-left text-gray-500'><th className='py-3 font-medium'>Description</th><th className='py-3 font-medium text-right'>Amount</th></tr>
            </thead>
            <tbody>
              <tr className='border-t'><td className='py-3'>Consultation fee, {invoice.doctor.name || 'doctor'}</td><td className='py-3 text-right'>{money(invoice.amount)}</td></tr>
              {invoice.refund && (
                <tr className='border-t text-indigo-700'>
                  <td className='py-3'>Refund ({invoice.refund.state === 'COMPLETED' ? 'completed' : invoice.refund.state === 'FAILED' ? 'failed, contact support' : 'in progress'})</td>
                  <td className='py-3 text-right'>-{money(invoice.refund.amount)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className='border-t-2 font-semibold text-gray-900'>
                <td className='py-3'>{invoice.refund ? 'Net amount' : 'Total paid'}</td>
                <td className='py-3 text-right'>{money(invoice.refund ? invoice.amount - invoice.refund.amount : invoice.amount)}</td>
              </tr>
            </tfoot>
          </table>

          <footer className='mt-6 pt-4 border-t text-xs text-gray-500 space-y-1'>
            {invoice.transactionId && <p>Payment reference: <span className='font-mono break-all'>{invoice.transactionId}</span></p>}
            <p>This is a computer generated receipt and does not need a signature.</p>
          </footer>
        </article>
      )}
    </div>
  )
}

export default Invoice
