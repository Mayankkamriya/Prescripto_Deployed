import React, { useContext, useEffect, useState } from 'react'
import { AdminContext } from '../../context/AdminContext'
import Pagination from '../../../components/Pagination.jsx'
import ListFilters from '../../../components/ListFilters.jsx'
import AppointmentList from '../../components/AppointmentList.jsx'

const AllApointments = () => {
  const {atoken, isSuper, apiCall, appointments, appointmentPage, appointmentsLoading, appointmentsError, getAllAppointments, cancelAppointment, CompleteAppointment, sendEmail} = useContext(AdminContext)
  const [filtered, setFiltered] = useState(false)
  const [hospitals, setHospitals] = useState([])
  const [hospitalId, setHospitalId] = useState('')
  const [lastFilters, setLastFilters] = useState({ search: '', status: '' })
  useEffect(() => { if (atoken && isSuper) apiCall('get', '/api/admin/hospitals').then((d) => { if (d.success) setHospitals(d.hospitals) }) /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [atoken, isSuper])
  const pickHospital = (id) => { setHospitalId(id); setFiltered(!!(lastFilters.search || lastFilters.status || id)); getAllAppointments(1, { ...lastFilters, ...(id ? { hospitalId: id } : {}) }) }

  useEffect(()=>{
    if (atoken) {
      getAllAppointments(1, { search: '', status: '' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[atoken])

  return (
    <div className='w-full max-w-6xl p-4 sm:p-5'>
      <h1 className='mb-3 text-lg font-medium'>All Appointments</h1>
      <ListFilters
        placeholder='Search patient or doctor'
        statusOptions={[['upcoming', 'Upcoming'], ['unpaid', 'Waiting for payment'], ['paid', 'Paid'], ['completed', 'Completed'], ['cancelled', 'Cancelled']]}
        onChange={(filters)=> { setLastFilters(filters); setFiltered(!!(filters.search || filters.status || hospitalId)); getAllAppointments(1, { ...filters, ...(hospitalId ? { hospitalId } : {}) }) }}
      />
      {isSuper && hospitals.length > 0 && (
        <select aria-label='Filter by hospital' value={hospitalId} onChange={(e) => pickHospital(e.target.value)} className='mb-3 border rounded px-3 py-1.5 text-sm bg-white'>
          <option value=''>All hospitals</option>
          {hospitals.map((h) => <option key={h._id} value={h._id}>{h.name}</option>)}
        </select>
      )}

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
