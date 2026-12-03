import React, { useContext, useEffect, useState } from 'react'
import { AppContext } from '../context/AppContext'
import axios from 'axios'
import { toast } from 'react-toastify'
import Loader from '../components/Loader.jsx'
import Pagination from '../components/Pagination.jsx'

const months = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const MyAppointment = () => {
  const { token, backendUrl, currencySymbol, getUserAppointments, appointments, appointmentsLoading, appointmentPage, cancelAppointment } = useContext(AppContext)
  const [visibleAppointmentId, setVisibleAppointmentId] = useState(null)
  const [payingId, setPayingId] = useState(null)

  const handlePayment = async (appointmentId) => {
    setPayingId(appointmentId)
    try {
      const { data } = await axios.post(backendUrl + '/api/user/create-order', { appointmentId }, { headers: { token } })

      if (data.success && data.url) {
        window.location.href = data.url // gateway (test or PhonePe) page
        return
      }
      toast.error(data.message || 'Could not start the payment')
    } catch (error) {
      console.log('error in payment', error)
      toast.error(error.response?.data?.message || error.message)
    }
    setPayingId(null)
  }

  const slotDateFormat = (slotDate) => {
    const dateArray = slotDate.split('_')
    return dateArray[0] + " " + months[Number(dateArray[1])] + " " + dateArray[2]
  }

  useEffect(() => {
    if (token) getUserAppointments(1)
  }, [token])

  const changePage = (page) => {
    getUserAppointments(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const togglePaymentDetails = (appointmentId) => {
    setVisibleAppointmentId(visibleAppointmentId === appointmentId ? null : appointmentId)
  }

  return (
    <div className='m-4'>
      <p className='pb-3 mt-12 font-medium text-zinc-700 border-b'>My Appointments</p>

      <div>
        {appointmentsLoading ? (
          <div className='flex justify-center items-center h-96'>
            <Loader />
          </div>
        ) : appointments.length === 0 ? (
          <p className='py-16 text-center text-gray-500'>You have no appointments yet.</p>
        ) : (
          appointments.map((item) => (
            <div className='grid grid-cols-[1fr_2fr] gap-4 sm:flex sm:gap-6 py-2 border-b' key={item._id}>
              <div>
                <img className='w-32 bg-indigo-50' src={item.docData.image} alt="" />
              </div>
              <div className='flex-1 text-sm text-zinc-600'>
                <p className='text-neutral-800 font-semibold'>{item.docData.name}</p>
                <p>{item.docData.speciality}</p>
                <p className='text-zinc-700 font-medium mt-1'>Address:</p>
                <p className='text-xs'>{item.docData.address?.line1}</p>
                <p className='text-xs'>{item.docData.address?.line2}</p>
                <p className='text-xs mt-1'><span className='text-sm text-neutral-700 font-medium'>Date & Time:</span> {slotDateFormat(item.slotDate)} | {item.slotTime}</p>
                <p className='text-xs mt-1'><span className='text-sm text-neutral-700 font-medium'>Fees:</span> {currencySymbol}{item.amount}</p>
              </div>

              <div className='flex flex-col gap-2 justify-center'>
                {item.payment && !item.isCompleted && <button className='sm:min-w-48 py-2 border rounded text-stone-500 bg-indigo-100'>Paid</button>}
                {!item.cancelled && !item.payment && !item.isCompleted && (
                  <button
                    disabled={payingId === item._id}
                    onClick={() => handlePayment(item._id)}
                    className='text-sm text-stone-500 text-center sm:min-w-48 py-2 border rounded hover:bg-primary hover:text-white transition-all duration-300 disabled:opacity-50'
                  >
                    {payingId === item._id ? 'Redirecting...' : 'Pay Online'}
                  </button>
                )}

                {item.payment && item.paymentDetails && visibleAppointmentId !== item._id && (
                  <button onClick={() => togglePaymentDetails(item._id)} className="sm:min-w-48 border bg-indigo-50 text-stone-500 px-4 py-2 rounded">
                    Show Payment Details
                  </button>
                )}

                {item.payment && item.paymentDetails && visibleAppointmentId === item._id && (
                  <div className="bg-gray-100 p-4 rounded mt-4 relative text-sm">
                    <h3 className="text-lg font-bold text-center">Payment Details</h3>
                    <p><strong>Transaction ID:</strong> {item.paymentDetails.transactionId}</p>
                    <p><strong>Amount:</strong> {currencySymbol}{item.paymentDetails.amount}</p>
                    <p><strong>Status:</strong> {item.paymentDetails.state === 'COMPLETED' ? 'Success' : item.paymentDetails.state}</p>
                    <p><strong>Payment Date:</strong> {item.paymentDetails.date ? new Date(item.paymentDetails.date).toLocaleString() : '-'}</p>
                    <button onClick={() => togglePaymentDetails(item._id)} className="absolute top-2 right-2 text-gray-500 hover:text-black">✖</button>
                  </div>
                )}

                {!item.cancelled && !item.isCompleted && (
                  <button onClick={() => cancelAppointment(item._id)} className='text-sm text-stone-500 text-center sm:min-w-48 py-2 border rounded hover:bg-red-600 hover:text-white transition-all duration-300'>
                    Cancel appointment
                  </button>
                )}

                {item.cancelled && !item.isCompleted && <button className='sm:min-w-48 py-2 border border-red-500 rounded text-red-500'>Appointment Cancelled</button>}
                {item.isCompleted && <button className='sm:min-w-48 py-2 border border-green-500 rounded text-green-500'>Completed</button>}
              </div>
            </div>
          ))
        )}
      </div>

      <Pagination page={appointmentPage.page} pages={appointmentPage.pages} onPageChange={changePage} />
    </div>
  )
}

export default MyAppointment
