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
}))

let eligibility
vi.mock('@/hooks/usePayments', () => ({
  useRequestPayout: () => ({ mutate: vi.fn(), isPending: false }),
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
