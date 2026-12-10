import { useCallback, useContext, useEffect, useState } from 'react'
import axios from 'axios'
import { AdminContext } from '../../context/AdminContext'
import { AppContext } from '../../context/AppContext'
import { Badge, Button, Card, ErrorState, Skeleton } from '../../../components/ui.jsx'

const RANGES = [7, 30, 90]

// simple bar chart drawn with plain SVG (no chart library, so nothing extra to download)
const BarChart = ({ data, valueKey, format, color = '#5061ff', label }) => {
  const max = Math.max(...data.map((d) => d[valueKey]), 1)
  const W = 600, H = 150, gap = 2
  const barWidth = (W - gap * (data.length - 1)) / data.length
  const total = data.reduce((n, d) => n + d[valueKey], 0)
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className='w-full h-44' role='img' aria-label={`${label}: ${format(total)} in total`}>
        {data.map((d, i) => {
          const h = Math.max((d[valueKey] / max) * H, d[valueKey] > 0 ? 3 : 1)
          return (
            <g key={d.date}>
              <title>{`${d.date}: ${format(d[valueKey])}`}</title>
              <rect x={i * (barWidth + gap)} y={H - h} width={barWidth} height={h} rx='2' fill={d[valueKey] > 0 ? color : '#e5e7eb'} />
            </g>
          )
        })}
        <text x='0' y={H + 14} fontSize='11' fill='#6b7280'>{data[0]?.date.slice(5)}</text>
        <text x={W} y={H + 14} fontSize='11' fill='#6b7280' textAnchor='end'>{data[data.length - 1]?.date.slice(5)}</text>
      </svg>
      <figcaption className='sr-only'>{label}</figcaption>
    </figure>
  )
}

const Stat = ({ label, value, hint, tone }) => (
  <Card className='p-4'>
    <p className='text-sm text-gray-500'>{label}</p>
    <p className={`mt-1 text-2xl font-semibold ${tone || 'text-gray-800'}`}>{value}</p>
    {hint && <p className='mt-1 text-xs text-gray-500'>{hint}</p>}
  </Card>
)

const Analytics = () => {
  const { atoken, backendUrl } = useContext(AdminContext)
  const { currency } = useContext(AppContext)
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const money = (n) => `${currency}${Number(n || 0).toLocaleString('en-IN')}`

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await axios.get(`${backendUrl}/api/admin/analytics`, { params: { days }, headers: { atoken } })
      if (res.data.success) setData(res.data.analytics)
      else setError(res.data.message || 'Could not load analytics')
    } catch (e) {
      setError(e.response?.data?.message || e.message)
    }
    setLoading(false)
  }, [backendUrl, atoken, days])

  useEffect(() => { if (atoken) load() }, [atoken, load])

  const exportCsv = () => {
    const rows = [['Date', 'Bookings', 'Revenue'], ...data.series.map((p) => [p.date, p.bookings, p.revenue])]
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `prescripto-last-${days}-days.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className='w-full max-w-6xl p-4 sm:p-5'>
      <div className='flex flex-wrap items-center justify-between gap-3 mb-4'>
        <h1 className='text-lg font-medium'>Analytics and payments</h1>
        <h2 className='sr-only'>Summary and charts</h2>
        <div className='flex items-center gap-2'>
          <div className='inline-flex rounded-full border bg-white p-0.5' role='group' aria-label='Time range'>
            {RANGES.map((r) => (
              <button key={r} onClick={() => setDays(r)} aria-pressed={days === r} className={`px-3 py-1 text-sm rounded-full transition ${days === r ? 'bg-primary text-white' : 'text-gray-600'}`}>{r} days</button>
            ))}
          </div>
          <Button size='sm' variant='neutral' disabled={!data} onClick={exportCsv}>Export CSV</Button>
        </div>
      </div>

      {loading && !data ? (
        <div className='space-y-4' aria-hidden='true'>
          <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className='h-24' />)}</div>
          <Skeleton className='h-56' />
        </div>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>
            <Stat label='Total revenue (all time)' value={money(data.totalRevenue)} hint={`${data.paidAppointments} paid appointment${data.paidAppointments === 1 ? "" : "s"}`} />
            <Stat label={`Revenue, last ${days} days`} value={money(data.rangeRevenue)} hint={`${data.rangePaid} payment${data.rangePaid === 1 ? "" : "s"}`} />
            <Stat label='Refunded' value={money(data.refunded.amount)} hint={`${data.refunded.count} refund${data.refunded.count === 1 ? "" : "s"}`} tone='text-indigo-700' />
            <Stat
              label='Needs attention'
              value={(data.refunded.byState?.FAILED || 0) + (data.paymentStates?.PENDING || 0)}
              hint={`${data.refunded.byState?.FAILED || 0} failed refunds · ${data.paymentStates?.PENDING || 0} payments pending`}
              tone={(data.refunded.byState?.FAILED || 0) > 0 ? 'text-red-600' : 'text-gray-800'}
            />
          </div>

          <div className='grid lg:grid-cols-2 gap-4'>
            <Card className='p-4'>
              <p className='font-medium text-gray-800'>Revenue per day</p>
              <BarChart data={data.series} valueKey='revenue' format={money} label='Revenue per day' />
            </Card>
            <Card className='p-4'>
              <p className='font-medium text-gray-800'>Bookings per day</p>
              <BarChart data={data.series} valueKey='bookings' format={(n) => `${n} bookings`} color='#16a34a' label='Bookings per day' />
            </Card>
          </div>

          <div className='grid lg:grid-cols-2 gap-4'>
            <Card className='p-4'>
              <p className='font-medium text-gray-800 mb-3'>Appointments by status</p>
              <ul className='space-y-2 text-sm'>
                {[['upcoming', 'Paid, upcoming', 'blue'], ['completed', 'Completed', 'green'], ['unpaid', 'Waiting for payment', 'amber'], ['cancelled', 'Cancelled', 'red']].map(([key, label, tone]) => (
                  <li key={key} className='flex items-center justify-between'><Badge tone={tone}>{label}</Badge><span className='font-medium'>{data.status[key] || 0}</span></li>
                ))}
              </ul>
              <p className='font-medium text-gray-800 mt-5 mb-3'>Payment attempts</p>
              <ul className='space-y-2 text-sm'>
                {[['COMPLETED', 'Successful', 'green'], ['PENDING', 'Pending', 'amber'], ['FAILED', 'Failed', 'red']].map(([key, label, tone]) => (
                  <li key={key} className='flex items-center justify-between'><Badge tone={tone}>{label}</Badge><span className='font-medium'>{data.paymentStates[key] || 0}</span></li>
                ))}
              </ul>
            </Card>

            <Card className='p-4'>
              <p className='font-medium text-gray-800 mb-3'>Top doctors by revenue</p>
              {data.topDoctors.length === 0 ? (
                <p className='text-sm text-gray-500'>No paid appointments yet.</p>
              ) : (
                <ol className='space-y-3 text-sm'>
                  {data.topDoctors.map((d, i) => (
                    <li key={d.id} className='flex items-center gap-3'>
                      <span className='w-6 h-6 rounded-full bg-indigo-50 text-primary text-xs flex items-center justify-center'>{i + 1}</span>
                      <span className='flex-1 truncate text-gray-800'>{d.name}</span>
                      <span className='text-gray-500'>{d.paid} paid</span>
                      <span className='font-medium w-24 text-right'>{money(d.revenue)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}

export default Analytics
