import { useState, useEffect, useMemo } from 'react'
import { Banknote, Smartphone, CheckCircle2, AlertCircle, Lock, Loader2, ShieldAlert } from 'lucide-react'
import { useRequestPayout, usePlatformSettings, usePayoutFeePreview, usePayoutMethods, usePayoutEligibility, usePayoutDestinations } from '@/hooks/usePayments'
import { PayoutDestinationPicker } from './PayoutDestinations'
import { StepUpCode } from './StepUpCode'
import { VerifyPromptModal } from '@/components/custom/VerifyPromptModal'
import { useMe } from '@/hooks/useAuth'
import { PAYMENT_METHODS } from '@/constants'
import { formatGMD, formatDateTime } from '@/utils/formatters'
import { cn } from '@/utils/cn'

export function WithdrawTab({ campaign, payouts, availableBalance, totalPaidOut }) {
  const { data: me } = useMe()
  const requestPayout = useRequestPayout()
  const { data: eligibility } = usePayoutEligibility(campaign.id)
  const [showVerify, setShowVerify] = useState(false)
  // Only shown once the server has said no -- while it loads, or if the check
  // itself fails, the form stays usable and request_payout enforces the same rules.
  const blocked = eligibility && !eligibility.can_withdraw
  const needsVerification = eligibility?.reasons?.some((r) => r.code === 'verification_required')
  const verifyForOrganization = eligibility?.verification_target === 'organization'
  const { data: platformSettings } = usePlatformSettings()
  const feePercent = Number(platformSettings?.platform_fee_percent ?? 1)
  // Which networks payouts can actually go to right now, per the backend -
  // wave-only today, but this stops assuming that instead of hardcoding it.
  const { methods: PAYOUT_METHODS } = usePayoutMethods()

  // Where the money may go is decided by the server, not typed here:
  // organization campaigns -> one of the organization's own numbers;
  // individual campaigns -> one of the owner's saved, confirmed, past-the-
  // 48-hour-wait payout numbers.
  const isOrg = eligibility?.payout_target?.type === 'organization'
  const orgPhones = useMemo(() => eligibility?.payout_target?.phones ?? [], [eligibility])
  const { data: destinations = [] } = usePayoutDestinations()

  const [amount, setAmount] = useState('')
  const [provider, setProvider] = useState('')
  const [destination, setDestination] = useState(null)
  const [orgPhone, setOrgPhone] = useState('')
  const [stepUpCode, setStepUpCode] = useState('')
  const [step, setStep] = useState('form') // form | confirm | processing | done
  const [error, setError] = useState('')
  const [failedNotes, setFailedNotes] = useState('')

  // Organization payouts still pick a network; individuals' network comes
  // with the saved number.
  useEffect(() => {
    if (isOrg && !provider && PAYOUT_METHODS.length > 0) setProvider(PAYOUT_METHODS[0].id)
  }, [isOrg, provider, PAYOUT_METHODS])
  useEffect(() => {
    if (isOrg && !orgPhone && orgPhones.length === 1) setOrgPhone(orgPhones[0])
  }, [isOrg, orgPhone, orgPhones])

  const defaultProvider = me?.default_payment_provider || ''
  const defaultPhone = me?.default_payment_phone || ''

  const numAmount = Number(amount)
  const activeProvider = isOrg ? provider : destination?.provider || ''
  const activePhone = (isOrg ? orgPhone : destination?.phone || '').replace(/^\+220/, '')
  const activeProviderMeta = PAYMENT_METHODS.find((p) => p.id === activeProvider)

  const { preview, isLoading: feeLoading } = usePayoutFeePreview(numAmount, activeProvider)
  const platformFee = preview ? Number(preview.platform_fee) : 0
  const providerFee = preview ? Number(preview.provider_fee) : 0
  const youReceive = preview ? Number(preview.net_amount) : 0

  function validate() {
    if (!numAmount || numAmount < 50) { setError('Minimum withdrawal is D 50'); return false }
    if (numAmount > availableBalance) { setError(`Maximum available is ${formatGMD(availableBalance)}`); return false }
    if (!activePhone) { setError(isOrg ? 'Choose one of the organization\'s numbers' : 'Choose a saved payout number'); return false }
    if (feeLoading || !preview) { setError('Still calculating fees - please wait a moment.'); return false }
    setError('')
    return true
  }

  function handleConfirm() {
    if (!validate()) return
    setStep('confirm')
  }

  function handleSubmit() {
    if (stepUpCode.length !== 6) { setError('Enter the 6-digit verification code we emailed you'); return }
    setError('')
    setFailedNotes('')
    setStep('processing')
    requestPayout.mutate(
      {
        campaign_id: campaign.id,
        slug: campaign.slug,
        amount: numAmount,
        step_up_code: stepUpCode,
        ...(isOrg
          ? { provider: activeProvider, phone: `+220${activePhone}` }
          : { destination_id: destination.id }),
      },
      {
        onSuccess: (res) => {
          setStepUpCode('') // single-use, spent whatever the outcome
          // The API always returns 201 with a Payout row -- ModemPay
          // rejections (e.g. amount over its transfer limit) surface as a
          // FAILED payout in the response body, not an HTTP error. Without
          // checking this, a rejected withdrawal showed the same "Initiated!"
          // screen as a real one, with the actual reason sitting unread in
          // payout.notes.
          const payout = res?.data?.payout
          if (payout?.status === 'failed') {
            setFailedNotes(payout.notes || 'The payment provider could not process this withdrawal.')
            setStep('confirm')
            return
          }
          setStep('done')
        },
        onError: (err) => {
          // The code is single-use whatever the outcome -- a retry needs a new one.
          setStepUpCode('')
          setError(err?.response?.data?.message || 'Withdrawal request failed. Please try again.')
          setStep('confirm')
        },
      },
    )
  }

  if (step === 'done') {
    return (
      <div className="text-center py-16 space-y-5">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-primary" />
        </div>
        <div>
          <h3 className="text-xl font-bold">Withdrawal Initiated!</h3>
          <p className="text-muted-foreground text-sm mt-1">
            {formatGMD(numAmount)} will arrive on your {activeProviderMeta?.name} account within 10 minutes.
          </p>
        </div>
        <button
          onClick={() => { setStep('form'); setAmount('') }}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-5 py-2.5 rounded-xl hover:bg-primary/90 transition-colors text-sm"
        >
          Make Another Withdrawal
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Balance banner - full width */}
      <div className="border rounded-2xl bg-card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold mb-1">Available Balance</p>
            <p className="text-4xl font-extrabold text-primary">{formatGMD(availableBalance)}</p>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
            <Banknote className="w-7 h-7 text-primary" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4 border-t pt-4 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Total Raised</p>
            <p className="font-semibold">{formatGMD(campaign.raised)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Withdrawn</p>
            <p className="font-semibold">{formatGMD(totalPaidOut)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Pending</p>
            <p className="font-semibold">{formatGMD(Math.max(0, campaign.raised - totalPaidOut - availableBalance))}</p>
          </div>
        </div>
      </div>

      {availableBalance === 0 ? (
        <div className="border rounded-2xl p-12 text-center space-y-2 bg-card">
          <Banknote className="w-10 h-10 mx-auto text-muted-foreground" />
          <p className="font-semibold">No funds available</p>
          <p className="text-sm text-muted-foreground">All raised funds have been withdrawn.</p>
        </div>
      ) : blocked ? (
        <div className="border border-amber-200 bg-amber-50 text-amber-900 rounded-2xl p-6 space-y-3" role="alert">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-semibold">You can't withdraw from this campaign yet</p>
              <ul className="text-sm space-y-1 list-disc pl-4">
                {eligibility.reasons.map((r) => <li key={r.code}>{r.message}</li>)}
              </ul>
            </div>
          </div>
          {needsVerification && (
            <button
              type="button"
              onClick={() => setShowVerify(true)}
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2 rounded-xl hover:bg-primary/90 transition-colors text-sm"
            >
              {verifyForOrganization ? 'Verify organization' : 'Verify identity'}
            </button>
          )}
        </div>
      ) : step === 'form' ? (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left: amount */}
          <div className="border rounded-2xl bg-card p-5 space-y-5">
            <h3 className="font-semibold border-b pb-3">Withdrawal Amount</h3>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Amount (GMD)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-muted-foreground">D</span>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => { setAmount(e.target.value); setError('') }}
                  placeholder="0"
                  min="50"
                  max={availableBalance}
                  className="w-full pl-8 pr-4 py-3 border rounded-xl bg-background focus:outline-hidden focus:ring-2 focus:ring-ring text-2xl font-bold"
                />
              </div>
              <div className="flex gap-2 flex-wrap">
                {[availableBalance, Math.floor(availableBalance / 2), Math.floor(availableBalance / 4)]
                  .filter((v, i, arr) => v > 0 && arr.indexOf(v) === i)
                  .slice(0, 3)
                  .map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setAmount(String(v))}
                      className="text-xs px-3 py-1.5 border rounded-lg hover:bg-accent transition-colors font-medium"
                    >
                      {v === availableBalance ? 'Full amount' : formatGMD(v)}
                    </button>
                  ))}
              </div>
            </div>

            {numAmount > 0 && (
              <div className="bg-muted/50 rounded-xl p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Withdrawal amount</span>
                  <span className="font-medium">{formatGMD(numAmount)}</span>
                </div>
                {feeLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculating fees…
                  </div>
                ) : preview ? (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Platform fee ({feePercent}%)</span>
                      <span className="font-medium">- {formatGMD(platformFee)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">{activeProviderMeta?.name || 'Network'} transfer fee</span>
                      <span className="font-medium">- {formatGMD(providerFee)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-base border-t pt-2">
                      <span>You receive</span>
                      <span className="text-primary">{formatGMD(youReceive)}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-destructive">Could not calculate fees. Try a different amount.</p>
                )}
              </div>
            )}
          </div>

          {/* Right: payment method */}
          <div className="border rounded-2xl bg-card p-5 space-y-5">
            <h3 className="font-semibold border-b pb-3">Receive To</h3>

            {isOrg ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Network</label>
                  <div className="grid grid-cols-2 gap-2">
                    {PAYOUT_METHODS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setProvider(p.id)}
                        className={cn(
                          'flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors',
                          provider === p.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                        )}
                      >
                        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0', p.color)}>
                          {p.short}
                        </div>
                        <p className="text-xs font-semibold">{p.name}</p>
                        {provider === p.id && <CheckCircle2 className="w-4 h-4 text-primary ml-auto flex-shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4" /> Organization number
                  </label>
                  {orgPhones.length === 0 ? (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      This organization has no phone number on file. Add one in the organization's settings before withdrawing.
                    </p>
                  ) : orgPhones.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => { setOrgPhone(n); setError('') }}
                      className={cn(
                        'w-full flex items-center justify-between p-3 rounded-xl border-2 text-sm text-left transition-colors',
                        orgPhone === n ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                      )}
                    >
                      <span className="font-medium">{n.replace(/^\+220/, '+220 ')}</span>
                      {orgPhone === n && <CheckCircle2 className="w-5 h-5 text-primary" />}
                    </button>
                  ))}
                  <p className="text-xs text-muted-foreground">Withdrawals can only go to the organization's registered numbers.</p>
                </div>
              </div>
            ) : (
              <PayoutDestinationPicker
                destinations={destinations}
                selectedId={destination?.id}
                onSelect={(d) => { setDestination(d); setError('') }}
                defaultProvider={defaultProvider}
                defaultPhone={defaultPhone}
              />
            )}

            {error && (
              <p className="text-sm text-destructive flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleConfirm}
              disabled={numAmount > 0 && (feeLoading || !preview)}
              className="w-full bg-primary text-primary-foreground font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 text-sm disabled:opacity-60"
            >
              <Banknote className="w-5 h-5" /> Continue to Confirm
            </button>
          </div>
        </div>
      ) : step === 'confirm' ? (
        <div className="border rounded-2xl bg-card p-5 space-y-5 max-w-md">
          <h3 className="font-semibold">Confirm Withdrawal</h3>

          <div className="border rounded-xl divide-y">
            {[
              ['Amount', formatGMD(numAmount)],
              [`Platform fee (${feePercent}%)`, `- ${formatGMD(platformFee)}`],
              [`${activeProviderMeta?.name || 'Network'} transfer fee`, `- ${formatGMD(providerFee)}`],
              ['You receive', formatGMD(youReceive)],
              ['Provider', activeProviderMeta?.name],
              ['Phone', `+220 ${activePhone}`],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between px-4 py-3 text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className={cn('font-semibold', label === 'You receive' && 'text-primary text-base')}>{value}</span>
              </div>
            ))}
          </div>

          <StepUpCode purpose="payout" value={stepUpCode} onChange={setStepUpCode} />

          {failedNotes ? (
            <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 flex gap-2 text-xs text-destructive">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span><span className="font-semibold">Withdrawal failed:</span> {failedNotes}</span>
            </div>
          ) : (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex gap-2 text-xs text-blue-800">
              <Smartphone className="w-4 h-4 flex-shrink-0 mt-0.5" />
              After confirming, funds will be sent to +220 {activePhone} within 10 minutes.
            </div>
          )}

          {error && (
            <p className="text-sm text-destructive flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" /> {error}
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => { setFailedNotes(''); setStep('form') }}
              className="flex-1 border rounded-xl py-2.5 text-sm font-medium hover:bg-muted transition-colors"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="flex-1 bg-primary text-primary-foreground font-bold py-2.5 rounded-xl hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 text-sm"
            >
              <Lock className="w-4 h-4" /> {failedNotes ? 'Try Again' : 'Confirm Withdrawal'}
            </button>
          </div>
        </div>
      ) : (
        <div className="border rounded-2xl bg-card p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full border-4 border-primary/30 border-t-primary animate-spin mx-auto" />
          <p className="font-semibold">Processing withdrawal…</p>
          <p className="text-sm text-muted-foreground">Please wait while we initiate your payout.</p>
        </div>
      )}

      {payouts.length > 0 && (
        <div className="border rounded-2xl bg-card overflow-hidden">
          <div className="px-5 py-4 border-b">
            <h3 className="font-semibold">Withdrawal History</h3>
          </div>
          <div className="divide-y">
            {payouts.map((p) => {
              const provMeta = PAYMENT_METHODS.find((m) => m.id === p.provider)
              return (
                <div key={p.id} className="flex items-center justify-between px-5 py-4 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {provMeta && (
                      <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold flex-shrink-0', provMeta.color)}>
                        {provMeta.short}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">{formatGMD(p.amount)}</p>
                      <p className="text-xs text-muted-foreground">{provMeta?.name || p.provider} · +220 {p.phone?.replace(/^\+220/, '')}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{formatDateTime(p.completed_at || p.requested_at)}</p>
                      {p.status === 'failed' && p.notes && (
                        <p className="text-xs text-destructive mt-0.5">{p.notes}</p>
                      )}
                    </div>
                  </div>
                  <span className={cn(
                    'text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 capitalize',
                    p.status === 'completed' ? 'bg-green-100 text-green-700' :
                    p.status === 'processing' ? 'bg-blue-100 text-blue-700' :
                    p.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700',
                  )}>
                    {p.status}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <VerifyPromptModal
        isOpen={showVerify}
        onClose={() => setShowVerify(false)}
        title={verifyForOrganization ? 'Verify your organization to withdraw' : 'Verify your identity to withdraw'}
        description={verifyForOrganization
          ? "Withdrawals from organization campaigns need the organization's verification to be approved. Open the organization's Verification page to submit or check it."
          : 'Withdrawals need an approved ID verification. It takes a few minutes to submit and is reviewed by our team.'}
      />
    </div>
  )
}
