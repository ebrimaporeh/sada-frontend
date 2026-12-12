import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const refetch = vi.fn()

vi.mock('@/hooks/useUsers', () => ({
  useOrganizationVerificationHistory: () => ({
    isLoading: false,
    refetch,
    data: {
      status: 'pending',
      registration_number: 'REG-1',
      registration_document: 'https://x/cert.jpg?sig=1',
      organization_photo: 'https://x/photo.jpg?sig=1',
    },
  }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...rest }) => <a href={to} {...rest}>{children}</a>,
}))

import { VerificationTab } from './VerificationTab'

describe('Organization VerificationTab documents', () => {
  beforeEach(() => { refetch.mockReset() })
  afterEach(cleanup)

  it('refetches signed links when a document fails to load, then offers a reload instead of looping', () => {
    render(<VerificationTab organization={{ id: 'org-1' }} />)
    fireEvent.error(screen.getByAltText('Registration Certificate'))
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('expired')

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(refetch).toHaveBeenCalledTimes(2)
  })
})
