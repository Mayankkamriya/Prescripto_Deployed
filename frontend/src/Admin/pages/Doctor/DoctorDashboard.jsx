import React, { useContext, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { DoctorContext } from '../../context/DoctorContext'
import { assets } from '../../assets/assets'
import { AppContext } from '../../context/AppContext'
import { Card, Skeleton } from '../../../components/ui.jsx'
import AppointmentList from '../../components/AppointmentList.jsx'

const DoctorDashboard = () => {
  const {dToken, dashData, getDashData, CompleteAppointment, CancelAppointment}= useContext(DoctorContext)
  const {currency} = useContext(AppContext)

  useEffect(()=>{
    if (dToken) getDashData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[dToken])

  // keep the numbers in step with the list after an action
  const withRefresh = (action) => async (id) => {
    const result = await action(id)
    if (result?.success) getDashData()
    return result
  }

  const stats = dashData && [
    [assets.earning_icon, `${currency}${dashData.earnings}`, 'Earnings'],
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
        <Link to='/doctor-appointments' className='text-sm text-primary underline'>See all</Link>
      </div>
      <AppointmentList
        appointments={Array.isArray(dashData?.latestAppoitnments) ? dashData.latestAppoitnments : []}
        loading={!dashData}
        onCancel={withRefresh(CancelAppointment)}
        onComplete={withRefresh(CompleteAppointment)}
      />
    </div>
  )
}

export default DoctorDashboard
