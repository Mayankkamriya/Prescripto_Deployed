import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import SectionHeading from './SectionHeading.jsx'
import { DoctorCard, DoctorCardSkeleton, DoctorGrid } from './DoctorCard.jsx'
import { useDoctorList } from '../hooks/useDoctorList.js'

// Other doctors of the same speciality (a few, loaded from the server).
const RelatedDoctors = ({ speciality, docId }) => {
  const { doctors, loading, error } = useDoctorList(useMemo(() => ({ limit: 5, speciality, exclude: docId }), [speciality, docId]))
  if (!loading && (error || doctors.length === 0)) return null

  return (
    <section className='my-16 md:mx-10'>
      <SectionHeading title='Related doctors' text={`More ${speciality} doctors you can book.`} />
      <div className='mt-8'>
        {loading ? <DoctorGrid>{Array.from({ length: 5 }, (_, i) => <DoctorCardSkeleton key={i} />)}</DoctorGrid> : <DoctorGrid>{doctors.map((d) => <DoctorCard key={d._id} doctor={d} />)}</DoctorGrid>}
      </div>
      <div className='mt-8 text-center'>
        <Link to='/doctor' onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className='inline-flex items-center justify-center rounded-full border border-primary text-primary px-10 py-3 text-sm font-medium hover:bg-primary hover:text-white transition'>See all doctors</Link>
      </div>
    </section>
  )
}

export default RelatedDoctors
