import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase/client'

export function AuthCallbackPage() {
  const [error, setError] = useState('')
  const navigate = useNavigate()
  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true
    async function finish() {
      // The browser client initializes a session from the redirect URL.
      const url = new URL(window.location.href)
      const redirectError = url.searchParams.get('error_description')
      if (redirectError) { if (alive) setError(redirectError); return }
      const { data, error } = await client.auth.getSession()
      if (error) { if (alive) setError(error.message); return }
      if (alive) navigate(data.session ? '/account' : '/login', { replace: true })
    }
    void finish()
    return () => { alive = false }
  }, [navigate])
  return <div className="mx-auto max-w-xl px-4 py-20" role="status">{error ? <><p className="text-red-700">{error}</p><Link to="/login">Return to sign in</Link></> : 'Confirming your email…'}</div>
}
