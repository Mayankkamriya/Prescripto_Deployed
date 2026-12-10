import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Pagination from '../components/Pagination.jsx'
import { DoctorCard, DoctorCardSkeleton, DoctorGrid } from '../components/DoctorCard.jsx'
import { EmptyState, ErrorState } from '../components/ui.jsx'
import { useDoctorList } from '../hooks/useDoctorList.js'
import { specialityData } from '../assets/assets'

const PAGE_SIZE = 12

// All doctors. Filtering, searching, sorting and paging happen on the server, so only one page is loaded at a time.
// The state lives in the address (?q=&page=&available=&sort=), so a filtered list can be shared or bookmarked.
const Doctor = () => {
  const { speciality } = useParams()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const available = params.get('available') === 'true'
  const sort = params.get('sort') || ''

  const [typed, setTyped] = useState(q)
  const timer = useRef(null)
  useEffect(() => { setTyped(q) }, [q])
  useEffect(() => () => clearTimeout(timer.current), [])

  const update = (changes) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries({ page: 1, ...changes })) {
      if (value === '' || value === false || value == null || (key === 'page' && value === 1)) next.delete(key)
      else next.set(key, String(value))
    }
    setParams(next, { replace: true })
  }
  const onSearch = (value) => {
    setTyped(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => update({ q: value.trim() }), 350)
  }

  const query = useMemo(() => ({ page, limit: PAGE_SIZE, speciality: speciality || undefined, search: q || undefined, available: available ? 'true' : undefined, sort: sort || undefined }), [page, speciality, q, available, sort])
  const { doctors, pages, total, loading, error, retry } = useDoctorList(query)
  const filtered = !!(q || available || sort)

  const chip = (active) => `shrink-0 whitespace-nowrap px-4 py-2 rounded-full border text-sm transition ${active ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 border-gray-300 hover:border-primary hover:text-primary'}`

  return (
    <div>
      <h1 className='text-2xl sm:text-3xl font-semibold text-gray-900'>{speciality ? `${speciality} doctors` : 'All doctors'}</h1>
      <p className='mt-1 text-gray-600'>Choose a speciality, pick a doctor and book a time that suits you.</p>

      <nav aria-label='Specialities' className='mt-5 -mx-1 px-1 flex gap-2 overflow-x-auto pb-2'>
        <Link to='/doctor' className={chip(!speciality)}>All</Link>
        {specialityData.map((item) => (
          <Link key={item.speciality} to={`/doctors/${item.speciality}`} className={chip(speciality === item.speciality)} aria-current={speciality === item.speciality ? 'page' : undefined}>{item.speciality}</Link>
        ))}
      </nav>

      <div className='mt-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3'>
        <input
          type='search' value={typed} onChange={(e) => onSearch(e.target.value)} maxLength={60}
          placeholder='Search by doctor name' aria-label='Search doctors'
          className='border border-gray-300 rounded-lg px-3 py-2 text-sm w-full sm:w-72 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-primary'
        />
        <label className='flex items-center gap-2 text-sm text-gray-700'>
          <input type='checkbox' checked={available} onChange={(e) => update({ available: e.target.checked })} className='w-4 h-4' /> Available only
        </label>
        <select value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label='Sort doctors' className='border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white'>
          <option value=''>Sort by</option>
          <option value='low'>Fees: low to high</option>
          <option value='high'>Fees: high to low</option>
        </select>
        {filtered && <button type='button' onClick={() => { setTyped(''); setParams(new URLSearchParams(), { replace: true }) }} className='text-sm text-primary underline text-left'>Clear filters</button>}
      </div>

      <div className='mt-6' aria-busy={loading}>
        {loading && doctors.length === 0 ? (
          <DoctorGrid>{Array.from({ length: 8 }, (_, i) => <DoctorCardSkeleton key={i} />)}</DoctorGrid>
        ) : error && doctors.length === 0 ? (
          <ErrorState message={error} onRetry={retry} />
        ) : doctors.length === 0 ? (
          <EmptyState title='No doctors found' text={filtered ? 'Try a different name or clear the filters.' : 'There are no doctors in this speciality yet.'} />
        ) : (
          <>
            <h2 className='mb-3 text-sm font-normal text-gray-500'>{total} {total === 1 ? 'doctor' : 'doctors'}</h2>
            <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
              <DoctorGrid>{doctors.map((d) => <DoctorCard key={d._id} doctor={d} />)}</DoctorGrid>
            </div>
            <Pagination page={page} pages={pages} onPageChange={(p) => { update({ page: p }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
          </>
        )}
      </div>
    </div>
  )
}

export default Doctor
