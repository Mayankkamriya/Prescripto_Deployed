// Address of the backend. Set VITE_BACKEND_URL in frontend/.env to change it.
// While developing locally with no value set, the backend is expected on port 5000.
export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '')
