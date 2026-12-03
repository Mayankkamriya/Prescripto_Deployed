import React, { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppContext } from '../context/AppContext'
import axios from 'axios'
import Pagination from '../components/Pagination.jsx'
import ListFilters from '../components/ListFilters.jsx'
import RescheduleDialog from '../components/RescheduleDialog.jsx'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, InlineAlert, PaymentTrust, Skeleton } from '../components/ui.jsx'
import { optimizeImage } from '../utils/image.js'
import { formatSlotDate } from '../utils/slots.js'

const AppointmentSkeleton = () => (
  <Card className='p-4 flex flex-col sm:flex-row gap-4' aria-hidden='true'>
    <Skeleton className='w-full sm:w-32 h-40 sm:h-32' />
    <div className='flex-1 space-y-2'>
      <Skeleton className='h-4 w-2/5' /><Skeleton className='h-3 w-1/4' /><Skeleton className='h-3 w-3/5' /><Skeleton className='h-3 w-1/3' />
    </div>
    <div className='sm:w-48 space-y-2'><Skeleton className='h-9 w-full rounded-full' /><Skeleton className='h-9 w-full rounded-full' /></div>
  </Card>
)

const MyAppointment = () => {
  const { token, backendUrl, currencySymbol, getUserAppointments, appointments, appointmentsLoading, appointmentsError, appointmentPage, cancelAppointment } = useContext(AppContext)
  const [visibleAppointmentId, setVisibleAppointmentId] = useState(null)
  const [payingId, setPayingId] = useState(null)
  const [payError, setPayError] = useState({}) // appointmentId -> message shown inside that card
  const [now, setNow] = useState(Date.now())
  const [filtered, setFiltered] = useState(false)
  const [toCancel, setToCancel] = useState(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [toReschedule, setToReschedule] = useState(null)

  // keeps the "pay within" countdown fresh
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (token) getUserAppointments(1, { search: '', status: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const handlePayment = async (appointmentId) => {
    setPayingId(appointmentId)
    setPayError((e) => ({ ...e, [appointmentId]: '' }))
    try {
      const { data } = await axios.post(backendUrl + '/api/user/create-order', { appointmentId }, { headers: { token } })
      if (data.success && data.url) {
        window.location.href = data.url // gateway (test or PhonePe) page
        return
      }
      setPayError((e) => ({ ...e, [appointmentId]: data.message || 'Could not start the payment. Please try again.' }))
    } catch (error) {
      console.log('error in payment', error)
      setPayError((e) => ({ ...e, [appointmentId]: error.response?.data?.message || 'We could not reach the payment service. Check your connection and try again.' }))
    }
    setPayingId(null)
  }

  const confirmCancel = async () => {
    setCancelling(true)
    setCancelError('')
    const result = await cancelAppointment(toCancel._id)
    setCancelling(false)
    if (result.success) setToCancel(null)
    else setCancelError(result.message || 'Could not cancel the appointment. Please try again.')
  }

  const changePage = (page) => {
    getUserAppointments(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const togglePaymentDetails = (appointmentId) => {
    setVisibleAppointmentId(visibleAppointmentId === appointmentId ? null : appointmentId)
  }

  const firstLoad = appointmentsLoading && appointments.length === 0

  return (
    <div className='m-4'>
      <h1 className='pb-3 mt-12 font-medium text-zinc-700 border-b'>My Appointments</h1>

      <div className='mt-3'>
        <ListFilters
          placeholder='Search by doctor name'
          statusOptions={[['upcoming', 'Upcoming'], ['unpaid', 'Waiting for payment'], ['paid', 'Paid'], ['completed', 'Completed'], ['cancelled', 'Cancelled']]}
          onChange={(filters) => { setFiltered(!!(filters.search || filters.status)); getUserAppointments(1, filters) }}
        />
      </div>

      <div className={`space-y-3 transition-opacity ${appointmentsLoading && !firstLoad ? 'opacity-60' : ''}`} aria-busy={appointmentsLoading}>
        {firstLoad ? (
          <>{[0, 1, 2].map((i) => <AppointmentSkeleton key={i} />)}</>
        ) : appointmentsError && appointments.length === 0 ? (
          <ErrorState message={appointmentsError} onRetry={() => getUserAppointments(appointmentPage.page)} />
        ) : appointments.length === 0 ? (
          <EmptyState
            title={filtered ? 'No appointments match your search' : 'No appointments yet'}
            text={filtered ? 'Try a different name or clear the filter.' : 'When you book a visit it will show up here, with its payment and receipt.'}
            action={!filtered && <Link to='/doctor'><Button>Find a doctor</Button></Link>}
          />
        ) : (
          appointments.map((item) => {
            const unpaidOpen = !item.cancelled && !item.payment && !item.isCompleted
            const expired = !!(item.expiresAt && item.expiresAt <= now)
            const canMove = !item.cancelled && !item.isCompleted && (item.rescheduleCount || 0) < 2
            return (
              <Card key={item._id} className='p-4 flex flex-col sm:flex-row gap-4'>
                <img className='w-full h-48 sm:w-32 sm:h-32 object-cover object-top bg-indigo-50 rounded-lg' src={optimizeImage(item.docData?.image, 200)} loading='lazy' decoding='async' alt='' />

                <div className='flex-1 min-w-0 text-sm text-zinc-600'>
                  <p className='text-neutral-800 font-semibold text-base'>{item.docData?.name || 'Doctor'}</p>
                  <p>{item.docData?.speciality}</p>
                  {(item.docData?.address?.line1 || item.docData?.address?.line2) && (
                    <p className='text-xs mt-2'>{[item.docData?.address?.line1, item.docData?.address?.line2].filter(Boolean).join(', ')}</p>
                  )}
                  <p className='mt-2'><span className='text-neutral-700 font-medium'>Date & time:</span> {formatSlotDate(item.slotDate)} | {item.slotTime || '-'}</p>
                  <p><span className='text-neutral-700 font-medium'>Fees:</span> {currencySymbol}{item.amount ?? '-'}</p>
                  <div className='mt-2 flex flex-wrap gap-2'>
                    {item.isCompleted ? <Badge tone='green'>Completed</Badge>
                      : item.cancelled ? <Badge tone='red'>Cancelled</Badge>
                      : item.payment ? <Badge tone='blue'>Paid</Badge>
                      : <Badge tone='amber'>Waiting for payment</Badge>}
                    {(item.rescheduleCount || 0) > 0 && <Badge>Rescheduled</Badge>}
                  </div>
                </div>

                <div className='flex flex-col gap-2 justify-center sm:w-52'>
                  {unpaidOpen && item.expiresAt && (
                    <p className={`text-xs text-center ${expired ? 'text-red-600' : 'text-amber-700'}`}>
                      {expired ? 'Payment time is over, this slot is being released' : `Pay within ${Math.max(Math.ceil((item.expiresAt - now) / 60000), 1)} min to keep this slot`}
                    </p>
                  )}
                  {unpaidOpen && !expired && (
                    <Button loading={payingId === item._id} onClick={() => handlePayment(item._id)}>
                      {payingId === item._id ? 'Opening payment...' : `Pay ${currencySymbol}${item.amount ?? ''} online`}
                    </Button>
                  )}
                  <InlineAlert>{payError[item._id]}</InlineAlert>
                  {unpaidOpen && !expired && <PaymentTrust />}

                  {item.payment && (
                    <Link to={`/invoice/${item._id}`}><Button variant='outline' className='w-full'>View invoice</Button></Link>
                  )}
                  {item.payment && item.paymentDetails && visibleAppointmentId !== item._id && (
                    <Button variant='neutral' onClick={() => togglePaymentDetails(item._id)}>Payment details</Button>
                  )}
                  {item.payment && item.paymentDetails && visibleAppointmentId === item._id && (
                    <div className='bg-gray-50 border rounded-lg p-3 text-xs relative break-all'>
                      <p className='font-semibold text-sm text-center mb-1'>Payment details</p>
                      <p><strong>Transaction ID:</strong> {item.paymentDetails.transactionId}</p>
                      <p><strong>Amount:</strong> {currencySymbol}{item.paymentDetails.amount}</p>
                      <p><strong>Status:</strong> {item.paymentDetails.state === 'COMPLETED' ? 'Success' : item.paymentDetails.state}</p>
                      <p><strong>Date:</strong> {item.paymentDetails.date ? new Date(item.paymentDetails.date).toLocaleString() : '-'}</p>
                      <button onClick={() => togglePaymentDetails(item._id)} aria-label='Close payment details' className='absolute top-1 right-2 text-gray-500 hover:text-black'>✖</button>
                    </div>
                  )}

                  {canMove && <Button variant='outline' onClick={() => setToReschedule(item)}>Reschedule</Button>}
                  {!item.cancelled && !item.isCompleted && (
                    <Button variant='dangerOutline' onClick={() => { setCancelError(''); setToCancel(item) }}>Cancel appointment</Button>
                  )}

                  {item.cancelled && item.cancelReason && <p className='text-xs text-center text-gray-500'>{item.cancelReason}</p>}
                  {item.cancelled && item.refund && (
                    <p className='text-xs text-center font-medium text-indigo-700'>
                      {item.refund.state === 'COMPLETED' ? `Refunded ${currencySymbol}${item.refund.amount}` : item.refund.state === 'FAILED' ? 'Refund failed, please contact support' : 'Refund is being processed'}
                    </p>
                  )}
                </div>
              </Card>
            )
          })
        )}
      </div>

      <Pagination page={appointmentPage.page} pages={appointmentPage.pages} onPageChange={changePage} />

      <ConfirmDialog
        open={!!toCancel}
        tone='danger'
        title='Cancel this appointment?'
        message={toCancel && (toCancel.payment
          ? `Your payment of ${currencySymbol}${toCancel.amount} will be refunded in full to the account you paid from. The slot on ${formatSlotDate(toCancel.slotDate)} at ${toCancel.slotTime} will be released.`
          : `The slot on ${formatSlotDate(toCancel.slotDate)} at ${toCancel.slotTime} will be released. Nothing has been charged.`)}
        confirmLabel='Yes, cancel it'
        cancelLabel='Keep appointment'
        loading={cancelling}
        error={cancelError}
        onConfirm={confirmCancel}
        onCancel={() => setToCancel(null)}
      />

      {toReschedule && <RescheduleDialog appointment={toReschedule} onClose={() => setToReschedule(null)} />}
    </div>
  )
}

export default MyAppointment
