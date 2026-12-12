import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/api/queryKeys'
import { paymentApi } from '@/api/paymentApi'
import { PAYMENT_METHODS, QUERY_STALE_TIME } from '@/constants'

// Which gateways are actually enabled right now (PAYMENT_GATEWAYS settings
// on the backend) - the donate/withdraw forms build their provider picker
// from this instead of trusting a frontend constant to stay in sync.
export function useGateways() {
  const query = useQuery({
    queryKey: queryKeys.payments.gateways(),
    queryFn: () => paymentApi.getGateways(),
    select: (res) => res?.data?.gateways ?? [],
    staleTime: QUERY_STALE_TIME.LONG,
  })
  return { gateways: query.data ?? [], isLoading: query.isLoading }
}

function useEligibleMethods(methodsKey) {
  const { gateways, isLoading } = useGateways()
  const methods = PAYMENT_METHODS
    .filter((method) => {
      const gateway = gateways.find((g) => g.code === method.gateway)
      return Boolean(gateway) && gateway[methodsKey].includes(method.id)
    })
    // Admin-configurable per-gateway donation min/max (PlatformSettings) --
    // carried onto the method so a donation form can validate against the
    // real, current limit instead of a hardcoded frontend constant. Not
    // meaningful for payout methods, but harmless to carry through.
    .map((method) => {
      const gateway = gateways.find((g) => g.code === method.gateway)
      return {
        ...method,
        minDonationAmount: Number(gateway?.min_donation_amount ?? 0) || undefined,
        maxDonationAmount: Number(gateway?.max_donation_amount ?? 0) || undefined,
      }
    })
  return { methods, isLoading }
}

// e.g. wave + aps (modempay) and card (stripe, once enabled) for donations.
export function useDonationMethods() {
  return useEligibleMethods('donation_methods')
}

// Payouts stay modempay-only (wave) until another gateway adds payout
// support - this just reflects whatever the backend actually allows.
export function usePayoutMethods() {
  return useEligibleMethods('payout_methods')
}

export function useCampaignPayouts(slug) {
  return useQuery({
    queryKey: queryKeys.payments.payouts(slug),
    queryFn: () => paymentApi.getCampaignPayouts(slug),
    select: (res) => res?.data?.payouts ?? [],
    enabled: Boolean(slug),
  })
}

export function useAdminCampaignPayouts(campaignId) {
  return useQuery({
    queryKey: queryKeys.payments.adminCampaignPayouts(campaignId),
    queryFn: () => paymentApi.getAdminCampaignPayouts(campaignId),
    select: (res) => res?.data?.payouts ?? [],
    enabled: Boolean(campaignId),
  })
}

export function useAdminOwnerPayouts(ownerId) {
  return useQuery({
    queryKey: queryKeys.payments.adminOwnerPayouts(ownerId),
    queryFn: () => paymentApi.getAdminOwnerPayouts(ownerId),
    select: (res) => res?.data?.payouts ?? [],
    enabled: Boolean(ownerId),
  })
}

// Why this campaign can't pay out right now (status, an admin hold, owner or
// organization not yet verified). The server re-checks all of it on submit;
// this is only so the withdrawal screen can say so before the form is filled in.
export function usePayoutEligibility(campaignId, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.payments.payoutEligibility(campaignId),
    queryFn: () => paymentApi.getPayoutEligibility(campaignId),
    select: (res) => res?.data ?? { can_withdraw: true, reasons: [], verification_target: null },
    enabled: Boolean(campaignId) && enabled,
  })
}

export function usePayoutDestinations() {
  return useQuery({
    queryKey: queryKeys.payments.payoutDestinations(),
    queryFn: () => paymentApi.getPayoutDestinations(),
    select: (res) => res?.data?.destinations ?? [],
  })
}

function useDestinationMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.payments.payoutDestinations() }),
  })
}

export function useAddPayoutDestination() {
  return useDestinationMutation((data) => paymentApi.addPayoutDestination(data))
}

export function useConfirmPayoutDestination() {
  return useDestinationMutation(({ id, code }) => paymentApi.confirmPayoutDestination(id, code))
}

export function useResendPayoutDestinationCode() {
  return useMutation({ mutationFn: (id) => paymentApi.resendPayoutDestinationCode(id) })
}

export function useRemovePayoutDestination() {
  return useDestinationMutation((id) => paymentApi.removePayoutDestination(id))
}

export function useRequestPayout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data) => paymentApi.requestPayout(data),
    onSuccess: (_, { slug }) => {
      if (slug) queryClient.invalidateQueries({ queryKey: queryKeys.payments.payouts(slug) })
      queryClient.invalidateQueries({ queryKey: queryKeys.campaigns.mine() })
      queryClient.invalidateQueries({ queryKey: ['payments', 'payout-eligibility'] })
    },
  })
}

export function usePlatformSettings() {
  return useQuery({
    queryKey: queryKeys.payments.settings(),
    queryFn: () => paymentApi.getPlatformSettings(),
    select: (res) => res?.data ?? { platform_fee_percent: '1.00' },
  })
}

// Debounced so typing a withdrawal amount doesn't fire a request (and a real
// ModemPay fee-check call) on every keystroke.
export function usePayoutFeePreview(amount, provider) {
  const [debouncedAmount, setDebouncedAmount] = useState(amount)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedAmount(amount), 400)
    return () => clearTimeout(timer)
  }, [amount])

  const query = useQuery({
    queryKey: queryKeys.payments.feePreview(debouncedAmount, provider),
    queryFn: () => paymentApi.previewPayoutFee({ amount: debouncedAmount, provider }),
    select: (res) => res?.data ?? null,
    enabled: Boolean(debouncedAmount) && debouncedAmount > 0 && Boolean(provider),
    retry: false,
    staleTime: 1000 * 10,
  })

  return {
    preview: query.data ?? null,
    isLoading: query.isLoading || debouncedAmount !== amount,
    isError: query.isError,
  }
}

export function useUpdatePlatformSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data) => paymentApi.updatePlatformSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.payments.settings() })
    },
  })
}
