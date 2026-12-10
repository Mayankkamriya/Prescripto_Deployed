import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'

const points = ['Verified doctors', 'Secure online payment', 'Confirmation by email']

// The hero at the top of the home page.
const Header = () => (
  <section className='flex flex-col md:flex-row bg-gradient-to-br from-primary to-indigo-600 rounded-2xl px-6 md:px-10 lg:px-16 overflow-hidden'>
    <div className='md:w-1/2 flex flex-col items-start justify-center gap-5 py-10 md:py-[6vw]'>
      <h1 className='text-3xl md:text-4xl lg:text-5xl text-white font-semibold leading-tight'>
        Book an appointment <br className='hidden sm:block' /> with trusted doctors
      </h1>
      <div className='flex items-center gap-3 text-white text-sm'>
        <img className='w-24 sm:w-28' src={assets.group_profiles} width='130' height='56' alt='Patients who book with Prescripto' />
        <p className='font-light'>Browse our doctors and schedule your visit without the hassle.</p>
      </div>
      <ul className='flex flex-wrap gap-x-5 gap-y-1 text-sm text-indigo-100'>
        {points.map((point) => (
          <li key={point} className='flex items-center gap-1.5'>
            <svg viewBox='0 0 20 20' className='w-4 h-4 fill-current' aria-hidden='true'><path d='M10 1.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zm4.2 6.7l-4.8 4.8a.8.8 0 01-1.1 0L5.8 10.5a.8.8 0 011.1-1.1l1.9 1.9 4.3-4.3a.8.8 0 011.1 1.2z' /></svg>
            {point}
          </li>
        ))}
      </ul>
      <div className='flex flex-wrap gap-3'>
        <Link to='/doctor' onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className='inline-flex items-center gap-2 bg-white px-7 py-3 rounded-full text-primary text-sm font-medium hover:shadow-lg transition'>
          Find a doctor <img className='w-3' src={assets.arrow_icon} alt='' aria-hidden='true' />
        </Link>
        <a href='#speciality' onClick={(e) => { e.preventDefault(); document.querySelector('#speciality')?.scrollIntoView({ behavior: 'smooth' }) }} className='inline-flex items-center px-7 py-3 rounded-full border border-white/70 text-white text-sm font-medium hover:bg-white/10 transition'>
          Browse by speciality
        </a>
      </div>
    </div>

    <div className='md:w-1/2 relative'>
      {/* React 18 only knows the lowercase "fetchpriority" attribute; React 19 renames it */}
      {/* eslint-disable-next-line react/no-unknown-property */}
      <img className='w-full h-auto object-cover md:absolute bottom-0' src={assets.header_img} width='734' height='596' fetchpriority='high' decoding='async' alt='A team of doctors ready to help you' />
    </div>
  </section>
)

export default Header
