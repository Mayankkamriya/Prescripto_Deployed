import React,{useContext, useEffect, useState} from 'react'
import Pagination from '../../../components/Pagination.jsx'
import { Badge, Card, EmptyState, ErrorState, InlineAlert, Skeleton } from '../../../components/ui.jsx'
import { optimizeImage } from '../../../utils/image.js'
import { AdminContext } from '../../context/AdminContext'

const PAGE_SIZE = 8

const DoctorsList = () => {
  const {atoken,isSuper,getAllDoctors,doctors,doctorsLoading,doctorsError,changedAvailability} = useContext(AdminContext)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState('')
  const [toggleError, setToggleError] = useState({}) // doctorId -> message shown on that card
  const [toggling, setToggling] = useState(null)

  useEffect(()=>{
    if (atoken) getAllDoctors()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[atoken])

  const filtered = doctors.filter((d) =>
    (!search || `${d.name} ${d.speciality}`.toLowerCase().includes(search.toLowerCase())) &&
    (!availability || (availability === 'available') === d.available)
  )

  const toggle = async (id) => {
    setToggling(id)
    setToggleError((e) => ({ ...e, [id]: '' }))
    const result = await changedAvailability(id)
    if (!result.success) setToggleError((e) => ({ ...e, [id]: result.message || 'Could not change availability' }))
    setToggling(null)
  }

  const firstLoad = doctorsLoading && doctors.length === 0

  return (
    <div className='p-4 sm:p-5 w-full max-w-6xl'>
      <h1 className='text-lg font-medium'>All Doctors</h1>
      <div className='flex flex-wrap gap-2 mt-3'>
        <input aria-label='Search doctors' value={search} onChange={(e)=>{ setSearch(e.target.value); setPage(1) }} placeholder='Search name or speciality' className='border rounded px-3 py-1.5 text-sm w-full sm:w-64 bg-white' />
        <select aria-label='Filter by availability' value={availability} onChange={(e)=>{ setAvailability(e.target.value); setPage(1) }} className='border rounded px-3 py-1.5 text-sm bg-white'>
          <option value=''>All</option>
          <option value='available'>Available</option>
          <option value='unavailable'>Not available</option>
        </select>
      </div>

      <div className='mt-5' aria-busy={doctorsLoading}>
        {firstLoad ? (
          <div className='grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4' aria-hidden='true'>
            {[0,1,2,3].map((i) => <Skeleton key={i} className='h-64 rounded-xl' />)}
          </div>
        ) : doctorsError && doctors.length === 0 ? (
          <ErrorState message={doctorsError} onRetry={getAllDoctors} />
        ) : filtered.length === 0 ? (
          <EmptyState title={search || availability ? 'No doctors match your search' : 'No doctors yet'} text={search || availability ? 'Try a different name or clear the filter.' : 'Add a doctor and they will show up here.'} />
        ) : (
          <div className='grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4'>
            {filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item)=>(
              <Card key={item._id} className='overflow-hidden border-indigo-200'>
                <img className='w-full aspect-square object-cover bg-indigo-50' src={optimizeImage(item.image, 300)} loading='lazy' decoding='async' alt='' />
                <div className='p-3 sm:p-4'>
                  <p className='text-neutral-800 font-medium truncate'>{item.name}</p>
                  <p className='text-zinc-600 text-sm truncate'>{item.speciality}</p>
                  {isSuper && <p className='text-xs text-gray-500 truncate'>{item.hospitalName || 'No hospital'}</p>}
                  <div className='mt-3 flex items-center justify-between gap-2'>
                    <Badge tone={item.available ? 'green' : 'gray'}>{item.available ? 'Available' : 'Not available'}</Badge>
                    <button
                      type='button' role='switch' aria-checked={item.available} aria-label={`${item.name} available`}
                      disabled={toggling === item._id} onClick={() => toggle(item._id)}
                      className={`relative w-10 h-6 rounded-full transition shrink-0 disabled:opacity-50 ${item.available ? 'bg-primary' : 'bg-gray-300'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${item.available ? 'translate-x-4' : ''}`} />
                    </button>
                  </div>
                  <InlineAlert className='mt-2'>{toggleError[item._id]}</InlineAlert>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Pagination page={page} pages={Math.ceil(filtered.length / PAGE_SIZE)} onPageChange={setPage} />
    </div>
  )
}

export default DoctorsList
