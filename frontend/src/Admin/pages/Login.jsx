import React, { useContext,useState } from 'react'
import { AdminContext } from '../context/AdminContext'
import axios  from 'axios'
import { useNavigate } from 'react-router-dom'
import { DoctorContext } from '../context/DoctorContext'
import { Button, Field, InlineAlert } from '../../components/ui.jsx'

const Login = () => {
  const navigate = useNavigate()

  const [state,setState]= useState('Admin')
  const [email,setEmail]= useState('')
  const [Password,setPassword]= useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const {setAtoken, backendUrl} = useContext(AdminContext)
  const {setDToken} = useContext(DoctorContext)

  const switchTo = (next) => { setState(next); setErrors({}); setFormError('') }

  const onSubmitHandler = async (event) => {
    event.preventDefault()
    setFormError('')

    const found = {}
    if (!email.trim()) found.email = 'Please enter your email.'
    if (!Password) found.password = 'Please enter your password.'
    setErrors(found)
    if (Object.keys(found).length) return

    if (!backendUrl) {
      console.error('Error: backendUrl is undefined. Please check the AdminContext.')
      return setFormError('The server address is not set up. Please contact the person who deployed the site.')
    }

    setSubmitting(true)
    try {
      if (state === 'Admin') {
        const {data} = await axios.post(backendUrl + '/api/admin/loginAdmin', { email: email.trim(), password: Password })
        if (data && data.success) {
          localStorage.setItem('aToken',data.token)
          setAtoken(data.token)
          navigate('/admin-dashbord')
          return
        }
        setFormError(data?.message || 'Login failed. Please check your details.')
      } else {
        const {data} = await axios.post(backendUrl + '/api/doctor/login', { email: email.trim(), password: Password })
        if (data && data.success) {
          localStorage.setItem('dToken',data.token)
          setDToken(data.token)
          navigate('/doctor-dashboard')
          return
        }
        setFormError(data?.message || 'Login failed. Please check your details.')
      }
    } catch (error) {
      console.error('Error during login:', error.response ? error.response.data : error)
      setFormError(error.response?.data?.message || 'We could not reach the server. Check your internet connection and try again.')
    }
    setSubmitting(false)
  }

  return (
    <form onSubmit={onSubmitHandler} noValidate className='min-h-[80vh] flex items-center'>
      <div className='flex flex-col gap-4 m-auto p-6 sm:p-8 w-full max-w-sm sm:max-w-md border rounded-xl text-[#5E5E5E] text-sm shadow-lg bg-white'>
        <h1 className='text-2xl font-semibold text-center'><span className='text-primary'>{state}</span> Login</h1>

        <InlineAlert>{formError}</InlineAlert>

        <Field label='Email' type='email' autoComplete='email' value={email} onChange={(e)=>setEmail(e.target.value)} error={errors.email} />
        <Field label='Password' type='password' autoComplete='current-password' value={Password} onChange={(e)=>setPassword(e.target.value)} error={errors.password} />

        <Button type='submit' size='lg' loading={submitting} className='w-full'>{submitting ? 'Please wait...' : 'Login'}</Button>

        {state === 'Admin'
          ? <p>Doctor login? <button type='button' className='text-primary underline' onClick={()=> switchTo('Doctor')}>Click here</button></p>
          : <p>Admin login? <button type='button' className='text-primary underline' onClick={()=> switchTo('Admin')}>Click here</button></p>
        }
      </div>
    </form>
  )
}

export default Login
