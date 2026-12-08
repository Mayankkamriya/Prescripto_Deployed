import { useEffect } from 'react'

export const SITE_NAME = 'Prescripto'

// Sets the browser tab title, for example "My Profile | Prescripto".
export const usePageTitle = (title) => {
  useEffect(() => {
    if (title) document.title = `${title} | ${SITE_NAME}`
  }, [title])
}
