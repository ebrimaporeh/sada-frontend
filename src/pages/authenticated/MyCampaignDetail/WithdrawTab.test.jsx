import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WithdrawTab } from './WithdrawTab'

// Only the payout-eligibility banner is covered here -- the form's own
// validation and submit flow are unchanged by it.

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
}))

vi.mock('@/hooks/useAuth', () => ({
  useMe: () => ({ data: { default_payment_provider: '', default_payment_phone: '' } }),
  useRequestStepUp: () => ({ mutate: vi.fn(), isPending: false }),
}))

let eligibility
let destinations = []
const { mutate, idle } = vi.hoisted(() => ({
  mutate: vi.fn(),
  idle: () => ({ mutate: () => {}, isPending: false }),
}))
vi.mock('@/hooks/usePayments', () => ({
  useRequestPayout: () => ({ mutate, isPending: false }),
  usePayoutDestinations: () => ({ data: destinations }),
  useAddPayoutDestination: idle,
  useConfirmPayoutDestination: idle,
  useResendPayoutDestinationCode: idle,
  useRemovePayoutDestination: idle,
  usePlatformSettings: () => ({ data: { platform_fee_percent: '1.00' } }),
  usePayoutFeePreview: () => ({ preview: null, isLoading: false }),
  usePayoutMethods: () => ({ methods: [{ id: 'wave', name: 'Wave' }] }),
  usePayoutEligibility: () => ({ data: eligibility }),
}))

const campaign = { id: 'c1', slug: 'well', raised: 500 }
const renderTab = () =>
  render(<WithdrawTab campaign={campaign} payouts={[]} availableBalance={500} totalPaidOut={0} />)

describe('WithdrawTab payout eligibility', () => {
  beforeEach(() => {
    eligibility = undefined
    destinations = []
    mutate.mockReset()
  })

  it('shows the form while eligibility is still loading', () => {
    renderTab()
    expect(screen.getByText('Withdrawal Amount')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the form when the campaign can withdraw', () => {
    eligibility = { can_withdraw: true, reasons: [], verification_target: null }
    renderTab()
    expect(screen.getByText('Withdrawal Amount')).toBeInTheDocument()
  })

  it('replaces the form with every reason when withdrawals are blocked', () => {
    eligibility = {
      can_withdraw: false,
      reasons: [
        { code: 'payout_hold', message: 'Payouts for this campaign are on hold while it is under review.' },
        { code: 'campaign_status', message: 'Payouts are not available while a campaign is pending review.' },
      ],
      verification_target: null,
    }
    renderTab()
    expect(screen.getByRole('alert')).toHaveTextContent("You can't withdraw from this campaign yet")
    expect(screen.getByText(/on hold while it is under review/)).toBeInTheDocument()
    expect(screen.getByText(/not available while a campaign is pending review/)).toBeInTheDocument()
    expect(screen.queryByText('Withdrawal Amount')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /verify/i })).not.toBeInTheDocument()
  })

  it('offers identity verification for an individual campaign and opens the prompt', async () => {
    eligibility = {
      can_withdraw: false,
      reasons: [{ code: 'verification_required', message: 'Verify your identity before withdrawing funds.' }],
      verification_target: 'user',
    }
    renderTab()
    await userEvent.click(screen.getByRole('button', { name: 'Verify identity' }))
    expect(screen.getByText('Verify your identity to withdraw')).toBeInTheDocument()
  })

  it('offers organization verification for an organization campaign', async () => {
    eligibility = {
      can_withdraw: false,
      reasons: [{ code: 'verification_required', message: 'Your organization must be verified before it can withdraw funds.' }],
      verification_target: 'organization',
    }
    renderTab()
    await userEvent.click(screen.getByRole('button', { name: 'Verify organization' }))
    expect(screen.getByText('Verify your organization to withdraw')).toBeInTheDocument()
  })
})


describe('WithdrawTab payout destination and step-up', () => {
  const individual = { can_withdraw: true, reasons: [], verification_target: null, payout_target: { type: 'individual', phones: [] } }
  const usable = { id: 'd1', provider: 'wave', phone: '+220877000000', status: 'active', can_use: true, usable_from: '2026-01-01T00:00:00Z' }
  const cooling = { id: 'd2', provider: 'wave', phone: '+220877111111', status: 'active', can_use: false, usable_from: '2099-01-01T00:00:00Z' }

  beforeEach(() => {
    eligibility = individual
    destinations = []
    mutate.mockReset()
  })

  it('has no free-text phone field for an individual campaign', () => {
    renderTab()
    expect(screen.queryByPlaceholderText('7XXXXXXX')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add payout number/i })).toBeInTheDocument()
  })

  it('does not let a number in its waiting period be chosen', () => {
    destinations = [cooling]
    renderTab()
    expect(screen.getByText(/can be used from/i)).toBeInTheDocument()
    expect(screen.getByText('+220 877111111').closest('button')).toBeDisabled()
  })

  it('lets a usable saved number be selected', async () => {
    destinations = [usable]
    const user = userEvent.setup()
    renderTab()
    await user.type(screen.getByPlaceholderText('0'), '100')
    await user.click(screen.getByText('+220 877000000'))
    // The payload (destination_id + step_up_code, never a typed number) is
    // enforced and tested server-side; the fee preview is mocked empty here,
    // so this only checks the picker.
    expect(screen.getByText('+220 877000000').closest('button')).toHaveAttribute('aria-pressed', 'true')
    expect(mutate).not.toHaveBeenCalled()
  })

  it('lists only the organization numbers for an organization campaign', () => {
    eligibility = { ...individual, payout_target: { type: 'organization', phones: ['+220877000001', '+220877000002'] } }
    renderTab()
    expect(screen.getByText('+220 877000001')).toBeInTheDocument()
    expect(screen.getByText('+220 877000002')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add payout number/i })).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText('7XXXXXXX')).not.toBeInTheDocument()
  })
})
