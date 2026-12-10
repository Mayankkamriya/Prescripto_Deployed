import React, { useEffect, useContext, useMemo, useState } from 'react'
import {useNavigate, useParams} from  'react-router-dom'
import {AppContext} from '../context/AppContext'
import { assets } from '../assets/assets'
import RelatedDoctors from '../components/RelatedDoctors'
import { Button, ErrorState, InlineAlert, PaymentTrust, Skeleton } from '../components/ui.jsx'
import { usePageTitle } from '../hooks/usePageTitle'
import { optimizeImage } from '../utils/image.js'
import { buildSlots } from '../utils/slots.js'
import { toast } from 'react-toastify'
import axios  from 'axios'

const daysOfWeek = ['SUN','MON','TUE','WED','THU','FRI','SAT']

const Appointment = () => {
  const {docId} = useParams()
  const {fetchDoctor, currencySymbol, backendUrl, token, getUserAppointments} = useContext(AppContext)
  const navigate = useNavigate()

  const [docInfo, setDocInfo] = useState(null)
  const [loadError, setLoadError] = useState('')
  const getDoctorsData = async () => {
    const result = await fetchDoctor(docId)
    if (result.success) { setDocInfo(result.doctor); setLoadError('') }
    else setLoadError(result.message)
  }
  useEffect(() => { setDocInfo(null); setLoadError(''); getDoctorsData() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [docId])
  usePageTitle(docInfo ? `Book ${docInfo.name} (${docInfo.speciality})` : undefined)
  const docSlots = useMemo(() => (docInfo ? buildSlots(docInfo.slots_booked || {}) : []), [docInfo])

  const [slotIndex, setslotIndex] = useState(0)
  const [slotTime, setslotTime] = useState('')
  const [booking, setBooking] = useState(false)
  const [bookError, setBookError] = useState('')

  // another person took the slot we had picked: drop the selection so it cannot be sent by mistake
  useEffect(() => {
    if (slotTime && !docSlots[slotIndex]?.some((s) => s.time === slotTime)) setslotTime('')
  }, [docSlots, slotIndex, slotTime])

  const chooseDay = (index) => {
    setslotIndex(index)
    setslotTime('') // a time belongs to one day, never carry it over
    setBookError('')
  }

  const bookAppointment = async () => {
    setBookError('')
    if (!token) {
      toast.warn('Login to book appointment')
      return navigate('/login')
    }
    const picked = docSlots[slotIndex]?.find((s) => s.time === slotTime)
    if (!picked) return setBookError('Please choose a day and a time first.')

    setBooking(true)
    try {
      const { data } = await axios.post(backendUrl + '/api/user/book-appointment', {docId, slotDate: picked.slotDate, slotTime}, {headers:{token}})

      if (!data.success) {
        setBookError(data.message === 'Slot not available' ? 'Sorry, someone just booked that time. Please choose another slot.' : data.message || 'Could not book this slot. Please try again.')
        setslotTime('')
        getDoctorsData()
        setBooking(false)
        return
      }

      getDoctorsData()
      toast.success('Slot reserved for 15 minutes, please complete the payment')

      // open the payment straight away
      try {
        const pay = await axios.post(backendUrl + '/api/user/create-order', {appointmentId: data.appointmentId}, {headers:{token}})
        if (pay.data.success && pay.data.url) {
          window.location.href = pay.data.url
          return
        }
        toast.error(pay.data.message || 'Could not open the payment. Your slot is held, you can pay from My Appointments.')
      } catch {
        toast.error('Could not open the payment. Your slot is held, you can pay from My Appointments.')
      }
      navigate('/my-appointment')
      getUserAppointments(1)
    } catch (error) {
      console.log(error)
      setBookError(error.response?.data?.message || 'We could not reach the server. Check your connection and try again.')
      setBooking(false)
    }
  }

  if (loadError && !docInfo) return <ErrorState message={loadError} onRetry={getDoctorsData} />

  if (!docInfo) {
    return (
      <div className='flex flex-col sm:flex-row gap-4' aria-busy='true'>
        <Skeleton className='w-full sm:w-72 h-72' />
        <div className='flex-1 space-y-3'><Skeleton className='h-8 w-1/2' /><Skeleton className='h-4 w-1/3' /><Skeleton className='h-24 w-full' /></div>
      </div>
    )
  }

  const noSlotsAtAll = docSlots.every((day) => day.length === 0)

  return (
<div>
      {/*----------------- Doctor Details-------------------*/}
  <div className='flex flex-col sm:flex-row gap-4'>
  <div>
    <img className='bg-primary w-full sm:max-w-72 rounded-lg' src={optimizeImage(docInfo.image, 600)} width='600' height='600' decoding='async' alt={docInfo.name} />
  </div>

<div className='flex-1 border border-gray-400 rounded-lg p-8 py-7 bg-white mx-2 sm:mx-0 mt-[-80px] sm:mt-0'>

  {/*----------------- Doc Info : name, degree, experience -------------------*/}
    <h1 className='flex items-center gap-2 text-2xl font-medium text-gray-900'>
      {docInfo.name }
      <img className='w-5' src={assets.verified_icon} alt="Verified" />
    </h1>
    <div className='flex items-center gap-2 text-sm mt-1 text-gray-600'>
      <p>{docInfo.degree} - {docInfo.speciality}</p>
      <button className='py-0.5 px-2 border text-xs rounded-full'> {docInfo.experience} </button>
    </div>

      {/*----------------- Doctor About-------------------*/}
    <div>
      <p className='flex items-center gap-1 text-sm font-medium text-gray-900 mt-3'>
        About <img src={assets.info_icon} alt="" aria-hidden="true" />
      </p>
      <h2 className='mt-3 text-sm font-medium text-gray-900'>About {docInfo.name}</h2>
      <p className='text-sm text-gray-500 max-w-[700px] mt-1'>{docInfo.about}</p>
    </div>
      <p className='text-gray-500 font-medium mt-4'>
        Appointment fee: <span className='text-gray-600'>{currencySymbol}{docInfo.fees}</span>
      </p>
      </div>
    </div>

    {/*----------------- Book slots ---------------*/}
  <div className='sm:ml-72 sm:pl-4 mt-4 font-medium text-gray-700'>
    <h2>Booking slots</h2>

    {!docInfo.available && <InlineAlert tone='warning' className='mt-3 max-w-xl'>This doctor is not taking new bookings right now.</InlineAlert>}
    {docInfo.available && noSlotsAtAll && <InlineAlert tone='info' className='mt-3 max-w-xl'>There are no free slots in the next 7 days. Please check again later or choose another doctor.</InlineAlert>}

    <div className='flex gap-3 items-center w-full overflow-x-auto mt-4 pb-1' role='tablist' aria-label='Choose a day'>
  {
    docSlots.map((item,index) =>(
      <button type='button' role='tab' aria-selected={slotIndex === index} disabled={!item.length} onClick={()=> chooseDay(index)} className={`text-center py-6 min-w-16 rounded-full shrink-0 transition disabled:opacity-40 disabled:cursor-not-allowed
          ${slotIndex === index ? `bg-primary text-white` :`border border-gray-200`} `} key={index}>
        <span className='block'>{item[0] ? daysOfWeek[item[0].datetime.getDay()] : '-'}</span>
        <span className='block'>{item[0] ? item[0].datetime.getDate() : '-'}</span>
      </button>
    ))
  }
  </div>

  <div className='flex items-center gap-3 w-full overflow-x-auto mt-4 pb-1' role='radiogroup' aria-label='Choose a time'>
    { docSlots[slotIndex]?.length ? docSlots[slotIndex].map((item)=>(
    <button type='button' role='radio' aria-checked={item.time === slotTime} onClick={()=> { setslotTime(item.time); setBookError('') }} className={`text-sm font-light flex-shrink-0 px-5 py-2 rounded-full transition
      ${item.time === slotTime ? 'bg-primary text-white' : 'text-gray-600 border border-gray-300 hover:border-primary'} `} key={item.time}> {item.time.toLowerCase()} </button>
    )) : <p className='text-sm font-normal text-gray-500'>No free slots on this day. Try another day.</p> }
  </div>

  <div className='max-w-xl mt-5 space-y-3'>
    <InlineAlert>{bookError}</InlineAlert>
    <Button size='lg' loading={booking} disabled={!docInfo.available} onClick={bookAppointment} className='w-full sm:w-auto sm:px-14 font-light'>
      {booking ? 'Reserving your slot...' : slotTime ? `Book and pay ${currencySymbol}${docInfo.fees}` : 'Book an appointment'}
    </Button>
    <PaymentTrust />
  </div>
  <div className='h-6' />
</div>

  { /* Listing Related Doctors */ }
<RelatedDoctors docId={docId} speciality={docInfo.speciality}/>

</div>
  )
}

export default Appointment
