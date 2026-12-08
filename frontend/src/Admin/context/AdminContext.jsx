import {  createContext, useRef, useState } from "react";
import axios from "axios";
import {toast} from 'react-toastify'

export const AdminContext = createContext()
export const AdminContextProvider =({children}) =>{

const [atoken,setAtoken] = useState(localStorage.getItem('aToken')? localStorage.getItem('aToken') :'')
// who is logged in: the super admin sees every hospital, a hospital admin only their own.
// A session saved before hospitals existed has no role and is the super admin.
const [adminRole, setAdminRole] = useState(localStorage.getItem('aRole') || 'superadmin')
const [hospitalName, setHospitalName] = useState(localStorage.getItem('aHospital') || '')
const isSuper = adminRole === 'superadmin'
const saveSession = ({ token, role, hospitalName: name }) => {
    localStorage.setItem('aToken', token)
    localStorage.setItem('aRole', role || 'superadmin')
    localStorage.setItem('aHospital', name || '')
    setAdminRole(role || 'superadmin')
    setHospitalName(name || '')
    setAtoken(token)
}
const clearSession = () => {
    ['aToken', 'aRole', 'aHospital'].forEach((k) => localStorage.removeItem(k))
    setAtoken('')
}
const apiCall = async (method, url, { data, params } = {}) => {
    try {
        const res = await axios({ method, url: backendUrl + url, data, params, headers: { atoken } })
        return res.data
    } catch (error) {
        return { success: false, message: error.response?.data?.message || 'We could not reach the server. Check your connection and try again.' }
    }
}
const [doctors, setDoctors] = useState([])
const [doctorsLoading, setDoctorsLoading] = useState(true)
const [doctorsError, setDoctorsError] = useState('')
const [appointments, setAppointments] = useState([])
const [appointmentPage, setAppointmentPage] = useState({ page: 1, pages: 1, total: 0 })
const [appointmentsLoading, setAppointmentsLoading] = useState(true)
const [appointmentsError, setAppointmentsError] = useState('')
const appointmentFilters = useRef({ search: '', status: '' })
const [dashData, setdashData] = useState(false)

const backendUrl = import.meta.env.VITE_BACKEND_URL

 const getAllDoctors = async()=>{
    setDoctorsLoading(true)
    try {
        const {data} =await axios.post(backendUrl +'/api/admin/all-doctors',{},{ headers:{atoken} })

        if (data.success) {
            setDoctors(data.doctors)
            setDoctorsError('')
        } else {
            setDoctorsError(data.message || 'Could not load doctors')
        }
    } catch (error) {
        setDoctorsError(error.response?.data?.message || error.message)
    } finally {
        setDoctorsLoading(false)
    }
  }

const changedAvailability = async (docId)=>{
    try {
        const { data } = await axios.post(backendUrl + '/api/admin/change-availability' ,{docId},{headers:{atoken}} )
        if (data.success) {
            toast.success(data.message)
            getAllDoctors()
        }
        return data
    } catch (error) {
        return { success: false, message: error.response?.data?.message || error.message }
    }
}

// passing `filters` ({search, status}) changes the filter; without it the last filter is kept
const getAllAppointments = async (page = 1, filters, limit = 10) =>{
    if (filters) appointmentFilters.current = filters
    setAppointmentsLoading(true)
    try {
        const {data} = await axios.get(backendUrl +'/api/admin/appointments', {params:{page, limit, ...appointmentFilters.current}, headers:{atoken}})

        if (data.success) {
            setAppointments(data.appointments)
            setAppointmentPage({ page: data.page, pages: data.pages, total: data.total })
            setAppointmentsError('')
        } else {
            setAppointmentsError(data.message || 'Could not load appointments')
        }

    } catch (error) {
        setAppointmentsError(error.response?.data?.message || error.message)
    } finally {
        setAppointmentsLoading(false)
    }
}

const cancelAppointment = async (appointmentId)=>{
    try {
        const {data} = await axios.post(backendUrl + '/api/admin/cancel-appointment', {appointmentId},{headers:{atoken}} )
        if (data.success) {
            toast.success(data.message)
            getAllAppointments(appointmentPage.page)
            getDashData() // keep the dashboard numbers in sync
        }
        return data
    } catch (error) {
        return { success: false, message: error.response?.data?.message || error.message }
    }
}

const CompleteAppointment = async (appointmentId) =>{
    try {
        const {data}  = await axios.post(backendUrl+'/api/admin/complete-appointment', {appointmentId}, {headers:{atoken} }); 

        if (data.success) {
            toast.success(data.message)
            getAllAppointments(appointmentPage.page)
            getDashData() // keep the dashboard numbers in sync
        }
        return data
    } catch (error) {
        console.log(error)
        return { success: false, message: error.response?.data?.message || error.message }
    }
}

const getDashData =async ()=>{
    try {
        const {data} = await axios.get( backendUrl + '/api/admin/dashboard', {headers: {atoken}})
        
        if (data.success) {
            setdashData(data.dashData)
        } else {
            toast.error(data.message)
        }

    } catch (error) {
        toast.error(error.message)
    }
}

    const value={ 
        atoken,setAtoken,backendUrl,getAllDoctors,
        adminRole, hospitalName, isSuper, saveSession, clearSession, apiCall,
        sendEmail: (payload) => apiCall('post', '/api/admin/send-email', { data: payload }),
        doctors, doctorsLoading, doctorsError, changedAvailability, appointments, appointmentPage, appointmentsLoading, appointmentsError,
        setAppointments, getAllAppointments, cancelAppointment,
        dashData, getDashData, CompleteAppointment
    }
return (

<AdminContext.Provider value={value}>
    {children}
</AdminContext.Provider>

    )}

// export default {AdminContextProvider,AdminContext}
export default AdminContextProvider