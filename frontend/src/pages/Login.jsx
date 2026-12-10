import React, { useContext, useEffect, useState } from 'react'
import { AppContext } from '../context/AppContext'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import { Button, Field, InlineAlert } from '../components/ui.jsx'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// same rules as the server, so the user sees the problem next to the field before anything is sent
const validate = (state, { name, email, password }) => {
  const errors = {}
  if (state === 'Sign Up') {
    if (name.trim().length < 2) errors.name = 'Please enter your full name (at least 2 characters).'
    else if (name.trim().length > 60) errors.name = 'Name must be at most 60 characters.'
  }
  if (!email.trim()) errors.email = 'Please enter your email.'
  else if (!emailPattern.test(email.trim())) errors.email = 'This does not look like an email address, for example name@example.com.'
  if (!password) errors.password = 'Please enter your password.'
  else if (state === 'Sign Up' && password.length < 8) errors.password = 'Use at least 8 characters.'
  return errors
}

const Login = () => {
  const {backendUrl, token, setToken} = useContext(AppContext)
  const navigate = useNavigate()

  const [state,setState] =useState('Sign Up')
  const [email,setEmail] =useState('')
  const [password,setPassword] =useState('')
  const [name,setname] =useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const switchTo = (next) => { setState(next); setErrors({}); setFormError('') }

  const onSubmitHandler = async (event)=>{
    event.preventDefault()
    setFormError('')

    const found = validate(state, { name, email, password })
    setErrors(found)
    if (Object.keys(found).length) return

    setSubmitting(true)
    try {
      const url = state === 'Sign Up' ? '/api/user/register' : '/api/user/login'
      const body = state === 'Sign Up' ? { name: name.trim(), email: email.trim(), password } : { email: email.trim(), password }
      const {data} = await axios.post(backendUrl + url, body)
      if (data.success) {
        localStorage.setItem('token',data.token)
        setToken(data.token)
        return
      }
      setFormError(data.message || 'Something went wrong, please try again.')
    } catch (error) {
      console.error('Login/Register Error:', error)
      setFormError(error.response?.data?.message || 'We could not reach the server. Check your internet connection and try again.')
    }
    setSubmitting(false)
  }

  useEffect(()=>{
    if (token) {
      navigate('/')
    }
  }, [token, navigate])

  return (
    <form onSubmit={onSubmitHandler} noValidate className='min-h-[80vh] flex items-center'>
      <div className='flex flex-col gap-4 m-auto items-stretch p-6 sm:p-8 w-full max-w-sm sm:max-w-md border rounded-xl text-zinc-600 text-sm shadow-lg bg-white'>
        <div>
          <h1 className='text-2xl font-semibold text-zinc-800'>{state === 'Sign Up' ? 'Create Account' : 'Login'}</h1>
          <h2 className='mt-1 text-sm font-normal'>Please {state === 'Sign Up' ? 'sign up' : 'log in'} to book an appointment</h2>
        </div>

        <InlineAlert>{formError}</InlineAlert>

        {state === 'Sign Up' && (
          <Field label='Full name' type='text' autoComplete='name' value={name} onChange={(e)=> setname(e.target.value)} error={errors.name} />
        )}
        <Field label='Email' type='email' autoComplete='email' value={email} onChange={(e)=> setEmail(e.target.value)} error={errors.email} />
        <Field
          label='Password' type='password' value={password} onChange={(e)=> setPassword(e.target.value)} error={errors.password}
          autoComplete={state === 'Sign Up' ? 'new-password' : 'current-password'}
          hint={state === 'Sign Up' ? 'At least 8 characters' : undefined}
        />

        <Button type='submit' size='lg' loading={submitting} className='w-full'>
          {submitting ? 'Please wait...' : state === 'Sign Up' ? 'Create Account' : 'Login'}
        </Button>

        {state === 'Sign Up'
          ? <p>Already have an account? <button type='button' onClick={()=> switchTo('Login')} className='text-primary underline'>Login</button></p>
          : <p>Create a new account? <button type='button' onClick={()=> switchTo('Sign Up')} className='text-primary underline'>Sign up</button></p>
        }
        <p>Login as <button type='button' onClick={()=> navigate('/admin/login')} className='text-primary underline'>Doctor or Admin</button></p>
      </div>
    </form>
  )
}

export default Login
