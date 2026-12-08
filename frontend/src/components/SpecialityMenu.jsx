import { Link } from 'react-router-dom'
import { specialityData } from '../assets/assets'
import SectionHeading from './SectionHeading.jsx'

const SpecialityMenu = () => (
  <section id='speciality' className='py-14' aria-labelledby='speciality-title'>
    <SectionHeading title='Find a doctor by speciality' text='Pick the kind of care you need and see the doctors who offer it.' />
    <div className='mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4'>
      {specialityData.map((item) => (
        <Link
          key={item.speciality}
          to={`/doctors/${item.speciality}`}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className='flex flex-col items-center gap-2 bg-white border border-indigo-100 rounded-2xl p-4 text-sm text-gray-800 text-center transition hover:border-primary hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'
        >
          <img className='w-16 sm:w-20' src={item.image} width='96' height='96' loading='lazy' decoding='async' alt={`${item.speciality} icon`} />
          <span>{item.speciality}</span>
        </Link>
      ))}
    </div>
  </section>
)

export default SpecialityMenu
