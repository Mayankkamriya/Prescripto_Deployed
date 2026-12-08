import { SITE_NAME } from '../hooks/usePageTitle'

// The tab title of every screen, chosen from the address. Pages that know more (a doctor's name) set their own.
export const HOME_TITLE = `${SITE_NAME} - Book Doctor Appointments Online`

const exact = {
  '/': null, // the home page keeps the full site title
  '/doctor': 'All Doctors',
  '/login': 'Login or Create Account',
  '/my-profile': 'My Profile',
  '/about': 'About Us',
  '/contact': 'Contact Us',
  '/my-appointment': 'My Appointments',
  '/admin/login': 'Admin Login',
  '/PaymentSuccess': 'Payment Status',
  '/admin-dashbord': 'Dashboard',
  '/all-appointments': 'All Appointments',
  '/analytics': 'Analytics',
  '/add-doctor': 'Add Doctor',
  '/doctor-list': 'Doctors List',
  '/email-settings': 'Email Settings',
  '/email-log': 'Email Log',
  '/doctor-dashboard': 'Doctor Dashboard',
  '/doctor-appointments': 'Doctor Appointments',
  '/doctor-profile': 'Doctor Profile',
}

export const titleFor = (pathname) => {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path in exact) return exact[path] ? `${exact[path]} | ${SITE_NAME}` : HOME_TITLE
  if (path.startsWith('/doctors/')) return `${decodeURIComponent(path.slice(9))} Doctors | ${SITE_NAME}`
  if (path.startsWith('/my-appointment/')) return `Book an Appointment | ${SITE_NAME}`
  if (path.startsWith('/invoice/')) return `Invoice | ${SITE_NAME}`
  return SITE_NAME
}
