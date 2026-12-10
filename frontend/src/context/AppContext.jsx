import { BACKEND_URL } from '../config.js'
import { createContext, useEffect, useRef, useState } from "react";
import axios from "axios"
import {toast} from 'react-toastify'

export const AppContext = createContext()
const AppContextProvider =(props) =>{

    const currencySymbol ='₹'
    const backendUrl = BACKEND_URL
    const [token, setToken] = useState( localStorage.getItem('token')?localStorage.getItem('token'): false)

    const [userData, setUserData] = useState(false)
    const [appointments, setAppointments] = useState([])
    const [appointmentsLoading, setAppointmentsLoading] = useState(true)
    const [appointmentsError, setAppointmentsError] = useState('')
    const [appointmentPage, setAppointmentPage] = useState({ page: 1, pages: 1, total: 0 })
    const appointmentFilters = useRef({ search: '', status: '' })

// The server sends lists as base64 text. This reads it back (UTF-8 safe, so names with accents or the rupee sign are fine).
const decode = (raw) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))))
const failure = (error) => ({ success: false, message: error.response?.data?.message || 'We could not reach the server. Check your connection and try again.' })

// One page of doctors. params: { page, limit, speciality, search, available, sort, exclude }
const fetchDoctors = async (params = {}) => {
    try {
        const { data } = await axios.get(backendUrl + '/api/doctor/list', { params })
        if (!data.success) return { success: false, message: data.message || 'Could not load the doctors' }
        return { success: true, doctors: decode(data.data), page: data.page, pages: data.pages, total: data.total }
    } catch (error) {
        return failure(error)
    }
}

// One doctor with the booked slots of the coming days (the booking page and rescheduling need these fresh).
const fetchDoctor = async (id) => {
    try {
        const { data } = await axios.get(`${backendUrl}/api/doctor/by-id/${id}`)
        if (!data.success) return { success: false, message: data.message || 'Could not load this doctor' }
        return { success: true, doctor: decode(data.data) }
    } catch (error) {
        return failure(error)
    }
}

const loadUserProfileData = async() =>{
    try {

        const {data} = await axios.get(backendUrl+ '/api/user/getProfile', {headers:{token}})
        if (data.success) {
            setUserData(JSON.parse(atob(data.data)));
        } else {
            toast.error(data.message)
        }

    } catch (error) {
        console.log(error)
        toast.error(error.message)
    }
}

// one page of the logged in user's appointments (newest first, sorted by the server).
// Passing `filters` ({search, status}) changes the filter; without it the last filter is kept.
const getUserAppointments = async (page = 1, filters, limit = 5) =>{
    if (filters) appointmentFilters.current = filters
    setAppointmentsLoading(true)
    try {
      const {data} = await axios.get(backendUrl + '/api/user/appointments', {params:{page, limit, ...appointmentFilters.current}, headers:{token}})

      if (data.success) {
        setAppointments(JSON.parse(atob(data.data)));
        setAppointmentPage({ page: data.page, pages: data.pages, total: data.total })
        setAppointmentsError('')
      } else {
        setAppointmentsError(data.message || 'Could not load your appointments')
      }
    } catch (error) {
      console.log(error)
      setAppointmentsError(error.response?.data?.message || error.message)
    } finally {
      setAppointmentsLoading(false)
    }
  }

  // Both return { success, message } so the screen can show the problem next to the button (no toast for errors).
  const cancelAppointment = async (appointmentId) =>{
    try {
      const {data} = await axios.post(backendUrl + '/api/user/cancel-appointment', {appointmentId}, {headers:{token}})

      if (data.success) {
        toast.success(data.message)
        getUserAppointments(appointmentPage.page)
      }
      return data
    } catch (error) {
      console.log(error)
      return { success: false, message: error.response?.data?.message || error.message }
    }
  }

  const rescheduleAppointment = async (appointmentId, slotDate, slotTime) =>{
    try {
      const {data} = await axios.post(backendUrl + '/api/user/reschedule-appointment', {appointmentId, slotDate, slotTime}, {headers:{token}})

      if (data.success) {
        toast.success(data.message)
        getUserAppointments(appointmentPage.page)
      }
      return data
    } catch (error) {
      console.log(error)
      return { success: false, message: error.response?.data?.message || error.message }
    }
  }


const value={ fetchDoctors, fetchDoctor, currencySymbol,
    backendUrl, token ,setToken,
    userData, setUserData, loadUserProfileData,
    getUserAppointments, appointments,
    setAppointments, cancelAppointment, rescheduleAppointment,
    appointmentsLoading, appointmentsError, appointmentPage }

useEffect(()=>{
    if (token) {
        loadUserProfileData()
    } else {
        setUserData(false)
    }
},[token])

return (

<AppContext.Provider value={value}>
    {props.children}
</AppContext.Provider>

    )}

export default AppContextProvider
