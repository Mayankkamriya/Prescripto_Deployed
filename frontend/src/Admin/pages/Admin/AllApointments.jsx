import React, { useContext, useEffect, useState } from 'react'
import { AdminContext } from '../../context/AdminContext'
import Pagination from '../../../components/Pagination.jsx'
import ListFilters from '../../../components/ListFilters.jsx'
import AppointmentList from '../../components/AppointmentList.jsx'

const AllApointments = () => {
  const {atoken, appointments, appointmentPage, appointmentsLoading, appointmentsError, getAllAppointments, getAllDoctors, doctors, cancelAppointment, CompleteAppointment, sendEmail} = useContext(AdminContext)
  const [filtered, setFiltered] = useState(false)

  useEffect(()=>{
    if (atoken) {
      getAllAppointments(1, { search: '', status: '', sort: 'newest' })
      if (!doctors.length) getAllDoctors()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[atoken])

  return (
    <div className='w-full max-w-6xl p-4 sm:p-5'>
      <h1 className='mb-3 text-lg font-medium'>All Appointments</h1>
      <h2 className='sr-only'>Appointments list</h2>
      <ListFilters
        placeholder='Search patient or doctor'
        statusOptions={[['upcoming', 'Upcoming'], ['unpaid', 'Waiting for payment'], ['paid', 'Paid'], ['completed', 'Completed'], ['cancelled', 'Cancelled']]}
        doctorOptions={doctors.map((d)=> [d._id, d.name])}
        showDates
        showSort
        onChange={(filters)=> { setFiltered(!!(filters.search || filters.status || filters.docId || filters.from || filters.to)); getAllAppointments(1, filters) }}
      />

      <AppointmentList
        appointments={appointments}
        pageStart={(appointmentPage.page - 1) * 10}
        loading={appointmentsLoading}
        error={appointmentsError}
        onRetry={() => getAllAppointments(appointmentPage.page)}
        filtered={filtered}
        showDoctor
        onCancel={cancelAppointment}
        onComplete={CompleteAppointment}
        onSendEmail={sendEmail}
      />

      <Pagination page={appointmentPage.page} pages={appointmentPage.pages} onPageChange={(p)=> getAllAppointments(p)} />
    </div>
  )
}

export default AllApointments
