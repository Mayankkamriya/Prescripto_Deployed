import React, { useEffect,useContext, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppContext } from '../context/AppContext'
import Loader from '../components/Loader.jsx'
import Pagination from '../components/Pagination.jsx'
import { optimizeImage } from '../utils/image.js'

const Doctor = () => {
  const {speciality} = useParams()
  const [filterDoc, setFilterDoc ]= useState([])
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const [sort, setSort] = useState('')
  const PAGE_SIZE = 12
  const navigate = useNavigate()
  const {doctors} = useContext(AppContext)

  const applyFilter =()=>{
    setPage(1)
    setFilterDoc(speciality ? doctors.filter(doc => doc.speciality === speciality) : doctors)
  }

  // search / availability / sort are applied on top of the speciality filter
  const visibleDocs = filterDoc
    .filter((d) => (!search || `${d.name} ${d.speciality}`.toLowerCase().includes(search.toLowerCase())) && (!onlyAvailable || d.available))
    .sort((a, b) => (sort === 'low' ? a.fees - b.fees : sort === 'high' ? b.fees - a.fees : 0))

  useEffect(()=>{
    applyFilter()
  },[doctors,speciality]
)
      
  return (
  <div>
    <p className='text-gray-600'>Browse through the doctors speciality</p>
    <div className='flex flex-col sm:flex-row items-start gap-5 mt-5'>
      <div className='flex flex-col gap-4 text-sm text-gray-600 '>
        <p onClick={()=>{ if( speciality != 'General physician') {navigate('/doctors/General physician')  }}} className={` w-[94vw] sm:w-auto pl-3 py-1.5 pr-16 border border-gray-300 rounded transition-all cursor-pointer ${speciality === "General physician" ? "bg-indigo-100 text-black" : ""  }  `} >General physician</p>
        <p onClick={()=>{ if( speciality != 'Pediatricians'){ navigate('/doctors/Pediatricians')  }}} className={` w-[94vw] sm:w-auto pl-3 py-1.5 pr-16 border border-gray-300 rounded transition-all cursor-pointer ${speciality === "Pediatricians" ? "bg-indigo-100 text-black" : ""  }  `} >Pediatricians</p>
        <p onClick={()=>{ if( speciality != 'Gynecologist') {navigate('/doctors/Gynecologist')  }}} className={` w-[94vw] sm:w-auto pl-3 py-1.5 pr-16 border border-gray-300 rounded transition-all cursor-pointer ${speciality === "Gynecologist" ? "bg-indigo-100 text-black" : ""  }  `} >Gynecologist</p>
        <p onClick={()=>{ if( speciality != 'Dermatologist') {navigate('/doctors/Dermatologist')  }}} className={` w-[94vw] sm:w-auto pl-3 py-1.5 pr-16 border border-gray-300 rounded transition-all cursor-pointer ${speciality === "Dermatologist" ? "bg-indigo-100 text-black" : ""  }  `} >Dermatologist</p>
        <p onClick={()=>{ if( speciality != 'Neurologist') {navigate('/doctors/Neurologist')  }}} className={` w-[94vw] sm:w-auto pl-3 py-1.5 pr-16 border border-gray-300 rounded transition-all cursor-pointer ${speciality === "Neurologist" ? "bg-indigo-100 text-black" : ""  }  `} >Neurologist</p>
        <p onClick={()=>{ if( speciality != 'Gastroenterologist') {navigate('/doctors/Gastroenterologist')  }}} className={` w-[94vw] sm:w-auto pl-3 py-1.5 pr-16 border border-gray-300 rounded transition-all cursor-pointer ${speciality === "Gastroenterologist" ? "bg-indigo-100 text-black" : ""  }  `} >Gastroenterologist</p>
      </div>
    
{
  doctors.length === 0 ? ( // Show loader while loading
    <div className="flex justify-center items-center h-96 w-full ">
      <Loader />
    </div>
  ) : (
    <div className="w-full">
    <div className='flex flex-wrap items-center gap-2 mb-4'>
      <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} maxLength={60} placeholder='Search doctor or speciality' className='border rounded px-3 py-1.5 text-sm w-full sm:w-64' />
      <label className='flex items-center gap-1 text-sm text-gray-600'>
        <input type='checkbox' checked={onlyAvailable} onChange={(e) => { setOnlyAvailable(e.target.checked); setPage(1) }} /> Available only
      </label>
      <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1) }} className='border rounded px-3 py-1.5 text-sm'>
        <option value=''>Sort by</option>
        <option value='low'>Fees: low to high</option>
        <option value='high'>Fees: high to low</option>
      </select>
    </div>
    <div className="w-full grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 gap-y-6">
      {visibleDocs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => (
        <div
          onClick={() => navigate(`/my-appointment/${item._id}`)}
          className="border border-blue-200 rounded-xl overflow-hidden cursor-pointer hover:translate-y-[-10px] transition-all duration-500"
          key={item._id}
        >
          <img className="bg-blue-50" src={optimizeImage(item.image, 400)} width="400" height="400" loading="lazy" decoding="async" alt={item.name} />
          <div className="p-4">
            <div
              className={`flex items-center gap-2 text-sm text-center ${
                item.available ? "text-green-700" : "text-gray-500"
              }`}
            >
              <p
                className={`w-2 h-2 ${
                  item.available ? "bg-green-500" : "bg-gray-500"
                } rounded-full`}
              ></p>
              <p>{item.available ? "Available" : "Not Available"}</p>
            </div>
            <p className="text-gray-900 max-sm:text-[16px] text-lg font-medium">{item.name}</p>
            <p className="text-gray-600 text-sm">{item.speciality}</p>
          </div>
        </div>
      ))}
    </div>
    {visibleDocs.length === 0 && <p className="text-gray-500 py-10 text-center">No doctors found.</p>}
    <Pagination page={page} pages={Math.ceil(visibleDocs.length / PAGE_SIZE)} onPageChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
    </div>
  )
}


    </div>

  </div>
  )
}

export default Doctor
