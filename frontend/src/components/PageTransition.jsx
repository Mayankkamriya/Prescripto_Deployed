import React, { useRef } from 'react'
import { CSSTransition, SwitchTransition } from 'react-transition-group'
import { useLocation, Routes } from 'react-router-dom'
import './PageTransition.css'

// Pages that are really the same screen with different data share one key, so moving between them
// (another speciality, another doctor) does not fade the whole page out and back in.
export const transitionKey = (pathname) => {
  if (pathname.startsWith('/doctors/')) return '/doctor'
  if (pathname.startsWith('/my-appointment/')) return '/my-appointment/:id'
  if (pathname.startsWith('/invoice/')) return '/invoice/:id'
  return pathname.replace(/\/+$/, '') || '/'
}

// Fades between screens. The <Route> elements are passed as children and rendered with the location of their own
// moment, so the page that is fading out keeps showing its own content instead of jumping to the new one.
const PageTransition = ({ children, fallback }) => {
  const location = useLocation()
  const nodeRef = useRef(null)

  return (
    <SwitchTransition>
      <CSSTransition key={transitionKey(location.pathname)} nodeRef={nodeRef} classNames='fade' timeout={150} unmountOnExit>
        <div ref={nodeRef}>
          <React.Suspense fallback={fallback}>
            <Routes location={location}>{children}</Routes>
          </React.Suspense>
        </div>
      </CSSTransition>
    </SwitchTransition>
  )
}

export default PageTransition
