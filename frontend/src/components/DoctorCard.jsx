import { Link } from 'react-router-dom'
import { Skeleton } from './ui.jsx'
import { optimizeImage } from '../utils/image.js'

// One doctor in a list: photo, availability, name, speciality, experience and fee. The whole card is a link.
export const DoctorCard = ({ doctor }) => (
  <Link
    to={`/my-appointment/${doctor._id}`}
    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    className='group flex flex-col bg-white border border-indigo-100 rounded-2xl overflow-hidden shadow-sm transition hover:shadow-lg hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'
  >
    <div className='bg-indigo-50 overflow-hidden'>
      <img
        className='w-full aspect-square object-cover transition-transform duration-500 group-hover:scale-105'
        src={optimizeImage(doctor.image, 400)} width='400' height='400' loading='lazy' decoding='async'
        alt={`${doctor.name}, ${doctor.speciality}`}
      />
    </div>
    <div className='p-3 sm:p-4 flex flex-col gap-1 flex-1'>
      <p className={`flex items-center gap-1.5 text-xs sm:text-sm ${doctor.available ? 'text-green-700' : 'text-gray-500'}`}>
        <span className={`w-2 h-2 rounded-full ${doctor.available ? 'bg-green-500' : 'bg-gray-400'}`} aria-hidden='true' />
        {doctor.available ? 'Available' : 'Not available'}
      </p>
      <h3 className='text-gray-900 text-base sm:text-lg font-medium leading-snug'>{doctor.name}</h3>
      <p className='text-gray-600 text-sm'>{doctor.speciality}</p>
      <p className='mt-auto pt-2 text-xs sm:text-sm text-gray-500 flex items-center justify-between gap-2'>
        <span>{doctor.experience}</span>
        {doctor.fees != null && <span className='text-gray-800 font-medium'>&#8377;{doctor.fees}</span>}
      </p>
    </div>
  </Link>
)

export const DoctorCardSkeleton = () => (
  <div className='border border-indigo-100 rounded-2xl overflow-hidden bg-white' aria-hidden='true'>
    <Skeleton className='w-full aspect-square rounded-none' />
    <div className='p-4 space-y-2'><Skeleton className='h-3 w-1/3' /><Skeleton className='h-5 w-3/4' /><Skeleton className='h-4 w-1/2' /></div>
  </div>
)

export const DoctorGrid = ({ children, className = '' }) => (
  <div className={`w-full grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-5 ${className}`}>{children}</div>
)
