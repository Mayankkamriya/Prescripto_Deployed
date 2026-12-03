import { Component } from 'react'

// Catches rendering errors so the user sees a message instead of an empty white page.
class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, fontFamily: 'sans-serif', textAlign: 'center', padding: 24 }}>
        <h2 style={{ margin: 0 }}>Something went wrong</h2>
        <p style={{ margin: 0, color: '#6b7280' }}>This page could not be displayed. Please reload, or go back to the start.</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => window.location.reload()} style={{ padding: '8px 20px', borderRadius: 999, border: 0, background: '#5f6FFF', color: '#fff', cursor: 'pointer' }}>Reload</button>
          <button onClick={() => { window.location.href = '/' }} style={{ padding: '8px 20px', borderRadius: 999, border: '1px solid #5f6FFF', background: '#fff', color: '#5f6FFF', cursor: 'pointer' }}>Go to start</button>
        </div>
      </div>
    )
  }
}

export default ErrorBoundary
