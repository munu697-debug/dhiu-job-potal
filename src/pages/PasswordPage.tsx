import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase/client'
import { useAuth } from '../features/auth/AuthContext'

export function PasswordPage({ mode }: { mode: 'request' | 'update' }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const { session } = useAuth()
  const navigate = useNavigate()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setMessage('')
    const data = new FormData(event.currentTarget)
    try {
      if (mode === 'request') {
        const { error } = await supabase.auth.resetPasswordForEmail(String(data.get('email')), { redirectTo: `${window.location.origin}/reset-password` })
        if (error) throw error
        setMessage('If the email belongs to an account, a reset link has been sent.')
      } else {
        const password = String(data.get('password') ?? '')
        if (password.length < 8) { setMessage('Use at least 8 characters.'); return }
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        setMessage('Password changed. You can continue to your account.')
        navigate('/account', { replace: true })
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Please try again.') }
    finally { setBusy(false) }
  }
  return <div className="mx-auto max-w-md px-4 py-20">
    <h1 className="font-display text-3xl font-bold text-edu-900">{mode === 'request' ? 'Reset your password' : 'Choose a new password'}</h1>
    {mode === 'update' && !session ? <p role="alert" className="mt-4">Open the password reset link from your email first.</p> :
      <form onSubmit={submit} className="mt-8 space-y-4">
        <label className="block text-sm font-semibold">{mode === 'request' ? 'Email' : 'New password'}<input className="mt-2 w-full rounded-xl border p-3" name={mode === 'request' ? 'email' : 'password'} type={mode === 'request' ? 'email' : 'password'} required minLength={mode === 'update' ? 8 : undefined} /></label>
        {message && <p role="status" className="text-sm text-edu-700">{message}</p>}
        <button disabled={busy || !supabase} className="rounded-full bg-edu-600 px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Please wait…' : mode === 'request' ? 'Send reset link' : 'Update password'}</button>
      </form>}
    <p className="mt-5"><Link to="/login" className="text-edu-600 hover:underline">Back to sign in</Link></p>
  </div>
}
