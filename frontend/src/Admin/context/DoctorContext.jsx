import { BACKEND_URL } from '../../config.js'
import { createContext, useRef, useState } from "react";
import axios from "axios";
import {toast} from 'react-toastify'

export const DoctorContext = createContext()
const DoctorContextProvider =(props) =>{

    const backendUrl = BACKEND_URL
     
    const [dToken, setDToken] = useState(localStorage.getItem('dToken')? localStorage.getItem('dToken') :'')
    const [appointments, setAppointments] = useState([])
    const [appointmentPage, setAppointmentPage] = useState({ page: 1, pages: 1, total: 0 })
    const [appointmentsLoading, setAppointmentsLoading] = useState(true)
    const [appointmentsError, setAppointmentsError] = useState('')
    const appointmentFilters = useRef({ search: '', status: '' })
    const [dashData, setDashData] = useState(false)
    const [ProfileData, setProfileData] = useState(false)
    const [profileError, setProfileError] = useState('')

// passing `filters` ({search, status}) changes the filter; without it the last filter is kept
const getAppointments = async (page = 1, filters, limit = 10) => {
    if (filters) appointmentFilters.current = filters
    setAppointmentsLoading(true)
    try {
        const { data } = await axios.get(`${backendUrl}/api/doctor/appointments`, {params:{page, limit, ...appointmentFilters.current}, headers:{dToken} });

        if (data.success) {
            setAppointments(data.appointments)
            setAppointmentPage({ page: data.page, pages: data.pages, total: data.total })
            setAppointmentsError('')
        } else {
            setAppointmentsError(data.message || 'Could not load appointments')
        }
    } catch (error) {
        console.log(error)
        setAppointmentsError(error.response?.data?.message || error.message)
    } finally {
        setAppointmentsLoading(false)
    }
 }

const CompleteAppointment = async (appointmentId) =>{
    try {
        const { data } = await axios.post(backendUrl+'/api/doctor/complete-appointment', {appointmentId}, {headers:{dToken} });

        if (data.success) {
            toast.success(data.message)
            getAppointments(appointmentPage.page)
        }
        return data
    } catch (error) {
        console.log(error)
        return { success: false, message: error.response?.data?.message || error.message }
    }
}

const CancelAppointment = async (appointmentId) =>{
    try {
        const { data } = await axios.post(backendUrl+'/api/doctor/cancel-appointment', {appointmentId}, {headers:{dToken} });

        if (data.success) {
            toast.success(data.message)
            getAppointments(appointmentPage.page)
        }
        return data
    } catch (error) {
        console.log(error)
        return { success: false, message: error.response?.data?.message || error.message }
    }
}

const getDashData = async () =>{
    try {
      const {data} = await axios.get(backendUrl + '/api/doctor/dashboard', {headers: {dToken}})
    //   console.log('getDashData data :',data)
      if (data.success) {
        setDashData(data.dashData)
        // console.log('data.dashData  : ',data.dashData)
      } else {
        toast.error(data.message)
      }
    
    } catch (error) {
      console.log(error)
      toast.error(error.message)
    }
  }

const getProfileData = async () =>{
  try {
     const {data} = await axios.get(backendUrl + '/api/doctor/profile', {headers: {dToken}})
     if (data.success) {
      setProfileData(data.ProfileData)
      setProfileError('')
    } else {
      setProfileError(data.message || 'Could not load your profile')
    }

    } catch (error) {
    console.log(error)
    setProfileError(error.response?.data?.message || error.message)
  }
}


const updateProfile = async (updateData) => {
  try {
    const url = `${backendUrl}/api/doctor/update-profile`;
    // console.log("Update Profile API URL:", url);

    const { data } = await axios.post(url, updateData, {headers: {dToken}},);

    if (data.success) {
      getProfileData(); // Refresh profile data after update
      return { success: true, message: data.message };
    } else {
      return { success: false, message: data.message };
    }
  } catch (error) {
    console.error("Error Response:", error.response);
    return { success: false, message: error.response?.data?.message || error.message };
  }
};

    const value={ dToken, backendUrl, getAppointments, 
        appointments, appointmentPage, appointmentsLoading, appointmentsError, setDToken, setAppointments, 
        CancelAppointment, CompleteAppointment,
        dashData, setDashData, getDashData,
       setProfileData, ProfileData, profileError, getProfileData,
       updateProfile,
       sendEmail: async (payload) => {
         try {
           const { data } = await axios.post(`${backendUrl}/api/doctor/send-email`, payload, { headers: { dToken } })
           return data
         } catch (error) {
           return { success: false, message: error.response?.data?.message || 'We could not reach the server. Check your connection and try again.' }
         }
       } }

    return (

    <DoctorContext.Provider value={value}>
        {props.children}
    </DoctorContext.Provider>

)}
export default DoctorContextProvider
