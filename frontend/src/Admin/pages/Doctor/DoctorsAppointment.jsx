import React, { useContext, useEffect, useState } from 'react'
import { DoctorContext } from '../../context/DoctorContext'
import Pagination from '../../../components/Pagination.jsx'
import ListFilters from '../../../components/ListFilters.jsx'
import AppointmentList from '../../components/AppointmentList.jsx'

const DoctorsAppointment = () => {
  const {dToken, appointments, appointmentPage, appointmentsLoading, appointmentsError, getAppointments, CancelAppointment, CompleteAppointment, sendEmail} = useContext(DoctorContext)
  const [filtered, setFiltered] = useState(false)

  useEffect(()=>{
    if (dToken) {
      getAppointments(1, { search: '', status: '' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[dToken])

  return (
    <div className='w-full max-w-6xl p-4 sm:p-5'>
      <h1 className='mb-3 text-lg font-medium'>All Appointments</h1>
      <h2 className='sr-only'>Appointments list</h2>
      <ListFilters
        placeholder='Search patient name'
        statusOptions={[['upcoming', 'Upcoming'], ['unpaid', 'Waiting for payment'], ['paid', 'Paid'], ['completed', 'Completed'], ['cancelled', 'Cancelled']]}
        onChange={(filters)=> { setFiltered(!!(filters.search || filters.status)); getAppointments(1, filters) }}
      />

      <AppointmentList
        appointments={appointments}
        pageStart={(appointmentPage.page - 1) * 10}
        loading={appointmentsLoading}
        error={appointmentsError}
        onRetry={() => getAppointments(appointmentPage.page)}
        filtered={filtered}
        onCancel={CancelAppointment}
        onComplete={CompleteAppointment}
        onSendEmail={sendEmail}
      />

      <Pagination page={appointmentPage.page} pages={appointmentPage.pages} onPageChange={(p)=> getAppointments(p)} />
    </div>
  )
}

export default DoctorsAppointment
