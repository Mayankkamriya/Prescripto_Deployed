import { useContext, useEffect, useRef, useState } from 'react'
import { AdminContext } from '../../context/AdminContext'
import Pagination from '../../../components/Pagination.jsx'
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../../../components/ui.jsx'

const PAGE_SIZE = 20
const KIND = { manual: 'Email button', test: 'Test email', booking: 'Booking', payment: 'Payment', cancel: 'Cancellation', reminder: 'Reminder' }
const STATUS_TONE = { sent: 'green', failed: 'red', skipped: 'gray' }
const STATUS_TEXT = { sent: 'Sent', failed: 'Failed', skipped: 'Not sent' }

const when = (at) => {
  const d = new Date(at)
  return { date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), time: d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }
}

// who did it: the admin or a doctor pressed the Email button, or the system sent it by itself
const who = (m) => {
  if (m.by === 'doctor') return { label: m.byName || 'Doctor', sub: 'Doctor (pressed Email)' }
  if (m.by === 'admin') return { label: 'Admin', sub: m.kind === 'test' ? 'Pressed test email' : 'Pressed Email' }
  return { label: 'Automatic', sub: `${KIND[m.kind] || 'System'} email` }
}

const EmailLog = () => {
  const { atoken, apiCall } = useContext(AdminContext)
  const [logs, setLogs] = useState([])
  const [pageInfo, setPageInfo] = useState({ page: 1, pages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState({ search: '', status: '', by: '', kind: '' })
  const timer = useRef(null)
  const [preview, setPreview] = useState(null) // { entry, html, loading, error }

  const openPreview = async (entry) => {
    setPreview({ entry, html: '', loading: true, error: '' })
    const data = await apiCall('get', `/api/admin/email-log/${entry._id}`)
    setPreview({ entry, html: data.html || '', loading: false, error: data.success ? (data.html ? '' : 'This email was sent before previews existed, so there is nothing to show.') : data.message })
  }
  useEffect(() => {
    if (!preview) return
    const onKey = (e) => { if (e.key === 'Escape') setPreview(null) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [preview])

  const load = async (page = 1, f = filters) => {
    setLoading(true)
    const data = await apiCall('get', '/api/admin/email-log', { params: { page, limit: PAGE_SIZE, ...f } })
    if (data.success) { setLogs(data.logs); setPageInfo({ page: data.page, pages: data.pages, total: data.total }); setError('') }
    else setError(data.message || 'Could not load the email log')
    setLoading(false)
  }
  useEffect(() => { if (atoken) load(1) /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [atoken])

  const change = (key, value, delay = 0) => {
    const next = { ...filters, [key]: value }
    setFilters(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => load(1, next), delay)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const hasFilter = !!(filters.search || filters.status || filters.by || filters.kind)
  const sel = 'border rounded px-3 py-1.5 text-sm bg-white'

  const statusCell = (m) => (
    <div className='flex flex-col items-start gap-1'>
      <Badge tone={STATUS_TONE[m.status] || 'gray'}>{STATUS_TEXT[m.status] || m.status}</Badge>
      {m.error && <span className='text-xs text-red-600 break-words'>{m.error}</span>}
      <button type='button' onClick={() => openPreview(m)} className='text-xs text-primary underline'>Preview</button>
    </div>
  )
  const about = (m) => [m.patientName && `Patient: ${m.patientName}`, m.doctorName && `Doctor: ${m.doctorName}`].filter(Boolean).join(' · ')

  let body
  if (loading && logs.length === 0) {
    body = <div className='p-4 space-y-3' aria-hidden='true'>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className='h-12 w-full' />)}</div>
  } else if (error && logs.length === 0) {
    body = <ErrorState message={error} onRetry={() => load(pageInfo.page)} />
  } else if (logs.length === 0) {
    body = <EmptyState title={hasFilter ? 'No emails match your filters' : 'No emails yet'} text={hasFilter ? 'Try different filters.' : 'Every email the site sends will be listed here.'} />
  } else {
    body = (
      <>
        <div className='hidden md:block'>
          <div className='grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,2fr)_minmax(0,2.4fr)_minmax(0,1.2fr)] gap-3 py-3 px-5 border-b text-xs font-medium uppercase tracking-wide text-gray-500'>
            <p>Date & time</p><p>Done by</p><p>To</p><p>Subject</p><p>Result</p>
          </div>
          {logs.map((m) => {
            const t = when(m.at), w = who(m)
            return (
              <div key={m._id} className='grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,2fr)_minmax(0,2.4fr)_minmax(0,1.2fr)] gap-3 items-start py-3 px-5 border-b text-sm text-gray-600 hover:bg-gray-50'>
                <div><p className='text-gray-800'>{t.date}</p><p className='text-xs text-gray-500'>{t.time}</p></div>
                <div className='min-w-0'><p className='text-gray-800 truncate'>{w.label}</p><p className='text-xs text-gray-500'>{w.sub}</p></div>
                <p className='truncate' title={m.to}>{m.to}</p>
                <div className='min-w-0'><p className='text-gray-800 truncate' title={m.subject}>{m.subject}</p>{about(m) && <p className='text-xs text-gray-500 truncate'>{about(m)}</p>}</div>
                {statusCell(m)}
              </div>
            )
          })}
        </div>
        <div className='md:hidden divide-y'>
          {logs.map((m) => {
            const t = when(m.at), w = who(m)
            return (
              <div key={m._id} className='p-4 space-y-1.5 text-sm text-gray-600'>
                <div className='flex items-start justify-between gap-2'>
                  <p className='text-gray-800 font-medium break-words min-w-0'>{m.subject}</p>
                  {statusCell(m)}
                </div>
                <p><span className='text-gray-500'>To:</span> <span className='break-all'>{m.to}</span></p>
                <p><span className='text-gray-500'>By:</span> {w.label} <span className='text-xs text-gray-500'>({w.sub})</span></p>
                {about(m) && <p className='text-xs text-gray-500'>{about(m)}</p>}
                <p className='text-xs text-gray-500'>{t.date}, {t.time}</p>
              </div>
            )
          })}
        </div>
      </>
    )
  }

  return (
    <div className='w-full max-w-6xl p-4 sm:p-5'>
      <h1 className='text-lg font-medium'>Email log</h1>
      <h2 className='sr-only'>Sent emails</h2>
      <p className='text-sm text-gray-500 mt-1'>Every email the site sent or tried to send, who triggered it, and whether it worked. Entries are kept for 90 days.</p>

      <div className='flex flex-wrap gap-2 mt-4 mb-4'>
        <input aria-label='Search the email log' value={filters.search} onChange={(e) => change('search', e.target.value, 350)} placeholder='Search address, subject, person' className='border rounded px-3 py-1.5 text-sm w-full sm:w-64 bg-white' />
        <select aria-label='Filter by result' value={filters.status} onChange={(e) => change('status', e.target.value)} className={sel}>
          <option value=''>Any result</option><option value='sent'>Sent</option><option value='failed'>Failed</option><option value='skipped'>Not sent</option>
        </select>
        <select aria-label='Filter by who sent it' value={filters.by} onChange={(e) => change('by', e.target.value)} className={sel}>
          <option value=''>Anyone</option><option value='admin'>Admin</option><option value='doctor'>Doctors</option><option value='system'>Automatic</option>
        </select>
        <select aria-label='Filter by type' value={filters.kind} onChange={(e) => change('kind', e.target.value)} className={sel}>
          <option value=''>Any type</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className={`bg-white border rounded-xl overflow-hidden transition-opacity ${loading && logs.length > 0 ? 'opacity-60' : ''}`} aria-busy={loading}>{body}</div>
      <p className='mt-2 text-xs text-gray-500'>{pageInfo.total} {pageInfo.total === 1 ? 'email' : 'emails'}</p>
      <Pagination page={pageInfo.page} pages={pageInfo.pages} onPageChange={(p) => load(p)} />

      {preview && (
        <div className='fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3 sm:p-4' onMouseDown={(e) => { if (e.target === e.currentTarget) setPreview(null) }}>
          <div role='dialog' aria-modal='true' aria-label='Email preview' className='w-full max-w-2xl max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-xl overflow-hidden'>
            <div className='px-5 py-4 border-b'>
              <p className='font-medium text-gray-900 break-words'>{preview.entry.subject}</p>
              <p className='text-xs text-gray-500 mt-1 break-all'>To: {preview.entry.to} · {when(preview.entry.at).date}, {when(preview.entry.at).time}</p>
            </div>
            <div className='flex-1 min-h-[300px] bg-gray-100'>
              {preview.loading ? <div className='p-5'><Skeleton className='h-64 w-full' /></div>
                : preview.error ? <p className='p-5 text-sm text-red-600'>{preview.error}</p>
                : <iframe title='Email preview' srcDoc={preview.html} sandbox='' className='w-full h-[60vh] bg-white' />}
            </div>
            <div className='px-5 py-3 border-t flex justify-end'><Button variant='neutral' onClick={() => setPreview(null)}>Close</Button></div>
          </div>
        </div>
      )}
    </div>
  )
}

export default EmailLog
