import React, { useContext, useState, useEffect }  from 'react'
import {AppContext} from '../../context/AppContext'
import { DoctorContext } from '../../context/DoctorContext'
import { Badge, Button, Card, ErrorState, Field, InlineAlert, Skeleton } from '../../../components/ui.jsx'

const DoctorProfile = () => {
  const {dToken, ProfileData, profileError, setProfileData, getProfileData, updateProfile} = useContext(DoctorContext)
  const {currency} = useContext(AppContext)

  const [isEdit, setisEdit] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')

  useEffect(()=>{
    if (dToken) getProfileData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[dToken])

  if (!ProfileData) {
    return profileError ? (
      <ErrorState message={profileError} onRetry={getProfileData} />
    ) : (
      <div className='p-4 sm:p-5 flex flex-col sm:flex-row gap-5' aria-busy='true' aria-hidden='true'>
        <Skeleton className='w-full sm:w-64 h-64 rounded-lg' />
        <div className='flex-1 space-y-3'><Skeleton className='h-8 w-1/2' /><Skeleton className='h-4 w-1/3' /><Skeleton className='h-24 w-full' /></div>
      </div>
    )
  }

  // older doctors may have the address stored as a JSON string
  let addr = ProfileData.address || {}
  if (typeof addr === 'string') {
    try { addr = JSON.parse(addr) } catch { addr = { line1: addr } }
  }

  const handleUpdateProfile = async () =>{
    setError('')
    setSaved('')
    const fees = Number(ProfileData.fees)
    if (ProfileData.fees === '' || isNaN(fees) || fees < 0) return setError('Enter a fee of 0 or more.')
    if (fees > 100000) return setError('The fee is too high.')

    setSaving(true)
    const result = await updateProfile({ address: addr, fees, available: ProfileData.available })
    setSaving(false)
    if (result.success) {
      setSaved(result.message || 'Profile updated')
      setisEdit(false)
    } else {
      setError(result.message || 'Could not save your changes. Please try again.')
    }
  }

  const cancelEdit = () => { setisEdit(false); setError(''); getProfileData() } // drop unsaved changes

  return (
    <div className='p-4 sm:p-5 max-w-4xl'>
      <div className='flex flex-col sm:flex-row gap-5'>
        <img className='bg-primary/80 w-full sm:w-64 sm:h-64 object-cover object-top rounded-lg' src={ProfileData.image} alt='' />

        <Card className='flex-1 p-5 sm:p-7 space-y-4'>
          <InlineAlert tone='success'>{saved}</InlineAlert>
          <InlineAlert>{error}</InlineAlert>

          <div>
            <h1 className='text-2xl sm:text-3xl font-medium text-gray-800'>{ProfileData.name}</h1>
            <h2 className='sr-only'>Profile details</h2>
            <p className='mt-1 text-gray-600'>{ProfileData.degree} - {ProfileData.speciality}</p>
            <div className='mt-2'><Badge>{ProfileData.experience}</Badge></div>
          </div>

          <div>
            <p className='text-sm font-medium text-neutral-800'>About</p>
            <p className='text-sm text-gray-600 max-w-[700px] mt-1'>{ProfileData.about}</p>
          </div>

          {isEdit ? (
            <div className='grid sm:grid-cols-2 gap-4'>
              <Field label={`Appointment fee (${currency})`} type='number' inputMode='numeric' min='0' value={ProfileData.fees} onChange={(e) => setProfileData((prev) => ({...prev, fees: e.target.value}))} />
              <div className='hidden sm:block' />
              <Field label='Address line 1' value={addr.line1 || ''} onChange={(e) => setProfileData((prev) => ({...prev, address: {...addr, line1: e.target.value}}))} />
              <Field label='Address line 2' value={addr.line2 || ''} onChange={(e) => setProfileData((prev) => ({...prev, address: {...addr, line2: e.target.value}}))} />
            </div>
          ) : (
            <dl className='text-sm grid grid-cols-[auto_1fr] gap-x-4 gap-y-2'>
              <dt className='text-gray-500'>Appointment fee</dt><dd className='text-gray-800'>{currency}{ProfileData.fees}</dd>
              <dt className='text-gray-500'>Address</dt><dd className='text-gray-800'>{[addr.line1, addr.line2].filter(Boolean).join(', ') || '-'}</dd>
            </dl>
          )}

          <label className={`flex items-center gap-2 text-sm ${isEdit ? 'cursor-pointer' : 'opacity-70'}`}>
            <input type='checkbox' disabled={!isEdit} checked={!!ProfileData.available} onChange={() => setProfileData((prev) => ({...prev, available: !prev.available}))} />
            Available for new bookings
          </label>

          <div className='flex gap-2 pt-1'>
            {isEdit ? (
              <>
                <Button loading={saving} onClick={handleUpdateProfile}>{saving ? 'Saving...' : 'Save'}</Button>
                <Button variant='neutral' disabled={saving} onClick={cancelEdit}>Cancel</Button>
              </>
            ) : (
              <Button variant='outline' onClick={() => { setSaved(''); setisEdit(true) }}>Edit</Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}

export default DoctorProfile
