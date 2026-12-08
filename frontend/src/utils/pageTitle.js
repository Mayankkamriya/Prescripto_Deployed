import { SITE_NAME } from '../hooks/usePageTitle'

// Search and sharing details of every screen, chosen from the address: tab title, description and whether search engines may list it.
export const HOME_TITLE = `${SITE_NAME} - Book Doctor Appointments Online`
export const DEFAULT_DESCRIPTION = 'Prescripto lets you browse trusted doctors by speciality, book an appointment in a few clicks and pay online securely.'

const PRIVATE = 'Sign in to manage your Prescripto account.'

// title: null = the home title. index: false = keep out of search results (account, admin and payment screens)
const pages = {
  '/': { title: null, description: DEFAULT_DESCRIPTION },
  '/doctor': { title: 'All Doctors', description: 'Find doctors by speciality, availability and fees. Compare experience and book an appointment online with Prescripto.' },
  '/about': { title: 'About Us', description: 'Learn how Prescripto helps patients find trusted doctors, book a time slot and pay securely, with confirmation by email.' },
  '/contact': { title: 'Contact Us', description: 'Contact Prescripto: our office address, phone number and email for questions about appointments and careers.' },
  '/login': { title: 'Login or Create Account', description: 'Log in or create a free Prescripto account to book and manage doctor appointments.', index: false },
  '/my-profile': { title: 'My Profile', description: PRIVATE, index: false },
  '/my-appointment': { title: 'My Appointments', description: PRIVATE, index: false },
  '/PaymentSuccess': { title: 'Payment Status', description: PRIVATE, index: false },
  '/admin/login': { title: 'Admin Login', description: PRIVATE, index: false },
  '/admin-dashbord': { title: 'Dashboard', description: PRIVATE, index: false },
  '/all-appointments': { title: 'All Appointments', description: PRIVATE, index: false },
  '/analytics': { title: 'Analytics', description: PRIVATE, index: false },
  '/add-doctor': { title: 'Add Doctor', description: PRIVATE, index: false },
  '/doctor-list': { title: 'Doctors List', description: PRIVATE, index: false },
  '/email-settings': { title: 'Email Settings', description: PRIVATE, index: false },
  '/email-log': { title: 'Email Log', description: PRIVATE, index: false },
  '/doctor-dashboard': { title: 'Doctor Dashboard', description: PRIVATE, index: false },
  '/doctor-appointments': { title: 'Doctor Appointments', description: PRIVATE, index: false },
  '/doctor-profile': { title: 'Doctor Profile', description: PRIVATE, index: false },
}

export const metaFor = (pathname) => {
  const path = pathname.replace(/\/+$/, '') || '/'
  const page = pages[path]
  if (page) return { title: page.title ? `${page.title} | ${SITE_NAME}` : HOME_TITLE, description: page.description, index: page.index !== false, path }
  if (path.startsWith('/doctors/')) {
    const speciality = decodeURIComponent(path.slice(9))
    return { title: `${speciality} Doctors | ${SITE_NAME}`, description: `Book an appointment with a trusted ${speciality.toLowerCase()} online. See experience, fees and available times.`, index: true, path }
  }
  if (path.startsWith('/my-appointment/')) return { title: `Book an Appointment | ${SITE_NAME}`, description: 'Choose a day and time and book your appointment online.', index: false, path }
  if (path.startsWith('/invoice/')) return { title: `Invoice | ${SITE_NAME}`, description: PRIVATE, index: false, path }
  return { title: SITE_NAME, description: DEFAULT_DESCRIPTION, index: false, path } // unknown address: do not list it
}

export const titleFor = (pathname) => metaFor(pathname).title

// creates the tag on first use, then keeps it up to date
const setTag = (selector, create, value) => {
  let el = document.head.querySelector(selector)
  if (!el) { el = document.createElement(create.tag); Object.entries(create.attrs).forEach(([k, v]) => el.setAttribute(k, v)); document.head.appendChild(el) }
  el.setAttribute(create.valueAttr, value)
}

const ORG = { '@context': 'https://schema.org', '@type': 'MedicalOrganization', name: SITE_NAME, description: DEFAULT_DESCRIPTION }

export const applyMeta = (pathname) => {
  const { title, description, index, path } = metaFor(pathname)
  const origin = window.location.origin
  const url = origin + (path === '/' ? '/' : path)
  document.title = title
  setTag('meta[name="description"]', { tag: 'meta', attrs: { name: 'description' }, valueAttr: 'content' }, description)
  setTag('meta[name="robots"]', { tag: 'meta', attrs: { name: 'robots' }, valueAttr: 'content' }, index ? 'index, follow' : 'noindex, nofollow')
  setTag('link[rel="canonical"]', { tag: 'link', attrs: { rel: 'canonical' }, valueAttr: 'href' }, url)
  setTag('meta[property="og:title"]', { tag: 'meta', attrs: { property: 'og:title' }, valueAttr: 'content' }, title)
  setTag('meta[property="og:description"]', { tag: 'meta', attrs: { property: 'og:description' }, valueAttr: 'content' }, description)
  setTag('meta[property="og:url"]', { tag: 'meta', attrs: { property: 'og:url' }, valueAttr: 'content' }, url)
  setTag('meta[name="twitter:title"]', { tag: 'meta', attrs: { name: 'twitter:title' }, valueAttr: 'content' }, title)
  setTag('meta[name="twitter:description"]', { tag: 'meta', attrs: { name: 'twitter:description' }, valueAttr: 'content' }, description)

  // structured data for the home page only
  const old = document.getElementById('ld-json')
  if (path === '/') {
    const script = old || Object.assign(document.createElement('script'), { id: 'ld-json', type: 'application/ld+json' })
    script.textContent = JSON.stringify({ ...ORG, url: origin + '/', logo: origin + '/og-image.webp' })
    if (!old) document.head.appendChild(script)
  } else if (old) old.remove()
}
