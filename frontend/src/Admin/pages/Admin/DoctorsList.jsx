import React,{useContext, useEffect, useState} from 'react'
import Pagination from '../../../components/Pagination.jsx'
import { AdminContext } from '../../context/AdminContext'

const DoctorsList = () => {
  const {atoken,getAllDoctors,doctors,changedAvailability} = useContext(AdminContext)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 8

  useEffect(()=>{
    if (atoken) {
      getAllDoctors()
    }
  },[atoken])

return (
<div className='m-5 max-h-[90vh] overflow-y-scroll'>
  <h1 className='text-lg font-medium'>All Doctors</h1>
  <div className='w-full flex flex-wrap gap-4 pt-5 gap-y-6'>
    {   doctors.length > 0 ? (
      doctors.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item)=>(
        <div className='border border-indigo-200 rounded-xl max-w-56 overflow-hidden cursor-pointer group' key={item._id}>
          <img className='bg-indigo-50 group-hover:bg-primary transition-all duration-500' src={item.image} alt="" />
          <div className='p-4'>
            <p className='text-neutral-800 text-lg font-medium'>{item.name}</p>
            <p className='text-zinc-600 text-sm'>{item.speciality}</p>
          <div className='mt-2 flex items-center gap-1 text-sm'>
            <input onChange={()=> changedAvailability(item._id)} type="checkbox" checked={item.available} />
            <p>Available</p>
          </div>
          </div>
        </div>
      ))
    ):(
      <p>No doctors found</p>
    )}
  </div>
  <Pagination page={page} pages={Math.ceil(doctors.length / PAGE_SIZE)} onPageChange={setPage} />
</div>
)}

export default DoctorsList