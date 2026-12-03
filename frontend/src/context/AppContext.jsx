import { createContext, useEffect, useRef, useState } from "react";
import axios from "axios"
import {toast} from 'react-toastify'

export const AppContext = createContext()
const AppContextProvider =(props) =>{

    const currencySymbol ='₹'
    const backendUrl = import.meta.env.VITE_BACKEND_URL
    const [doctors,setDoctors] = useState([])
    const [token, setToken] = useState( localStorage.getItem('token')?localStorage.getItem('token'): false)

    const [userData, setUserData] = useState(false)
    const [appointments, setAppointments] = useState([])
    const [appointmentsLoading, setAppointmentsLoading] = useState(true)
    const [appointmentPage, setAppointmentPage] = useState({ page: 1, pages: 1, total: 0 })
    const appointmentFilters = useRef({ search: '', status: '' })

const getDoctorsData = async() =>{
    try {
        const {data} = await axios.get(backendUrl + '/api/doctor/list')
        if (data.success) {
            setDoctors(JSON.parse(atob(data.data)));
        } else {
            toast.error(data.message)
        }

    } catch (error) {
        console.log(error)
        toast.error(error.message)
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
      } else {
        toast.error(data.message)
      }
    } catch (error) {
      console.log(error)
      toast.error(error.message)
    } finally {
      setAppointmentsLoading(false)
    }
  }

  const cancelAppointment = async (appointmentId) =>{

    try {
      const {data} = await axios.post(backendUrl + '/api/user/cancel-appointment', {appointmentId}, {headers:{token}})

      if (data.success) {
        toast.success(data.message)
        getUserAppointments(appointmentPage.page)
        getDoctorsData()

      } else {
        toast.error(data.message)
      }

    } catch (error) {
      console.log(error)
      toast.error(error.message)
    }
  }


const value={ doctors, currencySymbol,
    backendUrl, token ,setToken,
    userData, setUserData, loadUserProfileData,
    getDoctorsData, getUserAppointments, appointments,
    setAppointments, cancelAppointment,
    appointmentsLoading, appointmentPage }

useEffect(()=>{
    getDoctorsData()
},[])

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
