import { assets } from '../assets/assets'
import { ComingSoon } from '../components/ui.jsx'

const Contact = () => (
  <div>
    <h1 className='text-center text-2xl sm:text-3xl font-semibold text-gray-900 pt-6'>Contact <span className='text-primary'>us</span></h1>

    <div className='my-10 flex flex-col md:flex-row gap-8 md:gap-12 mb-24'>
      <img className='w-full md:max-w-[360px] rounded-2xl object-cover' src={assets.contact_image} width='720' height='720' decoding='async' alt='A doctor caring for a young patient' />

      <div className='flex flex-col gap-5 flex-1 max-w-xl text-sm sm:text-base text-gray-600'>
        <div className='bg-white border border-indigo-100 rounded-2xl p-5'>
          <h2 className='font-semibold text-gray-900'>Our office</h2>
          <address className='not-italic mt-2 leading-relaxed'>B-24 Road No.3, Alkapuri<br />Ratlam (M.P.)</address>
          <p className='mt-3'>
            Phone: <a className='text-primary hover:underline' href='tel:+918253038815'>+91 8253038815</a><br />
            Email: <a className='text-primary hover:underline break-all' href='mailto:kamriyamayank45@gmail.com'>kamriyamayank45@gmail.com</a>
          </p>
        </div>

        <div className='bg-white border border-indigo-100 rounded-2xl p-5'>
          <h2 className='font-semibold text-gray-900'>Careers at Prescripto</h2>
          <p className='mt-1'>Learn more about our teams and job openings.</p>
          <ComingSoon className='mt-4'>
            <span className='inline-flex rounded-full border border-gray-300 text-gray-400 px-8 py-2.5 text-sm'>Explore jobs</span>
          </ComingSoon>
        </div>
      </div>
    </div>
  </div>
)

export default Contact
