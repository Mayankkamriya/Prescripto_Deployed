
import React, { useContext, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { applyMeta } from './utils/pageTitle';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

// Admin Components
import { AdminContext } from './Admin/context/AdminContext';
import { DoctorContext } from './Admin/context/DoctorContext';
const AdminLogin = lazy(() => import('./Admin/pages/Login'));
const Navbar = lazy(() => import('./Admin/components/Navbar'));
const Sidebar = lazy(() => import('./Admin/components/Sidebar'));
const AdminDashboard = lazy(() => import('./Admin/pages/Admin/Dashboard'));
const DoctorsList = lazy(() => import('./Admin/pages/Admin/DoctorsList'));
const Analytics = lazy(() => import('./Admin/pages/Admin/Analytics'));
const EmailSettings = lazy(() => import('./Admin/pages/Admin/EmailSettings'));
const EmailLog = lazy(() => import('./Admin/pages/Admin/EmailLog'));
const Invoice = lazy(() => import('./pages/Invoice'));
const AddDoctor = lazy(() => import('./Admin/pages/Admin/AddDoctor'));
const AllAppointments = lazy(() => import('./Admin/pages/Admin/AllApointments'));
const DoctorsAppointment = lazy(() => import('./Admin/pages/Doctor/DoctorsAppointment'));
const DoctorDashboard = lazy(() => import('./Admin/pages/Doctor/DoctorDashboard'));
const DoctorProfile = lazy(() => import('./Admin/pages/Doctor/DoctorProfile'));

// Frontend Components
import Home from './pages/Home';
import Loader from './components/Loader';
const Doctor = lazy(() => import('./pages/Doctor'));
const About = lazy(() => import('./pages/About'));
const MyProfile = lazy(() => import('./pages/MyProfile'));
const Login = lazy(() => import('./pages/Login'));
const MyAppointment = lazy(() => import('./pages/MyAppointment'));
const Appointment = lazy(() => import('./pages/Appointment'));
const Contact = lazy(() => import('./pages/Contact'));
import NavbarFrontend from './components/Navbar';
import Footer from './components/Footer';
import PageTransition from './components/PageTransition';
const PaymentSuccess = lazy(() => import('./pages/PaymentSuccess'));

// keeps the browser tab title in step with the screen
const PageTitle = () => {
  const { pathname } = useLocation()
  useEffect(() => { applyMeta(pathname) }, [pathname])
  return null
}

const warmChunks = () => {
  import('./pages/Doctor'); import('./pages/About'); import('./pages/Contact'); import('./pages/Login'); import('./pages/MyProfile')
  import('./pages/MyAppointment'); import('./pages/Appointment'); import('./pages/PaymentSuccess'); import('./pages/Invoice')
}

const App = () => {
  const { atoken } = useContext(AdminContext);
  const { dToken } = useContext(DoctorContext);

  useEffect(() => {
    const run = () => (atoken || dToken ? Promise.all([import('./Admin/pages/Admin/Dashboard'), import('./Admin/pages/Admin/AllApointments'), import('./Admin/pages/Admin/DoctorsList'), import('./Admin/pages/Admin/Analytics'), import('./Admin/pages/Admin/AddDoctor'), import('./Admin/pages/Admin/EmailSettings'), import('./Admin/pages/Admin/EmailLog'), import('./Admin/pages/Doctor/DoctorDashboard'), import('./Admin/pages/Doctor/DoctorsAppointment'), import('./Admin/pages/Doctor/DoctorProfile')]) : warmChunks())
    const id = 'requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 1500)
    return () => ('cancelIdleCallback' in window ? window.cancelIdleCallback(id) : clearTimeout(id))
  }, [atoken, dToken])

  return (
    <>
      <PageTitle />
      <ToastContainer />
      {atoken || dToken ? (
        <div className="bg-[#F8F9FD]">
          <Suspense fallback={<div className="h-16" />}>
            <Navbar />
          </Suspense>
          <div className="flex items-start">
            <Suspense fallback={<div className="hidden sm:block w-64 shrink-0" />}>
              <Sidebar />
            </Suspense>
            <main className="flex-1 min-w-0">
            <Suspense fallback={<div className="flex justify-center items-center h-64"><Loader /></div>}>
            <Routes>
              {/* Admin Routes */}
              {/* <Route path="/" element={<AdminDashboard />} /> */}
              <Route path="/admin-dashbord" element={<AdminDashboard />} />
              <Route path="/all-appointments" element={<AllAppointments />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/add-doctor" element={<AddDoctor />} />
              <Route path="/doctor-list" element={<DoctorsList />} />
              <Route path="/email-settings" element={<EmailSettings />} />
              <Route path="/email-log" element={<EmailLog />} />

              {/* Doctor Routes */}
              <Route path="/doctor-dashboard" element={<DoctorDashboard />} />
              <Route path="/doctor-appointments" element={<DoctorsAppointment />} />
              <Route path="/doctor-profile" element={<DoctorProfile />} />
            </Routes>
            </Suspense>
            </main>
          </div>
        </div>
      ) : (
        <div className="mx-4 sm:mx-[10%]">
          <NavbarFrontend />
          <main>
          <PageTransition fallback={<div className="flex justify-center items-center h-96"><Loader /></div>}>
              {/* Frontend Routes */}
              <Route path="/" element={<Home />} />
              <Route path="/doctor" element={<Doctor />} />
              <Route path="/doctors/:speciality" element={<Doctor />} />
              <Route path="/login" element={<Login />} />
              <Route path="/my-profile" element={<MyProfile />} />
              <Route path="/about" element={<About />} />
              <Route path="/my-appointment" element={<MyAppointment />} />
              <Route path="/my-appointment/:docId" element={<Appointment />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route path="/PaymentSuccess" element={<PaymentSuccess />} />
              <Route path="/invoice/:appointmentId" element={<Invoice />} />
          </PageTransition>
          </main>
          <Footer />
        </div>
      )}
    </>
  );
};

export default App;
