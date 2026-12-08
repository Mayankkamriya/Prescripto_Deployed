import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'
import SectionHeading from '../components/SectionHeading.jsx'

const reasons = [
  { title: 'Efficiency', text: 'Streamlined appointment scheduling that fits into your busy lifestyle.', icon: 'M13 2L4 14h6l-1 8 9-12h-6l1-8z' },
  { title: 'Convenience', text: 'Access to a network of trusted healthcare professionals in your area.', icon: 'M12 21s-7-5.2-7-11a7 7 0 1114 0c0 5.8-7 11-7 11zm0-8.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z' },
  { title: 'Personalization', text: 'Tailored recommendations and reminders to help you stay on top of your health.', icon: 'M12 21l-1.4-1.3C5.4 15.1 2 12 2 8.5A4.5 4.5 0 016.5 4c1.7 0 3.4.8 4.5 2.1A6 6 0 0115.5 4 4.5 4.5 0 0120 8.5c0 3.5-3.4 6.6-8.6 11.2L12 21z' },
]

const About = () => (
  <div>
    <h1 className='text-center text-2xl sm:text-3xl font-semibold text-gray-900 pt-6'>About <span className='text-primary'>Prescripto</span></h1>

    <div className='my-10 flex flex-col md:flex-row gap-8 md:gap-12 items-center'>
      <img className='w-full md:max-w-[360px] rounded-2xl' src={assets.about_image} width='657' height='668' decoding='async' alt='Doctors and patients at a Prescripto partner clinic' />
      <div className='flex flex-col justify-center gap-5 md:w-2/4 text-sm sm:text-base text-gray-600 leading-relaxed'>
        <p>Welcome to Prescripto, your trusted partner in managing your healthcare needs conveniently and efficiently. At Prescripto, we understand the challenges individuals face when it comes to scheduling doctor appointments and managing their health records.</p>
        <p>Prescripto is committed to excellence in healthcare technology. We continuously strive to enhance our platform, integrating the latest advancements to improve user experience and deliver superior service. Whether you are booking your first appointment or managing ongoing care, Prescripto is here to support you every step of the way.</p>
        <div className='bg-indigo-50 border border-indigo-100 rounded-xl p-5'>
          <h2 className='font-semibold text-gray-900'>Our vision</h2>
          <p className='mt-1'>Our vision at Prescripto is to create a seamless healthcare experience for every user. We aim to bridge the gap between patients and healthcare providers, making it easier for you to access the care you need, when you need it.</p>
        </div>
      </div>
    </div>

    <SectionHeading title='Why choose us' />
    <div className='mt-8 grid gap-4 sm:grid-cols-3 mb-12'>
      {reasons.map((item) => (
        <div key={item.title} className='bg-white border border-indigo-100 rounded-2xl p-6 transition hover:border-primary hover:shadow-lg'>
          <span className='inline-flex w-11 h-11 items-center justify-center rounded-full bg-indigo-50 text-primary' aria-hidden='true'>
            <svg viewBox='0 0 24 24' className='w-5 h-5 fill-current'><path d={item.icon} /></svg>
          </span>
          <h3 className='mt-4 font-semibold text-gray-900'>{item.title}</h3>
          <p className='mt-1 text-sm text-gray-600'>{item.text}</p>
        </div>
      ))}
    </div>

    <div className='text-center mb-20'>
      <Link to='/doctor' onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className='inline-flex rounded-full bg-primary text-white px-10 py-3 text-sm font-medium hover:opacity-90 transition'>Find a doctor</Link>
    </div>
  </div>
)

export default About
