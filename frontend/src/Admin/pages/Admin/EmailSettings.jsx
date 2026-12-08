import { useContext, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AdminContext } from '../../context/AdminContext'
import { Badge, Button, Card, ErrorState, Field, InlineAlert, Skeleton } from '../../../components/ui.jsx'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const letters = (s) => s.replace(/\s+/g, '')

// Where a hospital enters the Gmail address and the 16 letter app password it sends email from.
// A hospital admin edits their own; the super admin opens one from the Hospitals page.
const EmailSettings = () => {
  const { atoken, isSuper, apiCall } = useContext(AdminContext)
  const { hospitalId } = useParams()
  const query = isSuper ? { hospitalId } : {}

  const [settings, setSettings] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState({ enabled: true, fromEmail: '', fromName: '', notifyEmail: '', appPassword: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const apply = (s) => {
    setSettings(s)
    setForm({ enabled: s.enabled || !s.passwordSet, fromEmail: s.fromEmail, fromName: s.fromName, notifyEmail: s.notifyEmail, appPassword: '' })
  }
  const load = async () => {
    setLoadError('')
    const data = await apiCall('get', '/api/admin/email-settings', { params: query })
    if (data.success) apply(data.settings)
    else setLoadError(data.message || 'Could not load the email settings')
  }
  useEffect(() => { if (atoken && (!isSuper || hospitalId)) load() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [atoken, hospitalId])

  if (isSuper && !hospitalId) {
    return <div className='p-4 sm:p-5 max-w-xl'><InlineAlert tone='info'>Open a hospital from the <Link to='/hospitals' className='underline'>Hospitals</Link> page and choose Email settings.</InlineAlert></div>
  }

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })); setSuccess(''); setTestResult(null) }

  const save = async (e) => {
    e.preventDefault()
    const found = {}
    if (!emailPattern.test(form.fromEmail.trim())) found.fromEmail = 'Enter the Gmail address emails will be sent from.'
    if (form.notifyEmail.trim() && !emailPattern.test(form.notifyEmail.trim())) found.notifyEmail = 'Enter a valid email or leave it empty.'
    if (form.appPassword && letters(form.appPassword).length !== 16) found.appPassword = 'The app password has 16 letters. Google shows it as 4 groups of 4.'
    if (form.enabled && !settings.passwordSet && !form.appPassword) found.appPassword = 'Enter the 16 letter app password to turn email on.'
    setErrors(found); setFormError(''); setSuccess('')
    if (Object.keys(found).length) return
    setSaving(true)
    const data = await apiCall('post', '/api/admin/email-settings', { data: { ...query, enabled: form.enabled, fromEmail: form.fromEmail.trim(), fromName: form.fromName.trim(), notifyEmail: form.notifyEmail.trim(), appPassword: form.appPassword ? letters(form.appPassword) : undefined } })
    setSaving(false)
    if (data.success) { apply(data.settings); setSuccess(data.message) }
    else setFormError(data.message || 'Could not save the settings')
  }

  const sendTest = async () => {
    setTesting(true); setTestResult(null); setFormError(''); setSuccess('')
    const data = await apiCall('post', '/api/admin/email-settings/test', { data: { ...query } })
    setTesting(false)
    setTestResult(data)
    load()
  }

  const tone = { sent: 'green', failed: 'red', skipped: 'gray' }

  return (
    <div className='p-4 sm:p-5 w-full max-w-3xl'>
      <h1 className='text-lg font-medium'>Email settings{settings ? ` - ${settings.hospitalName}` : ''}</h1>
      <p className='text-sm text-gray-500 mt-1'>Booking, payment, cancellation and reminder emails, and emails you write yourself, are sent from the Gmail account you enter here.</p>

      {!settings && !loadError ? (
        <div className='mt-4 space-y-3' aria-hidden='true'><Skeleton className='h-64 w-full rounded-xl' /></div>
      ) : loadError && !settings ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <>
          <form onSubmit={save} noValidate className='mt-4 bg-white border rounded-xl p-5 space-y-4'>
            <InlineAlert tone='success'>{success}</InlineAlert>
            <InlineAlert>{formError}</InlineAlert>

            <label className='flex items-center gap-3 text-sm text-gray-700'>
              <input type='checkbox' checked={form.enabled} onChange={(e) => { setForm((f) => ({ ...f, enabled: e.target.checked })); setSuccess('') }} className='w-4 h-4' />
              Send emails for this hospital
            </label>

            <div className='grid md:grid-cols-2 gap-4'>
              <Field label='Gmail address (sends the emails)' type='email' value={form.fromEmail} onChange={set('fromEmail')} error={errors.fromEmail} autoComplete='off' />
              <Field label='Gmail app password (16 letters)' type='password' value={form.appPassword} onChange={set('appPassword')} error={errors.appPassword} autoComplete='new-password' placeholder={settings.passwordSet ? 'Saved. Type a new one only to change it' : 'abcd efgh ijkl mnop'} hint={settings.passwordSet ? 'A password is saved and stored encrypted.' : 'Not your normal Gmail password, see the steps below.'} />
              <Field label='Sender name (optional)' value={form.fromName} onChange={set('fromName')} maxLength={60} hint={`Shown to patients. Leave empty to use the hospital name.`} />
              <Field label='Send a copy of new bookings to (optional)' type='email' value={form.notifyEmail} onChange={set('notifyEmail')} error={errors.notifyEmail} autoComplete='off' hint='For example the hospital reception.' />
            </div>

            <div className='flex flex-wrap gap-2'>
              <Button type='submit' loading={saving}>{saving ? 'Checking and saving...' : 'Save settings'}</Button>
              <Button variant='neutral' loading={testing} disabled={!settings.passwordSet || !settings.enabled} title={!settings.enabled ? 'Save with email turned on first' : undefined} onClick={sendTest}>Send a test email</Button>
            </div>
            {testResult && <InlineAlert tone={testResult.success ? 'success' : 'error'}>{testResult.message}</InlineAlert>}
            <p className='text-xs text-gray-500'>Today: {settings.sentToday} of {settings.dailyLimit} emails sent. Gmail allows about 500 a day for one account.</p>
          </form>

          <Card className='mt-4 p-5 text-sm text-gray-600'>
            <h2 className='font-medium text-gray-800'>How to get the 16 letter app password</h2>
            <ol className='list-decimal ml-5 mt-2 space-y-1'>
              <li>Open your Google account and turn on <b>2-Step Verification</b> (Security page).</li>
              <li>Go to <a className='text-primary underline' href='https://myaccount.google.com/apppasswords' target='_blank' rel='noreferrer'>myaccount.google.com/apppasswords</a>.</li>
              <li>Type any name, for example the hospital name, and press Create.</li>
              <li>Copy the 16 letters Google shows (spaces do not matter) and paste them above.</li>
            </ol>
          </Card>

          <div className='mt-4 bg-white border rounded-xl overflow-hidden'>
            <h2 className='font-medium text-gray-800 px-5 py-3 border-b'>Recent emails</h2>
            {settings.recent.length === 0 ? (
              <p className='p-5 text-sm text-gray-500'>Nothing sent yet.</p>
            ) : (
              <ul className='divide-y text-sm'>
                {settings.recent.map((m) => (
                  <li key={m._id} className='px-5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1'>
                    <Badge tone={tone[m.status] || 'gray'}>{m.status}</Badge>
                    <span className='text-gray-800 truncate max-w-[16rem]'>{m.subject}</span>
                    <span className='text-gray-500 truncate'>{m.to}</span>
                    <span className='text-gray-400 text-xs ml-auto'>{new Date(m.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    {m.error && <span className='w-full text-xs text-red-600'>{m.error}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default EmailSettings
