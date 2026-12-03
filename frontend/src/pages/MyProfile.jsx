import React, { useContext, useEffect, useMemo, useState } from 'react'
import { AppContext } from '../context/AppContext'
import { toast } from 'react-toastify'
import axios from 'axios'
import { Badge, Button, Card, Field, InlineAlert, Skeleton } from '../components/ui.jsx'

const MAX_IMAGE_MB = 4
const GENDERS = ['Male', 'Female', 'Other']
const phonePattern = /^[0-9+\-\s()]{7,20}$/
const today = () => new Date().toISOString().slice(0, 10)

// same rules as the server, so problems are shown next to the field before anything is sent
const validate = (u, image) => {
  const e = {}
  if (!u.name || u.name.trim().length < 2) e.name = 'Please enter your name (at least 2 characters).'
  else if (u.name.trim().length > 60) e.name = 'Name must be at most 60 characters.'
  if (!phonePattern.test(String(u.phone || '').trim())) e.phone = 'Please enter a valid phone number, for example 9876543210.'
  if (u.dob && u.dob !== 'Not Selected') {
    const d = new Date(u.dob)
    if (isNaN(d.getTime()) || d > new Date() || d.getFullYear() < 1900) e.dob = 'Please choose a valid date of birth that is not in the future.'
  }
  if (image) {
    if (!image.type?.startsWith('image/')) e.image = 'The file must be an image (JPG, PNG or WebP).'
    else if (image.size > MAX_IMAGE_MB * 1024 * 1024) e.image = `The picture must be smaller than ${MAX_IMAGE_MB} MB.`
  }
  return e
}

const Row = ({ label, children }) => (
  <div className='flex justify-between gap-4 py-3 border-b last:border-b-0 text-sm'>
    <dt className='text-gray-500 shrink-0'>{label}</dt>
    <dd className='text-gray-800 text-right break-words min-w-0'>{children || <span className='text-gray-400'>Not added</span>}</dd>
  </div>
)

const selectClass = 'mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-primary'

const MyProfile = () => {
  const {userData, setUserData, token, backendUrl, loadUserProfileData}= useContext(AppContext)

  const [isEdit,setisEdit] = useState(false)
  const [image, setImage] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saved, setSaved] = useState('')
  const [saving, setSaving] = useState(false)

  const preview = useMemo(() => (image && image.type?.startsWith('image/') ? URL.createObjectURL(image) : null), [image])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  if (!userData) {
    return (
      <div className='max-w-2xl mx-auto my-6 space-y-4' aria-busy='true' aria-hidden='true'>
        <Skeleton className='h-40 w-full rounded-xl' /><Skeleton className='h-56 w-full rounded-xl' />
      </div>
    )
  }

  const address = userData.address || {}
  const phone = /[1-9]/.test(userData.phone || '') ? userData.phone : '' // new accounts start with a placeholder 000-000-0000
  const set = (key) => (e) => { setUserData((prev) => ({ ...prev, [key]: e.target.value })); setErrors((er) => ({ ...er, [key]: '' })); setSaved('') }
  const setAddress = (key) => (e) => setUserData((prev) => ({ ...prev, address: { ...(prev.address || {}), [key]: e.target.value } }))

  const startEdit = () => { setSaved(''); setFormError(''); setisEdit(true) }
  const cancelEdit = async () => {
    setisEdit(false); setImage(null); setErrors({}); setFormError('')
    await loadUserProfileData() // drop unsaved changes
  }

  const updateUserProfileData = async () => {
    setFormError('')
    const found = validate(userData, image)
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const formData = new FormData()
      formData.append('name', userData.name.trim())
      formData.append('phone', String(userData.phone).trim())
      formData.append('address', JSON.stringify({ line1: address.line1 || '', line2: address.line2 || '' }))
      formData.append('gender', userData.gender || 'Not Selected')
      formData.append('dob', userData.dob || 'Not Selected')
      if (image) formData.append('image', image)

      const { data } = await axios.post(backendUrl + '/api/user/update-profile', formData, { headers: { token } })

      if (data.success) {
        await loadUserProfileData()
        setisEdit(false)
        setImage(null)
        setSaved(data.message || 'Profile updated')
        toast.success(data.message || 'Profile updated')
      } else {
        setFormError(data.message || 'Could not save your changes. Please try again.')
      }
    } catch (error) {
      console.log('error', error)
      setFormError(error.response?.data?.message || 'We could not reach the server. Check your connection and try again.')
    }
    setSaving(false)
  }

  const dobText = userData.dob && userData.dob !== 'Not Selected' ? new Date(userData.dob).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

  return (
    <div className='max-w-2xl mx-auto my-6 space-y-4'>
      <Card className='p-5 sm:p-7'>
        <InlineAlert tone='success' className='mb-4'>{saved}</InlineAlert>
        <InlineAlert className='mb-4'>{formError}</InlineAlert>

        <div className='flex flex-col sm:flex-row sm:items-center gap-5'>
          <div className='relative w-28 h-28 shrink-0'>
            <img className='w-28 h-28 rounded-full object-cover bg-indigo-50 ring-4 ring-indigo-50' src={preview || userData.image} alt='Your profile picture' />
            {isEdit && (
              <>
                <label htmlFor='profile-image' className='absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center cursor-pointer shadow focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary' title='Change picture'>
                  <svg viewBox='0 0 24 24' className='w-5 h-5 fill-none stroke-current' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='M4 8h3l2-3h6l2 3h3v11H4z' /><circle cx='12' cy='13' r='3.5' /></svg>
                  <span className='sr-only'>Change profile picture</span>
                </label>
                <input id='profile-image' type='file' accept='image/*' className='sr-only' onChange={(e) => { setImage(e.target.files[0] || null); setErrors((er) => ({ ...er, image: '' })) }} />
              </>
            )}
          </div>

          <div className='min-w-0 flex-1'>
            {isEdit ? (
              <Field label='Full name' value={userData.name || ''} onChange={set('name')} error={errors.name} autoComplete='name' />
            ) : (
              <>
                <h1 className='text-2xl sm:text-3xl font-medium text-neutral-800 break-words'>{userData.name}</h1>
                <p className='mt-1 text-sm text-gray-500 break-all'>{userData.email}</p>
                <div className='mt-2 flex flex-wrap gap-2'>
                  {userData.gender && userData.gender !== 'Not Selected' && <Badge tone='blue'>{userData.gender}</Badge>}
                  {dobText && <Badge>Born {dobText}</Badge>}
                </div>
              </>
            )}
            {errors.image && <p className='mt-2 text-xs text-red-600'>{errors.image}</p>}
            {isEdit && image && <p className='mt-2 text-xs text-gray-500'>New picture selected: {image.name}</p>}
          </div>
        </div>
      </Card>

      <Card className='p-5 sm:p-7'>
        <h2 className='text-sm font-semibold uppercase tracking-wide text-gray-500'>Contact information</h2>
        {isEdit ? (
          <div className='mt-4 grid sm:grid-cols-2 gap-4'>
            <div>
              <p className='block text-sm font-medium text-zinc-700'>Email</p>
              <p className='mt-1 px-3 py-2 text-sm text-gray-500 bg-gray-50 border rounded-lg break-all'>{userData.email}</p>
              <p className='mt-1 text-xs text-gray-500'>Your email cannot be changed.</p>
            </div>
            <Field label='Phone' type='tel' inputMode='tel' value={phone} onChange={set('phone')} error={errors.phone} autoComplete='tel' />
            <Field label='Address line 1' value={address.line1 || ''} onChange={setAddress('line1')} autoComplete='address-line1' />
            <Field label='Address line 2' value={address.line2 || ''} onChange={setAddress('line2')} autoComplete='address-line2' />
          </div>
        ) : (
          <dl className='mt-2'>
            <Row label='Email'>{userData.email}</Row>
            <Row label='Phone'>{phone}</Row>
            <Row label='Address'>{[address.line1, address.line2].filter(Boolean).join(', ')}</Row>
          </dl>
        )}

        <h2 className='mt-8 text-sm font-semibold uppercase tracking-wide text-gray-500'>Basic information</h2>
        {isEdit ? (
          <div className='mt-4 grid sm:grid-cols-2 gap-4'>
            <div>
              <label htmlFor='gender' className='block text-sm font-medium text-zinc-700'>Gender</label>
              <select id='gender' className={selectClass} value={userData.gender || 'Not Selected'} onChange={set('gender')}>
                <option value='Not Selected' disabled>Select gender</option>
                {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <Field label='Date of birth' type='date' max={today()} value={userData.dob && userData.dob !== 'Not Selected' ? userData.dob : ''} onChange={set('dob')} error={errors.dob} autoComplete='bday' />
          </div>
        ) : (
          <dl className='mt-2'>
            <Row label='Gender'>{userData.gender !== 'Not Selected' ? userData.gender : ''}</Row>
            <Row label='Date of birth'>{dobText}</Row>
          </dl>
        )}

        <div className='mt-7 flex flex-col-reverse sm:flex-row gap-2'>
          {isEdit ? (
            <>
              <Button variant='neutral' disabled={saving} onClick={cancelEdit}>Cancel</Button>
              <Button loading={saving} onClick={updateUserProfileData}>{saving ? 'Saving...' : 'Save information'}</Button>
            </>
          ) : (
            <Button variant='outline' onClick={startEdit}>Edit profile</Button>
          )}
        </div>
      </Card>
    </div>
  )
}

export default MyProfile
