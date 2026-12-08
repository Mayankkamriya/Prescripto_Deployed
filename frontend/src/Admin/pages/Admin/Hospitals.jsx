import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminContext } from '../../context/AdminContext'
import { Badge, Button, Card, EmptyState, ErrorState, Field, InlineAlert, Skeleton } from '../../../components/ui.jsx'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Super admin only: create hospitals, give each one its own admin login, switch a hospital off or on.
const Hospitals = () => {
  const { atoken, isSuper, apiCall } = useContext(AdminContext)
  const [list, setList] = useState(null)
  const [unassigned, setUnassigned] = useState({ doctors: 0, appointments: 0 })
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', adminEmail: '', adminPassword: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [rowBusy, setRowBusy] = useState(null)
  const [rowError, setRowError] = useState({})
  const [reset, setReset] = useState({ id: null, password: '' })

  const load = async () => {
    const data = await apiCall('get', '/api/admin/hospitals')
    if (data.success) { setList(data.hospitals); setUnassigned(data.unassigned || { doctors: 0, appointments: 0 }); setError('') }
    else setError(data.message || 'Could not load hospitals')
  }
  useEffect(() => { if (atoken && isSuper) load() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [atoken])

  if (!isSuper) return <div className='p-5'><InlineAlert>Only the super admin can manage hospitals.</InlineAlert></div>

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); setSuccess('') }

  const create = async (e) => {
    e.preventDefault()
    const found = {}
    if (form.name.trim().length < 2) found.name = 'Enter the hospital name.'
    if (!emailPattern.test(form.adminEmail.trim())) found.adminEmail = 'Enter a valid email.'
    if (form.adminPassword.length < 8) found.adminPassword = 'Use at least 8 characters.'
    setErrors(found); setFormError(''); setSuccess('')
    if (Object.keys(found).length) return
    setSaving(true)
    const data = await apiCall('post', '/api/admin/hospitals', { data: { name: form.name.trim(), adminEmail: form.adminEmail.trim(), adminPassword: form.adminPassword } })
    setSaving(false)
    if (data.success) { setSuccess(`${form.name.trim()} was created. Its admin can now log in with ${form.adminEmail.trim()}.`); setForm({ name: '', adminEmail: '', adminPassword: '' }); load() }
    else setFormError(data.message || 'Could not create the hospital')
  }

  const update = async (hospitalId, patch) => {
    setRowBusy(hospitalId); setRowError((r) => ({ ...r, [hospitalId]: '' }))
    const data = await apiCall('post', '/api/admin/hospitals/update', { data: { hospitalId, ...patch } })
    setRowBusy(null)
    if (data.success) { setReset({ id: null, password: '' }); load() }
    else setRowError((r) => ({ ...r, [hospitalId]: data.message || 'Could not save' }))
    return data.success
  }

  return (
    <div className='p-4 sm:p-5 w-full max-w-5xl'>
      <h1 className='text-lg font-medium'>Hospitals</h1>
      <p className='text-sm text-gray-500 mt-1'>Each hospital has its own admin login, its own doctors and appointments, and its own email account.</p>

      <form onSubmit={create} noValidate className='mt-4 bg-white border rounded-xl p-5 space-y-4'>
        <h2 className='font-medium text-gray-800'>Add a hospital</h2>
        <InlineAlert tone='success'>{success}</InlineAlert>
        <InlineAlert>{formError}</InlineAlert>
        <div className='grid md:grid-cols-3 gap-4'>
          <Field label='Hospital name' value={form.name} onChange={set('name')} error={errors.name} autoComplete='off' />
          <Field label='Admin email' type='email' value={form.adminEmail} onChange={set('adminEmail')} error={errors.adminEmail} autoComplete='off' />
          <Field label='Admin password' type='password' value={form.adminPassword} onChange={set('adminPassword')} error={errors.adminPassword} autoComplete='new-password' hint='At least 8 characters' />
        </div>
        <Button type='submit' loading={saving}>{saving ? 'Creating...' : 'Create hospital'}</Button>
      </form>

      <div className='mt-6' aria-busy={list === null && !error}>
        {list === null && !error ? (
          <div className='space-y-3' aria-hidden='true'>{[0, 1].map((i) => <Skeleton key={i} className='h-28 w-full rounded-xl' />)}</div>
        ) : error && list === null ? (
          <ErrorState message={error} onRetry={load} />
        ) : list.length === 0 ? (
          <Card><EmptyState title='No hospitals yet' text='Add the first hospital above. Until then, everything you see belongs to no hospital.' /></Card>
        ) : (
          <div className='space-y-3'>
            {list.map((h) => (
              <Card key={h._id} className='p-4 sm:p-5'>
                <div className='flex flex-wrap items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='font-medium text-gray-900 truncate'>{h.name}</p>
                    <p className='text-sm text-gray-500 truncate'>Admin: {h.adminEmail}</p>
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    <Badge tone={h.active ? 'green' : 'gray'}>{h.active ? 'Active' : 'Switched off'}</Badge>
                    <Badge tone={h.emailEnabled ? 'blue' : 'amber'}>{h.emailEnabled ? `Email on (${h.emailFrom})` : 'Email not set up'}</Badge>
                  </div>
                </div>
                <p className='mt-2 text-sm text-gray-600'>{h.doctors} doctors · {h.appointments} appointments</p>
                <div className='mt-3 flex flex-wrap gap-2'>
                  <Link to={`/email-settings/${h._id}`} className='inline-flex items-center rounded-full border border-primary text-primary text-xs px-3 py-1.5 hover:bg-indigo-50'>Email settings</Link>
                  <Button size='sm' variant={h.active ? 'dangerOutline' : 'outline'} loading={rowBusy === h._id} onClick={() => update(h._id, { active: !h.active })}>{h.active ? 'Switch off' : 'Switch on'}</Button>
                  <Button size='sm' variant='neutral' onClick={() => setReset(reset.id === h._id ? { id: null, password: '' } : { id: h._id, password: '' })}>Reset admin password</Button>
                </div>
                {reset.id === h._id && (
                  <div className='mt-3 flex flex-col sm:flex-row gap-2 sm:items-end max-w-md'>
                    <Field label='New password' type='password' value={reset.password} onChange={(e) => setReset({ id: h._id, password: e.target.value })} autoComplete='new-password' hint='At least 8 characters' />
                    <Button size='sm' disabled={reset.password.length < 8} loading={rowBusy === h._id} onClick={() => update(h._id, { adminPassword: reset.password })}>Save</Button>
                  </div>
                )}
                <InlineAlert className='mt-3'>{rowError[h._id]}</InlineAlert>
                {!h.active && <p className='mt-2 text-xs text-gray-500'>While switched off, patients cannot see or book its doctors and its admin cannot log in.</p>}
              </Card>
            ))}
          </div>
        )}
      </div>

      {(unassigned.doctors > 0 || unassigned.appointments > 0) && (
        <p className='mt-5 text-sm text-gray-500'>{unassigned.doctors} doctors and {unassigned.appointments} appointments were created before hospitals existed. They belong to no hospital, so only you (the super admin) can see them.</p>
      )}
    </div>
  )
}

export default Hospitals
