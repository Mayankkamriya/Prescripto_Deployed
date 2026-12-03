import React from 'react'
import { assets } from '../assets/assets'

const Header = () => {
  return (

<div className='flex flex-col md:flex-row flex-wrap bg-primary rounded-lg px-6 md:px-10 lg:px-20'>
  
              {/* -------Left Side----------- */}
  <div className='md:w-1/2 flex flex-col items-start justify-center gap-4 py-10 m-auto md:py-[10vw] md:mb-[-30px]'>

    <p className='text-3xl md:text-4xl lg:text-5xl text-white font-semibold leading-tight'>
      Book Appointment <br/> With Trusted Doctors
    </p>
    <div className='flex flex-col md:flex-row items-center gap-3 text-white text-sm font-light'>
      <img className='w-28' src={assets.group_profiles} width='130' height='56' alt="" />
      <p>Simply browse through our extensive list of trusted doctors, 
        <br className='hidden sm:block' /> Schedule your appointment hassle-free</p>
    </div>

<a
  className="flex items-center gap-2 bg-white px-8 py-3 rounded-full text-gray-600 text-sm m-auto md:m-0 hover:scale-105 transition-all duration-300"
  href="#speciality"
  onClick={(e) => {
    e.preventDefault(); // Prevent the default anchor behavior
    const target = document.querySelector("#speciality");
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
    }
  }}
>
  Book appointment
  <img className="w-3" src={assets.arrow_icon} alt="" />
</a>

  </div>

                {/* ------------Right Side-------------- */}
  <div className='md:w-1/2 relative overflow-hidden'>
    <img className='w-full h-auto rounded-lg object-cover md:absolute bottom-0' 
      src={assets.header_img} width='734' height='596' fetchpriority='high' decoding='async' alt='Doctors ready to help you' />
  </div>

</div>



  )
}

export default Header