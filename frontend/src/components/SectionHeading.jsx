// A section title with a short line under it, used on every page so they look the same.
const SectionHeading = ({ title, text, className = '' }) => (
  <div className={`text-center max-w-xl mx-auto ${className}`}>
    <h2 className='text-2xl sm:text-3xl font-semibold text-gray-900'>{title}</h2>
    {text && <p className='mt-2 text-sm sm:text-base text-gray-600'>{text}</p>}
  </div>
)

export default SectionHeading
