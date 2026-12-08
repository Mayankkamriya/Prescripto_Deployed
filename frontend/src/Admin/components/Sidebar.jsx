import React, { useContext } from 'react'
import { AdminContext } from '../context/AdminContext'
import { NavLink } from 'react-router-dom'
import { assets } from '../assets/assets'
import { DoctorContext } from '../context/DoctorContext'

const Sidebar = () => {
const {atoken, isSuper} = useContext(AdminContext)
const {dToken} = useContext(DoctorContext)

  return (
    <div className='min-h-screen bg-white border-r'>
      {
        atoken && <ul className='text-[#515151] mt-5'>
         
          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`} to={'/admin-dashbord'}>
              <img src={assets.home_icon} alt="" />
              <p className='hidden md:block'>Dashboard</p>
          </NavLink>

          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/all-appointments'}>
              <img src={assets.appointment_icon} alt="" />
              <p className='hidden md:block' >Appointments</p>
          </NavLink>

          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/analytics'}>
              <img src={assets.list_icon} alt="" />
              <p className='hidden md:block'>Analytics</p>
          </NavLink>

          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/add-doctor'}>
              <img src={assets.add_icon} alt="" />
              <p className='hidden md:block'>Add Doctor</p>
          </NavLink>

          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/doctor-list'}>
              <img src={assets.people_icon} alt="" />
              <p className='hidden md:block'>Doctors List</p>
          </NavLink>
          {isSuper && <>
          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/hospitals'}>
              <img src={assets.people_icon} alt="" />
              <p className='hidden md:block'>Hospitals</p>
          </NavLink>
</>}

          {!isSuper && <>
          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/email-settings'}>
              <img src={assets.list_icon} alt="" />
              <p className='hidden md:block'>Email settings</p>
          </NavLink>
</>}


        </ul>

      }
      {
        dToken && <ul className='text-[#515151] mt-5'>
         
          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`} to={'/doctor-dashboard'}>
              <img src={assets.home_icon} alt="" />
              <p className='hidden md:block'>Dashboard</p>
          </NavLink>

          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/doctor-appointments'}>
              <img src={assets.appointment_icon} alt="" />
              <p className='hidden md:block'>Appointments</p>
          </NavLink>

          <NavLink className={({isActive})=> `flex items-center gap-3 py-3.5 px-3 md:px-9 md:min-w-72 cursor-pointer ${isActive ? 'bg-[#F2F3FF] border-r-4 border-primary' : ''}`}  to={'/doctor-profile'}>
              <img src={assets.add_icon} alt="" />
              <p className='hidden md:block'>Profile</p>
          </NavLink>

        </ul>

      }


    </div>
  )
}

export default Sidebar