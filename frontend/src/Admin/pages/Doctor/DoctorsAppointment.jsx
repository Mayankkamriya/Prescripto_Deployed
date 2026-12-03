import React, { useContext, useEffect } from 'react'
import { DoctorContext } from '../../context/DoctorContext'
import { AppContext } from '../../context/AppContext'
import { assets } from '../../assets/assets'
import Pagination from '../../../components/Pagination.jsx'
import ListFilters from '../../../components/ListFilters.jsx'

const DoctorsAppointment = () => {

  const {dToken, appointments, appointmentPage, appointmentsLoading, getAppointments, CancelAppointment, CompleteAppointment} = useContext(DoctorContext)
  const {calculateAge, slotDateFormat, currency}= useContext(AppContext)

  useEffect(()=>{
    if (dToken) {
      getAppointments(1, { search: '', status: '' })
    }
  },[dToken])

return (
  <div className='w-full max-w-6xl m-5'>
  <p className='mb-3 text-lg font-medium' > All Appointments</p>
  <ListFilters placeholder='Search patient name' statusOptions={[['upcoming', 'Upcoming'], ['unpaid', 'Waiting for payment'], ['paid', 'Paid'], ['completed', 'Completed'], ['cancelled', 'Cancelled']]} onChange={(filters)=> getAppointments(1, filters)} />

<div className='bg-white border rounded text-sm max-h-[80vh] min-h-[50vh] overflow-y-scroll' >
  <div className='max-sm:hidden grid grid-cols-[0.5fr_2fr_1fr_1fr_3fr_1fr_1fr] gap-1 py-3 px-6 border-b'>
    <p>#</p>
    <p>Patient</p>
    <p>Payment</p>
    <p>Age</p>
    <p>Date & Time</p>
    <p>Fees</p>
    <p>Action</p>
  </div>
  { 
  appointments.map((item,index)=>(
    <div key={item._id} className='flex flex-wrap justify-between max-sm:gap-5 max-sm:text-base sm:grid grid-cols-[0.5fr_2fr_1fr_1fr_3fr_1fr_1fr] gap-1 items-center text-gray-500 py-3 px-6 border-b hover:bg-gray-50'>
      <p className='max-sm:hidden'>{(appointmentPage.page - 1) * 10 + index + 1}</p>
      <div className='flex items-center gap-2'>
        <img className='w-8 rounded-full' src={item.userData?.image} alt="" /><p>{item.userData?.name || 'Unknown patient'}</p>
      </div>
      <div>
        <p className='text-xs inline border border-primary px-2 rounded-full'>
          {item.payment? 'Online' :'CASH'}
        </p>
      </div>
      <p className='max-sm:hidden'>{calculateAge(item.userData?.dob)}</p>
      <p>{slotDateFormat(item.slotDate)}, {item.slotTime}</p>
      <p>{currency}{item.amount}</p>

      {
        item.cancelled 
        ? <p className='text-red-400 text-xs font-medium'>Cancelled</p>
        : item.isCompleted
          ? <p className='text-green-500 text-xs font-medium' >Completed</p>
          : <div className='flex'>
              <img onClick={()=> CancelAppointment(item._id)} className='w-10 cursor-pointer' src={assets.cancel_icon} alt="" />
              <img onClick={()=> CompleteAppointment(item._id)} className='w-10 cursor-pointer' src={assets.tick_icon} alt="" />
            </div>
      }
    </div>
    ))
  }

  {!appointmentsLoading && appointments.length === 0 && <p className='text-center text-gray-400 py-10'>No appointments available</p>}
</div>

<Pagination page={appointmentPage.page} pages={appointmentPage.pages} onPageChange={(p)=> getAppointments(p)} />
 </div> )
}

export default DoctorsAppointment