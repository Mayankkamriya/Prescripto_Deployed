import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import SectionHeading from './SectionHeading.jsx'
import { DoctorCard, DoctorCardSkeleton, DoctorGrid } from './DoctorCard.jsx'
import { ErrorState } from './ui.jsx'
import { useDoctorList } from '../hooks/useDoctorList.js'

// The first doctors on the home page: only the few that are shown are loaded, not the whole list.
const TopDoctors = () => {
  const limit = useMemo(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 6 : 10), [])
  const { doctors, loading, error, retry } = useDoctorList(useMemo(() => ({ limit }), [limit]))

  return (
    <section className='my-16 md:mx-10' aria-labelledby='top-doctors'>
      <SectionHeading title='Top doctors to book' text='Trusted doctors you can book in a few taps.' />
      <div className='mt-8'>
        {loading && doctors.length === 0 ? (
          <DoctorGrid>{Array.from({ length: Math.min(limit, 5) }, (_, i) => <DoctorCardSkeleton key={i} />)}</DoctorGrid>
        ) : error && doctors.length === 0 ? (
          <ErrorState message={error} onRetry={retry} />
        ) : (
          <DoctorGrid>{doctors.map((d) => <DoctorCard key={d._id} doctor={d} />)}</DoctorGrid>
        )}
      </div>
      <div className='mt-8 text-center'>
        <Link to='/doctor' onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className='inline-flex items-center justify-center rounded-full border border-primary text-primary px-10 py-3 text-sm font-medium hover:bg-primary hover:text-white transition'>See all doctors</Link>
      </div>
    </section>
  )
}

export default TopDoctors
