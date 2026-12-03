import { useEffect, useRef, useState } from 'react'

// Search box + status dropdown. Calls onChange({ search, status }) shortly after the user stops typing.
const ListFilters = ({ statusOptions, placeholder = 'Search...', onChange }) => {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const firstRender = useRef(true)

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const timer = setTimeout(() => onChange({ search: search.trim(), status }), 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status])

  return (
    <div className='flex flex-wrap gap-2 mb-3'>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        maxLength={60}
        placeholder={placeholder}
        className='border rounded px-3 py-1.5 text-sm w-full sm:w-64 bg-white'
      />
      {statusOptions && (
        <select value={status} onChange={(e) => setStatus(e.target.value)} className='border rounded px-3 py-1.5 text-sm bg-white'>
          <option value=''>All</option>
          {statusOptions.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      )}
      {(search || status) && (
        <button onClick={() => { setSearch(''); setStatus('') }} className='text-sm text-gray-500 underline'>Clear</button>
      )}
    </div>
  )
}

export default ListFilters
