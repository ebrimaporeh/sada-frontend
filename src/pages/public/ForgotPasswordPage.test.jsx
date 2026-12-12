import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

const mutate = vi.fn()

vi.mock('@/hooks/useAuth', () => ({
  useRequestPasswordReset: () => ({ mutate, isPending: false }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...rest }) => <a href={to} {...rest}>{children}</a>,
}))
vi.mock('@/components/custom/AuthShell', () => ({
  AuthShell: ({ children }) => <div>{children}</div>,
}))

import { ForgotPasswordPage } from './ForgotPasswordPage'

function submit(email = 'a@example.com') {
  render(<ForgotPasswordPage />)
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: 'Send Reset Link' }))
}

describe('ForgotPasswordPage', () => {
  beforeEach(() => { mutate.mockReset() })
  afterEach(cleanup)

  it('shows the "If an account exists" confirmation on success', async () => {
    mutate.mockImplementation((_email, { onSuccess }) => onSuccess())
    submit()
    await waitFor(() => expect(screen.getByText(/If an account exists for/)).toBeInTheDocument())
    expect(screen.getByText('a@example.com')).toBeInTheDocument()
  })

  it('shows only a fixed generic message on error, never the server text', async () => {
    mutate.mockImplementation((_email, { onError }) =>
      onError({ response: { data: { message: 'No account with that email: db host pg-internal-7' } } }),
    )
    submit()
    await waitFor(() =>
      expect(screen.getByText('Something went wrong. Please try again in a few minutes.')).toBeInTheDocument(),
    )
    expect(screen.queryByText(/pg-internal-7/)).not.toBeInTheDocument()
    expect(screen.queryByText(/If an account exists for/)).not.toBeInTheDocument()
  })
})
