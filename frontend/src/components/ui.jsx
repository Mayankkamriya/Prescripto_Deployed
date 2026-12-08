import { forwardRef, useEffect, useId, useRef, useState } from 'react'

// Small shared design system. Every new screen uses these, so buttons, badges, alerts and dialogs
// look and behave the same everywhere (colours come from the Tailwind theme, `primary` is the brand colour).

const cx = (...parts) => parts.filter(Boolean).join(' ')

// ---------- Button ----------
const buttonStyles = {
  primary: 'bg-primary text-white hover:opacity-90',
  outline: 'border border-primary text-primary hover:bg-indigo-50',
  neutral: 'border border-gray-300 text-gray-700 hover:bg-gray-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  dangerOutline: 'border border-red-300 text-red-600 hover:bg-red-600 hover:text-white',
}
const buttonSizes = { sm: 'text-xs px-3 py-1.5', md: 'text-sm px-5 py-2.5', lg: 'text-sm px-8 py-3' }

export const Button = forwardRef(({ variant = 'primary', size = 'md', loading = false, disabled, className, children, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={cx(
      'inline-flex items-center justify-center gap-2 rounded-full font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 disabled:cursor-not-allowed',
      buttonStyles[variant], buttonSizes[size], className
    )}
    {...props}
  >
    {loading && <span className='w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin' aria-hidden='true' />}
    {children}
  </button>
))
Button.displayName = 'Button'

// ---------- Card ----------
export const Card = ({ className, children, ...props }) => (
  <div className={cx('bg-white border border-gray-200 rounded-xl', className)} {...props}>{children}</div>
)

// ---------- Badge ----------
const badgeTones = {
  green: 'bg-green-100 text-green-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  blue: 'bg-indigo-100 text-indigo-700',
  gray: 'bg-gray-100 text-gray-700',
}
export const Badge = ({ tone = 'gray', className, children }) => (
  <span className={cx('inline-flex items-center text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap', badgeTones[tone], className)}>{children}</span>
)

// ---------- Loading skeleton ----------
export const Skeleton = ({ className }) => (
  <div className={cx('animate-pulse bg-gray-200 rounded', className)} aria-hidden='true' />
)

// ---------- Inline message (used instead of a toast for errors that belong to a form or a button) ----------
const alertTones = {
  error: 'bg-red-50 border-red-200 text-red-700',
  warning: 'bg-amber-50 border-amber-200 text-amber-800',
  info: 'bg-indigo-50 border-indigo-200 text-indigo-800',
  success: 'bg-green-50 border-green-200 text-green-800',
}
export const InlineAlert = ({ tone = 'error', className, children }) =>
  children ? (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('text-sm border rounded-lg px-3 py-2 text-left', alertTones[tone], className)}>
      {children}
    </div>
  ) : null

// ---------- Form field: label + input + error message, all linked for screen readers ----------
export const Field = ({ label, error, hint, className, inputClassName, type, ...inputProps }) => {
  const id = useId()
  const isPassword = type === 'password'
  const [shown, setShown] = useState(false)
  return (
    <div className={cx('w-full', className)}>
      <label htmlFor={id} className='block text-sm font-medium text-zinc-700'>{label}</label>
      <div className='relative'>
        <input
          id={id}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cx(
            'mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2',
            isPassword && 'pr-11',
            error ? 'border-red-400 focus:ring-red-200' : 'border-zinc-300 focus:ring-indigo-200 focus:border-primary',
            inputClassName
          )}
          {...inputProps}
        />
        {isPassword && (
          <button
            type='button'
            onClick={() => setShown((v) => !v)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-pressed={shown}
            className='absolute right-1 top-1 h-[calc(100%-0.25rem)] px-2.5 flex items-center text-gray-500 hover:text-gray-800 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'
          >
            <svg viewBox='0 0 24 24' className='w-5 h-5 fill-none stroke-current' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
              {shown ? (
                <><path d='M3 3l18 18' /><path d='M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4 9.5 6a13 13 0 0 1-2.6 3.4M6.7 6.7C4.6 8.1 3.1 10.1 2.5 12c1 2 4.5 6 9.5 6 1.5 0 2.8-.4 4-.9' /><path d='M9.9 9.9a3 3 0 0 0 4.2 4.2' /></>
              ) : (
                <><path d='M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6S3.5 14 2.5 12z' /><circle cx='12' cy='12' r='3' /></>
              )}
            </svg>
          </button>
        )}
      </div>
      {error ? <p id={`${id}-error`} className='mt-1 text-xs text-red-600'>{error}</p> : hint ? <p id={`${id}-hint`} className='mt-1 text-xs text-gray-500'>{hint}</p> : null}
    </div>
  )
}

// ---------- Empty state ----------
export const EmptyState = ({ title, text, action }) => (
  <div className='flex flex-col items-center text-center py-14 px-4'>
    <div className='w-14 h-14 rounded-full bg-indigo-50 flex items-center justify-center text-primary' aria-hidden='true'>
      <svg viewBox='0 0 24 24' className='w-7 h-7 fill-none stroke-current' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round'>
        <rect x='3' y='5' width='18' height='16' rx='2' /><path d='M16 3v4M8 3v4M3 11h18' />
      </svg>
    </div>
    <p className='mt-4 font-medium text-gray-800'>{title}</p>
    {text && <p className='mt-1 text-sm text-gray-500 max-w-sm'>{text}</p>}
    {action && <div className='mt-5'>{action}</div>}
  </div>
)

// ---------- Load error with a retry button ----------
export const ErrorState = ({ message = 'Something went wrong while loading this.', onRetry }) => (
  <div className='flex flex-col items-center text-center py-14 px-4'>
    <p className='font-medium text-gray-800'>We could not load this</p>
    <p className='mt-1 text-sm text-gray-500 max-w-sm'>{message}</p>
    {onRetry && <Button className='mt-5' variant='outline' onClick={onRetry}>Try again</Button>}
  </div>
)

// ---------- Confirmation dialog (replaces window.confirm) ----------
export const ConfirmDialog = ({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Keep it', tone = 'primary', loading = false, error, onConfirm, onCancel, children }) => {
  const cancelRef = useRef(null)
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    cancelRef.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape' && !loading) onCancel() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      previous?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading])

  if (!open) return null
  return (
    <div className='fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4' onMouseDown={(e) => { if (e.target === e.currentTarget && !loading) onCancel() }}>
      <div role='alertdialog' aria-modal='true' aria-labelledby={titleId} className='w-full max-w-md bg-white rounded-2xl shadow-xl p-6 text-left'>
        <h2 id={titleId} className='text-lg font-semibold text-gray-900'>{title}</h2>
        {message && <p className='mt-2 text-sm text-gray-600'>{message}</p>}
        {children}
        <InlineAlert className='mt-3'>{error}</InlineAlert>
        <div className='mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2'>
          <Button ref={cancelRef} variant='neutral' onClick={onCancel} disabled={loading}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  )
}

// ---------- Trust signals shown next to every pay / book button ----------
export const PaymentTrust = ({ holdMinutes = 15, className }) => (
  <div className={cx('rounded-lg bg-gray-50 border border-gray-200 p-3 text-xs text-gray-600 space-y-1.5', className)}>
    <p className='flex items-start gap-2'>
      <span aria-hidden='true'>🔒</span>
      <span>You will be taken to the secure PhonePe payment page. We never see or store your card, UPI or bank details.</span>
    </p>
    <p className='flex items-start gap-2'>
      <span aria-hidden='true'>⏱</span>
      <span>Your slot is held for {holdMinutes} minutes while you pay. If you do not pay, it is released automatically.</span>
    </p>
    <p className='flex items-start gap-2'>
      <span aria-hidden='true'>↩</span>
      <span>Cancel any time before the visit and your payment is refunded in full to the same account.</span>
    </p>
    <p className='flex items-start gap-2'>
      <span aria-hidden='true'>🧾</span>
      <span>A receipt and a printable invoice are available right after payment.</span>
    </p>
  </div>
)

// ---------- "Coming soon" label for things that are not ready: a tooltip shows on hover and on keyboard focus ----------
export const ComingSoon = ({ children, className, label = 'Coming soon' }) => {
  const id = useId()
  return (
    <span className={cx('relative inline-flex group cursor-not-allowed', className)} tabIndex={0} aria-describedby={id}>
      <span className='pointer-events-none inline-flex'>{children}</span>
      <span
        id={id}
        role='tooltip'
        className='pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus:opacity-100 z-20'
      >
        {label}
        <span className='absolute left-1/2 -translate-x-1/2 top-full border-4 border-transparent border-t-gray-900' aria-hidden='true' />
      </span>
    </span>
  )
}
