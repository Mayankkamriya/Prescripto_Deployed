import { useContext, useState } from 'react'
import { AppContext } from '../context/AppContext'
import SendEmailDialog from './SendEmailDialog.jsx'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from '../../components/ui.jsx'

// Appointment list shared by the admin and the doctor panel: a table on large screens, cards on phones.
// onCancel / onComplete must return { success, message }.
const AppointmentList = ({ appointments, pageStart = 0, loading, error, onRetry, filtered, showDoctor, onCancel, onComplete, onSendEmail }) => {
  const { calculateAge, slotDateFormat, currency } = useContext(AppContext)
  const [dialog, setDialog] = useState(null) // { type: 'cancel' | 'complete', item }
  const [emailing, setEmailing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState('')

  const status = (item) => {
    if (item.cancelled) {
      const refund = item.refund?.state
      return (
        <div className='flex flex-col items-start gap-1'>
          <Badge tone='red'>Cancelled</Badge>
          {item.payment && <span className='text-xs text-gray-500'>Was paid</span>}
          {refund && <span className={`text-xs ${refund === 'FAILED' ? 'text-red-600 font-medium' : 'text-indigo-700'}`}>{refund === 'COMPLETED' ? 'Refunded' : refund === 'FAILED' ? 'Refund failed' : 'Refund pending'}</span>}
        </div>
      )
    }
    if (item.isCompleted) return <Badge tone='green'>Completed</Badge>
    return <Badge tone={item.payment ? 'blue' : 'amber'}>{item.payment ? 'Paid' : 'Waiting for payment'}</Badge>
  }

  const emailButton = (item) => onSendEmail && (
    <Button size='sm' variant='neutral' onClick={() => setEmailing(item)} aria-label={`Email ${item.userData?.name || 'the patient'}`}>Email</Button>
  )
  const actions = (item) => {
    if (item.cancelled || item.isCompleted) return emailButton(item)
    const mustPayFirst = !item.payment && !!item.expiresAt
    return (
      <div className='flex flex-wrap gap-2'>
        {emailButton(item)}
        <Button size='sm' variant='dangerOutline' onClick={() => { setDialogError(''); setDialog({ type: 'cancel', item }) }}>Cancel</Button>
        <Button size='sm' variant='outline' disabled={mustPayFirst} title={mustPayFirst ? 'The patient has not paid yet' : undefined} onClick={() => { setDialogError(''); setDialog({ type: 'complete', item }) }}>Complete</Button>
      </div>
    )
  }

  const run = async () => {
    setBusy(true)
    setDialogError('')
    const result = await (dialog.type === 'cancel' ? onCancel : onComplete)(dialog.item._id)
    setBusy(false)
    if (result?.success) setDialog(null)
    else setDialogError(result?.message || 'Something went wrong, please try again.')
  }

  const patient = (item) => (
    <div className='flex items-center gap-2 min-w-0'>
      {item.userData?.image
        ? <img className='w-8 h-8 rounded-full object-cover' src={item.userData.image} alt='' loading='lazy' />
        : <span className='w-8 h-8 rounded-full bg-gray-200 shrink-0' aria-hidden='true' />}
      <span className='truncate text-gray-800'>{item.userData?.name || 'Unknown patient'}</span>
    </div>
  )
  const doctor = (item) => (
    <div className='flex items-center gap-2 min-w-0'>
      {item.docData?.image
        ? <img className='w-8 h-8 rounded-full bg-gray-200 object-cover' src={item.docData.image} alt='' loading='lazy' />
        : <span className='w-8 h-8 rounded-full bg-gray-200 shrink-0' aria-hidden='true' />}
      <span className='truncate text-gray-800'>{item.docData?.name || 'Unknown doctor'}</span>
    </div>
  )

  // old records have no slot date: show when the booking was made instead, so the row is never date-less
  const bookedOn = (item) => (item.bookedAt ? new Date(item.bookedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
  const when = (item) => {
    const date = slotDateFormat(item.slotDate)
    if (date !== '-') return [date, item.slotTime].filter(Boolean).join(', ')
    return [bookedOn(item) && `${bookedOn(item)} (booked)`, item.slotTime].filter(Boolean).join(', ') || '-'
  }
  const money = (item) => `${currency}${item.amount ?? '-'}`

  // minmax(0, ...) stops long names or dates from pushing the columns out of line between rows
const cols = showDoctor
    ? 'md:grid-cols-[minmax(0,0.4fr)_minmax(0,2fr)_minmax(0,0.6fr)_minmax(0,1.7fr)_minmax(0,2fr)_minmax(0,0.8fr)_minmax(0,1.6fr)_minmax(0,1.8fr)]'
    : 'md:grid-cols-[minmax(0,0.4fr)_minmax(0,2fr)_minmax(0,0.6fr)_minmax(0,2fr)_minmax(0,0.8fr)_minmax(0,1.6fr)_minmax(0,1.8fr)]'

  let body
  if (loading && appointments.length === 0) {
    body = <div className='p-4 space-y-3' aria-hidden='true'>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className='h-12 w-full' />)}</div>
  } else if (error && appointments.length === 0) {
    body = <ErrorState message={error} onRetry={onRetry} />
  } else if (appointments.length === 0) {
    body = <EmptyState title={filtered ? 'No appointments match your search' : 'No appointments yet'} text={filtered ? 'Try a different name or clear the filter.' : 'New bookings will appear here.'} />
  } else {
    body = (
      <>
        {/* table on large screens */}
        <div className='hidden md:block'>
          <div className={`grid ${cols} gap-3 py-3 px-5 border-b text-xs font-medium uppercase tracking-wide text-gray-500`}>
            <p>#</p><p>Patient</p><p>Age</p><p>Date & time</p>{showDoctor && <p>Doctor</p>}<p>Fees</p><p>Status</p><p>Actions</p>
          </div>
          {appointments.map((item, index) => (
            <div key={item._id} className={`grid ${cols} gap-3 items-center py-3 px-5 border-b text-sm text-gray-600 hover:bg-gray-50`}>
              <p>{pageStart + index + 1}</p>
              {patient(item)}
              <p>{calculateAge(item.userData?.dob)}</p>
              <p>{when(item)}</p>
              {showDoctor && doctor(item)}
              <p>{money(item)}</p>
              {status(item)}
              {actions(item)}
            </div>
          ))}
        </div>

        {/* cards on phones and small tablets */}
        <div className='md:hidden divide-y'>
          {appointments.map((item) => (
            <div key={item._id} className='p-4 space-y-2 text-sm text-gray-600'>
              <div className='flex items-start justify-between gap-2'>
                {patient(item)}
                {status(item)}
              </div>
              <p><span className='text-gray-500'>When:</span> <span className='text-gray-800'>{when(item)}</span></p>
              {showDoctor && <div className='flex items-center gap-2'><span className='text-gray-500'>Doctor:</span>{doctor(item)}</div>}
              <p><span className='text-gray-500'>Fees:</span> <span className='text-gray-800'>{money(item)}</span> · <span className='text-gray-500'>Age:</span> {calculateAge(item.userData?.dob)}</p>
              {actions(item)}
            </div>
          ))}
        </div>
      </>
    )
  }

  const isCancel = dialog?.type === 'cancel'
  return (
    <>
      <div className={`bg-white border rounded-xl overflow-hidden transition-opacity ${loading && appointments.length > 0 ? 'opacity-60' : ''}`} aria-busy={loading}>
        {body}
      </div>

      <SendEmailDialog item={emailing} onSend={onSendEmail} onClose={() => setEmailing(null)} />

      <ConfirmDialog
        open={!!dialog}
        tone={isCancel ? 'danger' : 'primary'}
        title={isCancel ? 'Cancel this appointment?' : 'Mark this appointment as completed?'}
        message={dialog && (isCancel
          ? `${dialog.item.userData?.name || 'The patient'} on ${when(dialog.item)}. ${dialog.item.payment ? `Their payment of ${money(dialog.item)} will be refunded in full.` : 'Nothing has been charged yet.'}`
          : `${dialog.item.userData?.name || 'The patient'} on ${when(dialog.item)}. This cannot be undone.`)}
        confirmLabel={isCancel ? 'Yes, cancel it' : 'Mark completed'}
        cancelLabel='Go back'
        loading={busy}
        error={dialogError}
        onConfirm={run}
        onCancel={() => setDialog(null)}
      />
    </>
  )
}

export default AppointmentList
