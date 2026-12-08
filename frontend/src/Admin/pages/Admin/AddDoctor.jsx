import React, { useContext, useEffect, useMemo, useState } from 'react'
import { assets } from '../../assets/assets'
import { AdminContext } from '../../context/AdminContext'
import axios  from 'axios'
import { Button, Field, InlineAlert } from '../../../components/ui.jsx'

const SPECIALITIES = ['General physician', 'Pediatricians', 'Gynecologist', 'Dermatologist', 'Neurologist', 'Gastroenterologist']
const EXPERIENCE = Array.from({ length: 10 }, (_, i) => `${i + 1} Year`)
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_IMAGE_MB = 4

const empty = { name: '', email: '', password: '', experience: '1 Year', fees: '', about: '', speciality: SPECIALITIES[0], degree: '', address1: '', address2: '' }

// the same rules the server applies, so problems show next to the field before anything is sent
const validate = (v, image) => {
  const e = {}
  if (!image) e.image = 'Please choose a picture of the doctor.'
  else if (!image.type?.startsWith('image/')) e.image = 'The file must be an image (JPG, PNG or WebP).'
  else if (image.size > MAX_IMAGE_MB * 1024 * 1024) e.image = `The picture must be smaller than ${MAX_IMAGE_MB} MB.`
  if (v.name.trim().length < 2) e.name = 'Enter the doctor\'s name (at least 2 characters).'
  if (!emailPattern.test(v.email.trim())) e.email = 'Enter a valid email, for example doctor@example.com.'
  if (v.password.length < 8) e.password = 'Use at least 8 characters.'
  const fees = Number(v.fees)
  if (!v.fees || !(fees > 0)) e.fees = 'Enter the fee, more than 0.'
  else if (fees > 100000) e.fees = 'The fee is too high.'
  if (v.degree.trim().length < 2) e.degree = 'Enter the education, for example MBBS.'
  if (!v.address1.trim()) e.address1 = 'Enter address line 1.'
  if (!v.address2.trim()) e.address2 = 'Enter address line 2.'
  if (v.about.trim().length < 5) e.about = 'Write a short description (at least 5 characters).'
  return e
}

const selectClass = 'mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200'

const AddDoctor = () => {
  const {backendUrl, atoken, isSuper, apiCall} = useContext(AdminContext)
  const [hospitals, setHospitals] = useState([])
  const [hospitalId, setHospitalId] = useState('')
  useEffect(() => { if (atoken && isSuper) apiCall('get', '/api/admin/hospitals').then((d) => { if (d.success) setHospitals(d.hospitals) }) /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [atoken, isSuper])
  const [image, setImage] = useState(null)
  const [v, setV] = useState(empty)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  const preview = useMemo(() => (image && image.type?.startsWith('image/') ? URL.createObjectURL(image) : null), [image])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const set = (key) => (e) => { setV((prev) => ({ ...prev, [key]: e.target.value })); setErrors((er) => ({ ...er, [key]: '' })); setSuccess('') }

  const onSubmitHandler = async (event)=> {
    event.preventDefault()
    setFormError('')
    setSuccess('')

    const found = validate(v, image)
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      const formData = new FormData()
      formData.append('Image', image)
      if (isSuper && hospitalId) formData.append('hospitalId', hospitalId)
      formData.append('name', v.name.trim())
      formData.append('email', v.email.trim())
      formData.append('password', v.password)
      formData.append('experience', v.experience)
      formData.append('fees', Number(v.fees))
      formData.append('about', v.about.trim())
      formData.append('speciality', v.speciality)
      formData.append('degree', v.degree.trim())
      formData.append('address', JSON.stringify({ line1: v.address1.trim(), line2: v.address2.trim() }))

      const {data} = await axios.post(backendUrl +'/api/admin/add-doctor', formData, { headers: { atoken } })

      if (data.success) {
        setSuccess(data.message || 'Doctor added')
        setImage(null)
        setV(empty)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        setFormError(data.message || 'Could not add the doctor. Please try again.')
      }
    } catch (error) {
      console.error('Error:', error)
      setFormError(error.response?.data?.message || 'We could not reach the server. Check your connection and try again.')
    }
    setSaving(false)
  }

  return (
    <form onSubmit={onSubmitHandler} noValidate className='p-4 sm:p-5 w-full max-w-4xl'>
      <h1 className='mb-3 text-lg font-medium'>Add Doctor</h1>

      <div className='bg-white p-5 sm:p-8 border rounded-xl space-y-6'>
        <InlineAlert tone='success'>{success}</InlineAlert>
        <InlineAlert>{formError}</InlineAlert>

        <div>
          <div className='flex items-center gap-4 text-gray-500'>
            <label htmlFor='doc-img' className='cursor-pointer'>
              <img className='w-16 h-16 object-cover bg-gray-100 rounded-full' src={preview || assets.upload_area} alt='Upload doctor picture' />
            </label>
            <input onChange={(e)=> { setImage(e.target.files[0] || null); setErrors((er) => ({ ...er, image: '' })) }} type='file' accept='image/*' id='doc-img' className='sr-only' />
            <label htmlFor='doc-img' className='text-sm cursor-pointer'>{image ? image.name : 'Upload doctor picture'}</label>
          </div>
          {errors.image && <p className='mt-1 text-xs text-red-600'>{errors.image}</p>}
        </div>

        <div className='grid md:grid-cols-2 gap-x-8 gap-y-4 text-gray-600'>
          {isSuper && (
            <div className='md:col-span-2'>
              <label htmlFor='hospital' className='block text-sm font-medium text-zinc-700'>Hospital</label>
              <select id='hospital' value={hospitalId} onChange={(e) => setHospitalId(e.target.value)} className={selectClass}>
                <option value=''>No hospital (visible to the super admin only)</option>
                {hospitals.map((h) => <option key={h._id} value={h._id}>{h.name}</option>)}
              </select>
            </div>
          )}
          <Field label='Doctor name' value={v.name} onChange={set('name')} error={errors.name} autoComplete='off' />
          <div>
            <label htmlFor='speciality' className='block text-sm font-medium text-zinc-700'>Speciality</label>
            <select id='speciality' value={v.speciality} onChange={set('speciality')} className={selectClass}>
              {SPECIALITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <Field label='Doctor email' type='email' value={v.email} onChange={set('email')} error={errors.email} autoComplete='off' />
          <Field label='Education' value={v.degree} onChange={set('degree')} error={errors.degree} placeholder='For example MBBS' />

          <Field label='Doctor password' type='password' value={v.password} onChange={set('password')} error={errors.password} autoComplete='new-password' hint='At least 8 characters. The doctor uses this to log in.' />
          <Field label='Address line 1' value={v.address1} onChange={set('address1')} error={errors.address1} />

          <div>
            <label htmlFor='experience' className='block text-sm font-medium text-zinc-700'>Experience</label>
            <select id='experience' value={v.experience} onChange={set('experience')} className={selectClass}>
              {EXPERIENCE.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          <Field label='Address line 2' value={v.address2} onChange={set('address2')} error={errors.address2} />

          <Field label='Fees' type='number' inputMode='numeric' min='1' value={v.fees} onChange={set('fees')} error={errors.fees} />
        </div>

        <div>
          <label htmlFor='about' className='block text-sm font-medium text-zinc-700'>About doctor</label>
          <textarea id='about' rows={5} value={v.about} onChange={set('about')} aria-invalid={errors.about ? 'true' : undefined} className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${errors.about ? 'border-red-400 focus:ring-red-200' : 'border-zinc-300 focus:ring-indigo-200'}`} placeholder='Write about the doctor' />
          {errors.about && <p className='mt-1 text-xs text-red-600'>{errors.about}</p>}
        </div>

        <Button type='submit' size='lg' loading={saving} className='w-full sm:w-auto'>{saving ? 'Adding...' : 'Add doctor'}</Button>
      </div>
    </form>
  )
}

export default AddDoctor
