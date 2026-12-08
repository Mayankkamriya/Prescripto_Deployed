import React, { useContext, useEffect } from 'react'
import { AdminContext } from '../context/AdminContext'
import { assets } from '../assets/assets'
import { useNavigate } from 'react-router-dom'
import { DoctorContext } from '../context/DoctorContext'

  const Navbar = () => {
  const {atoken,setAtoken} = useContext(AdminContext)
  const {dToken,setDToken} = useContext(DoctorContext)
  const navigate = useNavigate()

  const logout=()=>{

    if (atoken) {
      localStorage.removeItem('aToken');
      setAtoken('');
    }
  
    if (dToken) {
      localStorage.removeItem('dToken');
      setDToken('');
    }
    
    navigate('/login', { replace: true })
    // window.location.reload();
  }

  const handleLogoClick = () => {
    if (atoken) {
      navigate('/admin-dashbord');
    } else if (dToken) {
      navigate('/doctor-dashboard');
    } else {
      navigate('/login');
    }
  };

  useEffect(() => {
    // a doctor has no admin token, so only leave when nobody is logged in
    if (!atoken && !dToken) {
      navigate('/login', { replace: true });
    }
  }, [atoken, dToken, navigate]);
  

  return (
    <div className='flex justify-between items-center px-4 sm:px-10 py-3 border-b bg-white'>
      <div className='flex items-center gap-2 text-xs'>
        <img 
        // onClick={()=>{navigate('/admin-dashbord')}} 
        onClick={handleLogoClick}
        className='w-36 sm:w-40 cursor-pointer' src={assets.admin_logo} alt="Prescripto admin panel - go to the dashboard" />
        <p className='border px-2.5 py-0 rounded-full bordedr-gray-500 text-gray-600'>{atoken ? 'Admin' : 'Doctor'}</p>
      </div>
      <button onClick={logout} className='bg-primary text-white text-sm px-10 py-2 rounded-full'>Logout</button>
    </div>
  )
}

export default Navbar