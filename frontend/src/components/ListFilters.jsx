import { useEffect, useRef, useState } from 'react'

// Search box + filters. Calls onChange({ search, status, ... }) shortly after the user stops typing.
// Optional extras: doctorOptions [[id, name]], showDates (appointment date from/to), showSort (newest / oldest first).
const ListFilters = ({ statusOptions, doctorOptions, showDates, showSort, placeholder = 'Search...', onChange }) => {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [docId, setDocId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState('newest')
  const firstRender = useRef(true)

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const timer = setTimeout(() => {
      const filters = { search: search.trim(), status }
      if (doctorOptions) filters.docId = docId
      if (showDates) { filters.from = from; filters.to = to }
      if (showSort) filters.sort = sort
      onChange(filters)
    }, 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, docId, from, to, sort])

  const active = search || status || docId || from || to || (showSort && sort !== 'newest')
  const clear = () => { setSearch(''); setStatus(''); setDocId(''); setFrom(''); setTo(''); setSort('newest') }
  const box = 'border rounded px-3 py-1.5 text-sm bg-white'

  return (
    <div className='flex flex-wrap items-end gap-2 mb-3'>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        maxLength={60}
        placeholder={placeholder}
        aria-label='Search'
        className={`${box} w-full sm:w-64`}
      />
      {statusOptions && (
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label='Status' className={box}>
          <option value=''>All statuses</option>
          {statusOptions.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      )}
      {doctorOptions && (
        <select value={docId} onChange={(e) => setDocId(e.target.value)} aria-label='Doctor' className={`${box} max-w-[200px]`}>
          <option value=''>All doctors</option>
          {doctorOptions.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      )}
      {showDates && (
        <>
          <label className='text-xs text-gray-500'>From
            <input type='date' value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${box} ml-1`} />
          </label>
          <label className='text-xs text-gray-500'>To
            <input type='date' value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${box} ml-1`} />
          </label>
        </>
      )}
      {showSort && (
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label='Sort' className={box}>
          <option value='newest'>Newest first</option>
          <option value='oldest'>Oldest first</option>
        </select>
      )}
      {active && (
        <button onClick={clear} className='text-sm text-gray-500 underline pb-2'>Clear</button>
      )}
    </div>
  )
}

export default ListFilters
