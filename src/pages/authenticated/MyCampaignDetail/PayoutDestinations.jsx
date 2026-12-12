import { useState } from 'react'
import { CheckCircle2, Clock, Loader2, Plus, Trash2, AlertCircle } from 'lucide-react'
import {
  usePayoutMethods, useAddPayoutDestination, useConfirmPayoutDestination,
  useResendPayoutDestinationCode, useRemovePayoutDestination,
} from '@/hooks/usePayments'
import { PAYMENT_METHODS } from '@/constants'
import { formatDateTime } from '@/utils/formatters'
import { cn } from '@/utils/cn'
import { StepUpCode } from './StepUpCode'

const errorMessage = (err, fallback) => err?.response?.data?.message || fallback

// Individuals are only paid to numbers saved here. A new number needs an
// emailed code to add, a texted code to confirm, and a 48-hour wait.
export function PayoutDestinationPicker({ destinations, selectedId, onSelect, defaultProvider, defaultPhone }) {
  const [adding, setAdding] = useState(false)
  const [confirming, setConfirming] = useState(null)
  const remove = useRemovePayoutDestination()

  return (
    <div className="space-y-3">
      {destinations.length === 0 && !adding && (
        <p className="text-sm text-muted-foreground">
          Add the mobile-money number you want withdrawals sent to. For your security, a new number can be used 48 hours after you add it.
        </p>
      )}

      {destinations.map((d) => {
        const meta = PAYMENT_METHODS.find((p) => p.id === d.provider)
        const pending = d.status === 'pending'
        const selected = selectedId === d.id
        return (
          <div key={d.id} className={cn('rounded-xl border-2 p-3 space-y-2', selected ? 'border-primary bg-primary/5' : 'border-border')}>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={!d.can_use}
                onClick={() => onSelect(d)}
                aria-pressed={selected}
                className="flex flex-1 items-center gap-3 text-left disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center text-white text-sm font-bold flex-shrink-0', meta?.color || 'bg-muted')}>
                  {meta?.short}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{meta?.name || d.provider}</p>
                  <p className="text-sm text-muted-foreground">{d.phone.replace(/^\+220/, '+220 ')}</p>
                </div>
              </button>
              {selected && <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0" />}
              <button
                type="button"
                aria-label={`Remove ${d.phone}`}
                onClick={() => { remove.mutate(d.id); if (selected) onSelect(null) }}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-muted"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            {pending && (
              <button type="button" onClick={() => setConfirming(d)} className="text-xs font-semibold text-primary underline">
                Enter the code we texted to this number
              </button>
            )}
            {!pending && !d.can_use && (
              <p className="text-xs text-amber-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Can be used from {formatDateTime(d.usable_from)}
              </p>
            )}
          </div>
        )
      })}

      {confirming && <ConfirmNumber destination={confirming} onDone={() => setConfirming(null)} />}

      {adding ? (
        <AddPayoutNumber
          defaultProvider={defaultProvider}
          defaultPhone={defaultPhone}
          onAdded={(destination) => { setAdding(false); setConfirming(destination) }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="w-full inline-flex items-center justify-center gap-2 border border-dashed rounded-xl py-2.5 text-sm font-medium hover:bg-muted transition-colors"
        >
          <Plus className="w-4 h-4" /> Add payout number
        </button>
      )}
    </div>
  )
}

function AddPayoutNumber({ defaultProvider, defaultPhone, onAdded, onCancel }) {
  const { methods } = usePayoutMethods()
  const add = useAddPayoutDestination()
  const [provider, setProvider] = useState(defaultProvider || '')
  const [phone, setPhone] = useState((defaultPhone || '').replace(/^\+220/, ''))
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const chosen = provider || methods[0]?.id || ''

  function submit() {
    if (phone.trim().length < 7) { setError('Enter a valid phone number'); return }
    if (code.length !== 6) { setError('Enter the 6-digit code we emailed you'); return }
    setError('')
    add.mutate(
      { provider: chosen, phone: `+220${phone.trim()}`, step_up_code: code },
      {
        onSuccess: (res) => onAdded(res?.data?.destination),
        onError: (err) => { setCode(''); setError(errorMessage(err, 'Could not add this number.')) },
      },
    )
  }

  return (
    <div className="border rounded-xl p-4 space-y-4 bg-muted/30">
      <p className="text-sm font-semibold">Add a payout number</p>
      <div className="grid grid-cols-2 gap-2">
        {methods.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setProvider(p.id)}
            className={cn('flex items-center gap-2 p-2.5 rounded-xl border text-left', chosen === p.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50')}
          >
            <span className={cn('w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold', p.color)}>{p.short}</span>
            <span className="text-xs font-semibold">{p.name}</span>
          </button>
        ))}
      </div>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">+220</span>
        <input
          type="tel"
          aria-label="Payout phone number"
          value={phone}
          onChange={(e) => { setPhone(e.target.value); setError('') }}
          placeholder="7XXXXXXX"
          className="w-full pl-14 pr-4 py-2.5 border rounded-xl text-sm bg-background focus:outline-hidden focus:ring-2 focus:ring-ring"
        />
      </div>
      <StepUpCode purpose="payout_destination" value={code} onChange={setCode} />
      <p className="text-xs text-muted-foreground">
        We will text a code to this number to confirm it, and email and text you a notice. It can receive withdrawals 48 hours after you add it.
      </p>
      {error && <p className="text-sm text-destructive flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="flex-1 border rounded-xl py-2 text-sm font-medium hover:bg-muted">Cancel</button>
        <button
          type="button"
          onClick={submit}
          disabled={add.isPending}
          className="flex-1 bg-primary text-primary-foreground font-semibold rounded-xl py-2 text-sm disabled:opacity-60 inline-flex items-center justify-center gap-2"
        >
          {add.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Add number
        </button>
      </div>
    </div>
  )
}

function ConfirmNumber({ destination, onDone }) {
  const confirm = useConfirmPayoutDestination()
  const resend = useResendPayoutDestinationCode()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)

  function submit() {
    if (code.length !== 6) { setError('Enter the 6-digit code'); return }
    setError('')
    confirm.mutate(
      { id: destination.id, code },
      {
        onSuccess: (res) => setDone(res?.data?.destination),
        onError: (err) => { setCode(''); setError(errorMessage(err, 'That code did not work.')) },
      },
    )
  }

  if (done) {
    return (
      <div className="border border-green-200 bg-green-50 text-green-900 rounded-xl p-4 space-y-2 text-sm" role="status">
        <p className="font-semibold flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Number confirmed</p>
        <p>For your security it can receive withdrawals from {formatDateTime(done.usable_from)}.</p>
        <button type="button" onClick={onDone} className="font-semibold underline">Done</button>
      </div>
    )
  }

  return (
    <div className="border rounded-xl p-4 space-y-3 bg-muted/30">
      <p className="text-sm font-semibold">Confirm {destination.phone}</p>
      <p className="text-xs text-muted-foreground">We texted a 6-digit code to that number.</p>
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="Code texted to the payout number"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="w-full px-4 py-2.5 border rounded-xl text-sm bg-background tracking-widest"
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {resend.isError && <p className="text-xs text-destructive">{errorMessage(resend.error, 'Could not resend yet.')}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => resend.mutate(destination.id)} disabled={resend.isPending} className="border rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">
          {resend.isSuccess ? 'Sent again' : 'Resend code'}
        </button>
        <button type="button" onClick={onDone} className="border rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">Later</button>
        <button type="button" onClick={submit} disabled={confirm.isPending} className="flex-1 bg-primary text-primary-foreground font-semibold rounded-xl py-2 text-sm disabled:opacity-60">
          Confirm number
        </button>
      </div>
    </div>
  )
}
