import { useContext, useEffect, useMemo, useState } from 'react'
import { AppContext } from '../context/AppContext'
import { buildSlots, formatSlotDate } from '../utils/slots'
import { Button, InlineAlert, Skeleton } from './ui'

const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

// Lets the patient move an appointment to another free slot of the same doctor.
const RescheduleDialog = ({ appointment, onClose }) => {
  const { fetchDoctor, rescheduleAppointment } = useContext(AppContext)
  const [doctor, setDoctor] = useState(null)
  const [loadError, setLoadError] = useState('')
  const loadDoctor = async () => {
    setLoadError('')
    const result = await fetchDoctor(appointment.docId)
    if (result.success) setDoctor(result.doctor)
    else setLoadError(result.message)
  }
  useEffect(() => { loadDoctor() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [appointment.docId])
  const slots = useMemo(() => buildSlots(doctor?.slots_booked || {}), [doctor])
  const [dayIndex, setDayIndex] = useState(0)
  const [picked, setPicked] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !saving) onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [saving, onClose])

  const submit = async () => {
    if (!picked) return setError('Please choose a new time first.')
    setSaving(true)
    setError('')
    const result = await rescheduleAppointment(appointment._id, picked.slotDate, picked.time)
    setSaving(false)
    if (result.success) onClose()
    else { setError(result.message || 'Could not reschedule, please try again.'); setPicked(null) }
  }

  const left = 2 - (appointment.rescheduleCount || 0)

  return (
    <div className='fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4' onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose() }}>
      <div role='dialog' aria-modal='true' aria-label='Reschedule appointment' className='w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-xl p-6 text-left'>
        <h2 className='text-lg font-semibold text-gray-900'>Reschedule appointment</h2>
        <p className='mt-1 text-sm text-gray-600'>
          {appointment.docData?.name} · now on {formatSlotDate(appointment.slotDate)}, {appointment.slotTime}
        </p>
        <p className='mt-1 text-xs text-gray-500'>
          The fee stays the same, so nothing more to pay. You can move an appointment {left} more time{left === 1 ? '' : 's'}.
        </p>

        {!doctor ? (
          loadError
            ? <InlineAlert className='mt-4' tone='warning'>{loadError} <button type='button' className='underline font-medium' onClick={loadDoctor}>Try again</button></InlineAlert>
            : <div className='mt-4 space-y-3' aria-busy='true'><Skeleton className='h-10 w-full' /><Skeleton className='h-24 w-full' /></div>
        ) : (
          <>
            <div className='flex gap-2 overflow-x-auto mt-4 pb-1' role='tablist' aria-label='Choose a day'>
              {slots.map((daySlots, i) => (
                <button
                  key={i}
                  role='tab'
                  aria-selected={dayIndex === i}
                  disabled={!daySlots.length}
                  onClick={() => { setDayIndex(i); setPicked(null) }}
                  className={`min-w-14 py-3 rounded-full text-center text-sm shrink-0 transition ${dayIndex === i ? 'bg-primary text-white' : 'border border-gray-200 text-gray-700'} disabled:opacity-40`}
                >
                  <span className='block text-xs'>{daySlots[0] ? days[daySlots[0].datetime.getDay()] : '-'}</span>
                  <span className='block font-medium'>{daySlots[0]?.datetime.getDate() ?? '-'}</span>
                </button>
              ))}
            </div>

            <div className='flex flex-wrap gap-2 mt-4' role='radiogroup' aria-label='Choose a time'>
              {slots[dayIndex]?.length ? slots[dayIndex].map((s) => {
                const isCurrent = s.slotDate === appointment.slotDate && s.time === appointment.slotTime
                return (
                  <button
                    key={s.time}
                    role='radio'
                    aria-checked={picked?.time === s.time && picked?.slotDate === s.slotDate}
                    disabled={isCurrent}
                    onClick={() => { setPicked(s); setError('') }}
                    className={`px-4 py-2 rounded-full text-sm transition ${picked?.time === s.time && picked?.slotDate === s.slotDate ? 'bg-primary text-white' : 'border border-gray-300 text-gray-700 hover:border-primary'} disabled:opacity-40 disabled:cursor-not-allowed`}
                  >
                    {s.time.toLowerCase()}
                  </button>
                )
              }) : <p className='text-sm text-gray-500'>No free slots on this day.</p>}
            </div>
          </>
        )}

        <InlineAlert className='mt-4'>{error}</InlineAlert>

        <div className='mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2'>
          <Button variant='neutral' onClick={onClose} disabled={saving}>Close</Button>
          <Button onClick={submit} loading={saving} disabled={!doctor}>{picked ? `Move to ${formatSlotDate(picked.slotDate)}, ${picked.time.toLowerCase()}` : 'Confirm new time'}</Button>
        </div>
      </div>
    </div>
  )
}

export default RescheduleDialog
