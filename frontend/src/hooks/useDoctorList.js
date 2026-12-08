import { useContext, useEffect, useState } from 'react'
import { AppContext } from '../context/AppContext'

// Loads one page of doctors from the server (params: page, limit, speciality, search, available, sort, exclude).
// Pages seen in the last minute are kept in memory, so going back to a page shows it at once.
const cache = new Map()
const TTL = 60 * 1000
const fromCache = (key) => {
  const hit = cache.get(key)
  return hit && Date.now() - hit.at < TTL ? hit.value : null
}

export const useDoctorList = (params) => {
  const { fetchDoctors } = useContext(AppContext)
  const key = JSON.stringify(params)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(() => {
    const cached = fromCache(key)
    return cached ? { loading: false, error: '', ...cached } : { loading: true, error: '', doctors: [], page: 1, pages: 1, total: 0 }
  })

  useEffect(() => {
    let alive = true
    const cached = attempt === 0 ? fromCache(key) : null
    if (cached) { setState({ loading: false, error: '', ...cached }); return }

    setState((s) => ({ ...s, loading: true, error: '' }))
    fetchDoctors(params).then((result) => {
      if (!alive) return
      if (result.success) {
        const value = { doctors: result.doctors, page: result.page, pages: result.pages, total: result.total }
        cache.set(key, { at: Date.now(), value })
        setState({ loading: false, error: '', ...value })
      } else {
        setState((s) => ({ ...s, loading: false, error: result.message }))
      }
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  return { ...state, retry: () => { cache.delete(key); setAttempt((n) => n + 1) } }
}
