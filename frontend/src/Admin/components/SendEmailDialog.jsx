import { useEffect, useState } from 'react'
import { ConfirmDialog, Field } from '../../components/ui.jsx'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// a short starting message with the appointment details filled in; the sender edits it freely
const draftFor = (item) => {
  const name = item.userData?.name
  const doctor = item.docData?.name
  const date = item.slotDate ? String(item.slotDate).replace(/_/g, '/') : ''
  const when = date ? ` on ${date}${item.slotTime ? ` at ${item.slotTime}` : ''}` : ''
  return `Hello${name ? ` ${name}` : ''},

I am writing about your appointment${doctor ? ` with ${doctor}` : ''}${when}. The full appointment details are shown below this message.



If you have any questions, please reply to this email.

Thank you.`
}

// Write an email to the patient of an appointment, or to any address typed in the "To" box.
// onSend({ appointmentId, to, subject, message }) must return { success, message }.
const SendEmailDialog = ({ item, onSend, onClose }) => {
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)

  // start with the patient's address and a subject about the visit, both can be changed
  useEffect(() => {
    if (!item) return
    setTo(item.userData?.email || '')
    setSubject(item.slotTime ? `About your appointment with ${item.docData?.name || 'the doctor'}` : '')
    setMessage(draftFor(item))
    setErrors({}); setError(''); setDone(''); setBusy(false)
  }, [item])

  const submit = async () => {
    const found = {}
    if (!emailPattern.test(to.trim())) found.to = 'Enter a valid email address.'
    if (subject.trim().length < 3) found.subject = 'Write a subject (at least 3 characters).'
    if (!message.trim()) found.message = 'Write your message.'
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true); setError('')
    const result = await onSend({ appointmentId: item._id, to: to.trim(), subject: subject.trim(), message: message.trim() })
    setBusy(false)
    if (result?.success) { setDone(result.message || 'Email sent'); setTimeout(onClose, 1400) }
    else setError(result?.message || 'The email could not be sent. Please try again.')
  }

  return (
    <ConfirmDialog
      open={!!item}
      title='Send an email'
      message={item && `About the appointment of ${item.userData?.name || 'the patient'}. You can change the address to write to someone else.`}
      confirmLabel={done ? 'Sent' : 'Send email'}
      cancelLabel='Close'
      loading={busy}
      error={error}
      onConfirm={done ? onClose : submit}
      onCancel={onClose}
    >
      <div className='mt-4 space-y-3'>
        <Field label='To' type='email' value={to} onChange={(e) => { setTo(e.target.value); setErrors((x) => ({ ...x, to: '' })) }} error={errors.to} autoComplete='off' />
        <Field label='Subject' value={subject} maxLength={120} onChange={(e) => { setSubject(e.target.value); setErrors((x) => ({ ...x, subject: '' })) }} error={errors.subject} />
        <div>
          <label htmlFor='mail-body' className='block text-sm font-medium text-zinc-700'>Message</label>
          <textarea id='mail-body' rows={5} maxLength={3000} value={message} onChange={(e) => { setMessage(e.target.value); setErrors((x) => ({ ...x, message: '' })) }} aria-invalid={errors.message ? 'true' : undefined} className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${errors.message ? 'border-red-400 focus:ring-red-200' : 'border-zinc-300 focus:ring-indigo-200'}`} />
          {errors.message && <p className='mt-1 text-xs text-red-600'>{errors.message}</p>}
        </div>
        {done && <p role='status' className='text-sm text-green-700'>{done}</p>}
      </div>
    </ConfirmDialog>
  )
}

export default SendEmailDialog
