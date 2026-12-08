import { createRoot } from 'react-dom/client'
import '@fontsource-variable/outfit'
import App from './App.jsx'
import './index.css'
import { BrowserRouter } from 'react-router-dom'
import axios from 'axios'
import  AppContextProvider  from './context/AppContext.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx'

import AdminAppContextProvider from './Admin/context/AppContext.jsx'
import DoctorContextProvider from './Admin/context/DoctorContext.jsx'
import AdminContextProvider from './Admin/context/AdminContext.jsx'

// when the server says the session is invalid/expired, log out and go back to the start
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    // show the server's own message (e.g. "Too many attempts...") instead of "Request failed with status code 429"
    if (error.response?.data?.message) error.message = error.response.data.message
    if (error.response?.status === 401) {
      const h = error.config?.headers || {}
      if (h.token) localStorage.removeItem('token')
      if (h.atoken) ['aToken', 'aRole', 'aHospital'].forEach((k) => localStorage.removeItem(k))
      if (h.dtoken) localStorage.removeItem('dToken')
      if (h.token || h.atoken || h.dtoken) window.location.href = '/'
    }
    return Promise.reject(error)
  }
)

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
  <BrowserRouter>
    <AdminContextProvider>
      <DoctorContextProvider>
        <AdminAppContextProvider>

          <AppContextProvider>
            <ErrorBoundary>
              <App />
            </ErrorBoundary>
          </AppContextProvider>

        </AdminAppContextProvider>
      </DoctorContextProvider>
    </AdminContextProvider>
  </BrowserRouter>
  );
} else {
  console.error("Root element not found");
}