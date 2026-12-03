import React from 'react'

// builds [1, '...', 4, 5, 6, '...', 12]
const getPages = (page, pages) => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const list = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(pages - 1, page + 1)
  if (start > 2) list.push('...')
  for (let i = start; i <= end; i++) list.push(i)
  if (end < pages - 1) list.push('...')
  list.push(pages)
  return list
}

const Pagination = ({ page, pages, onPageChange }) => {
  if (!pages || pages <= 1) return null

  const btn = 'min-w-9 px-3 py-1.5 border rounded text-sm transition-all'

  return (
    <div className='flex flex-wrap items-center justify-center gap-1.5 py-4'>
      <button
        className={`${btn} ${page === 1 ? 'text-gray-300 cursor-not-allowed' : 'hover:bg-primary hover:text-white'}`}
        disabled={page === 1}
        onClick={() => onPageChange(page - 1)}
      >
        Prev
      </button>

      {getPages(page, pages).map((p, i) =>
        p === '...' ? (
          <span key={`dots-${i}`} className='px-1 text-gray-400'>...</span>
        ) : (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            className={`${btn} ${p === page ? 'bg-primary text-white border-primary' : 'hover:bg-indigo-50'}`}
          >
            {p}
          </button>
        )
      )}

      <button
        className={`${btn} ${page === pages ? 'text-gray-300 cursor-not-allowed' : 'hover:bg-primary hover:text-white'}`}
        disabled={page === pages}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </div>
  )
}

export default Pagination
