import {  createContext, useState } from "react";
import axios from "axios";
import {toast} from 'react-toastify'

export const AdminContext = createContext()
export const AdminContextProvider =({children}) =>{

const [atoken,setAtoken] = useState(localStorage.getItem('aToken')? localStorage.getItem('aToken') :'')
const [doctors, setDoctors] = useState([])
const [appointments, setAppointments] = useState([])
const [appointmentPage, setAppointmentPage] = useState({ page: 1, pages: 1, total: 0 })
const [dashData, setdashData] = useState(false)

const backendUrl = import.meta.env.VITE_BACKEND_URL

 const getAllDoctors = async()=>{
    try {
        const {data} =await axios.post(backendUrl +'/api/admin/all-doctors',{},{
            // headers: { Authorization: `Bearer ${atoken}`} 
            headers:{atoken} 
        })
        
        if (data.success) {
            setDoctors(data.doctors)
        } else {
            toast.error(data.message)
        }    
    } catch (error) {
        toast.error(error.message)
    }
  }

const changedAvailability = async (docId)=>{
    try {
        const { data } = await axios.post(backendUrl + '/api/admin/change-availability' ,{docId},{headers:{atoken}} )
        if (data.success) {
            toast.success(data.message)
            getAllDoctors()
        } else{
            toast.error(data.message)
        }

    } catch (error) {
        toast.error(error.message)
    }
}

const getAllAppointments = async (page = 1, limit = 10) =>{
    try {
        const {data} = await axios.get(backendUrl +'/api/admin/appointments', {params:{page, limit}, headers:{atoken}})

        if (data.success) {
            setAppointments(data.appointments)
            setAppointmentPage({ page: data.page, pages: data.pages, total: data.total })
        } else {
            toast.error(data.message)
        }

    } catch (error) {
        toast.error(error.message)
    }
}

const cancelAppointment = async (appointmentId)=>{
    try {
        const {data} = await axios.post(backendUrl + '/api/admin/cancel-appointment', {appointmentId},{headers:{atoken}} )
        if (data.success) {
            toast.success(data.message)
            getAllAppointments(appointmentPage.page)
        } else {
            toast.error(data.message)
        }
    } catch (error) {
        toast.error(error.message)   
    }
}

const CompleteAppointment = async (appointmentId) =>{
    try {
        const {data}  = await axios.post(backendUrl+'/api/admin/complete-appointment', {appointmentId}, {headers:{atoken} }); 

        if (data.success) {
            toast.success(data.message)
            getAllAppointments(appointmentPage.page)
        } else {
            toast.error(data.message)
        }
    } catch (error) {
        console.log(error)
        toast.error(error.message)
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
        doctors, changedAvailability, appointments, appointmentPage, 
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