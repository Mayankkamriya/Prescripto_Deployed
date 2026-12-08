import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'

// Invitation to create an account (shown to visitors who are not logged in).
const Banner = () => (
  <section className='flex bg-gradient-to-br from-primary to-indigo-600 rounded-2xl px-6 sm:px-10 md:px-14 my-16 md:mx-10 overflow-hidden'>
    <div className='flex-1 py-10 md:py-16 lg:py-20'>
      <h2 className='text-2xl sm:text-3xl lg:text-4xl font-semibold text-white leading-tight'>Book your appointment <br className='hidden sm:block' /> with 100+ trusted doctors</h2>
      <p className='mt-3 text-indigo-100 text-sm sm:text-base max-w-md'>Create a free account to book, pay and manage your visits in one place.</p>
      <Link to='/login' onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className='inline-flex bg-white text-primary text-sm sm:text-base font-medium px-8 py-3 rounded-full mt-6 hover:shadow-lg transition'>Create account</Link>
    </div>
    <div className='hidden md:block md:w-1/2 lg:w-[370px] relative'>
      <img className='w-full h-auto absolute bottom-0 right-0 max-w-md' src={assets.appointment_img} width='666' height='734' loading='lazy' decoding='async' alt='A doctor ready to see you' />
    </div>
  </section>
)

export default Banner
