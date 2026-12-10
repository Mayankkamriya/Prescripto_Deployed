import React, { useContext, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { AdminContext } from '../../context/AdminContext'
import { assets } from '../../assets/assets'
import { Card, Skeleton } from '../../../components/ui.jsx'
import AppointmentList from '../../components/AppointmentList.jsx'

const Dashboard = () => {
  const {atoken, getDashData, cancelAppointment, dashData, CompleteAppointment} = useContext(AdminContext)

  useEffect(()=>{
    if (atoken) getDashData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[atoken])

  const stats = dashData && [
    [assets.doctor_icon, dashData.doctors, 'Doctors'],
    [assets.appointment_icon, dashData.appointments, 'Appointments'],
    [assets.patients_icon, dashData.patients, 'Patients'],
  ]

  return (
    <div className='p-4 sm:p-5 max-w-6xl'>
      <h1 className='mb-3 text-lg font-medium'>Dashboard</h1>
      <h2 className='sr-only'>Overview</h2>
      <div className='grid grid-cols-1 sm:grid-cols-3 gap-3'>
        {stats ? stats.map(([icon, value, label]) => (
          <Card key={label} className='flex items-center gap-3 p-4'>
            <img className='w-12' src={icon} alt='' />
            <div><p className='text-xl font-semibold text-gray-700'>{value}</p><h3 className='font-normal text-gray-500'>{label}</h3></div>
          </Card>
        )) : [0, 1, 2].map((i) => <Skeleton key={i} className='h-20' />)}
      </div>

      <div className='flex items-center justify-between mt-8 mb-3'>
        <h2 className='font-semibold'>Latest bookings</h2>
        <div className='flex gap-4 text-sm'>
          <Link to='/analytics' className='text-primary underline'>Payments and analytics</Link>
          <Link to='/all-appointments' className='text-primary underline'>See all</Link>
        </div>
      </div>
      <AppointmentList
        appointments={dashData?.latestAppointments || []}
        loading={!dashData}
        showDoctor
        onCancel={cancelAppointment}
        onComplete={CompleteAppointment}
      />
    </div>
  )
}

export default Dashboard
