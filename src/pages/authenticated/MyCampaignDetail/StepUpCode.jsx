import { useState } from 'react'
import { Loader2, Mail } from 'lucide-react'
import { useRequestStepUp } from '@/hooks/useAuth'

// "Email me a code" + the 6-digit input. The code goes back to the server in
// the body of the action it authorises (a payout, or adding a payout number);
// it works once, for ten minutes.
export function StepUpCode({ purpose, value, onChange, label = 'Verification code' }) {
  const requestCode = useRequestStepUp()
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  function send() {
    setError('')
    requestCode.mutate(purpose, {
      onSuccess: () => setSent(true),
      onError: (err) => setError(err?.response?.data?.message || 'Could not send the code. Please try again.'),
    })
  }

  return (
    <div className="space-y-2">
      <label htmlFor={`stepup-${purpose}`} className="text-sm font-medium">{label}</label>
      <div className="flex gap-2">
        <input
          id={`stepup-${purpose}`}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="6-digit code"
          className="flex-1 px-4 py-2.5 border rounded-xl text-sm bg-background tracking-widest focus:outline-hidden focus:ring-2 focus:ring-ring"
        />
        <button
          type="button"
          onClick={send}
          disabled={requestCode.isPending}
          className="inline-flex items-center gap-1.5 border rounded-xl px-3 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-60"
        >
          {requestCode.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
          {sent ? 'Resend' : 'Email me a code'}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        {sent ? 'Check your email - the code expires in 10 minutes.' : 'We email a one-time code to your account address to confirm it is you.'}
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
