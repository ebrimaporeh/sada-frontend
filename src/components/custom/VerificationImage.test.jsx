import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VerificationImage } from './VerificationImage'

describe('VerificationImage', () => {
  it('renders the image', () => {
    render(<VerificationImage src="https://x/a.jpg?sig=1" alt="ID front" />)
    expect(screen.getByAltText('ID front')).toHaveAttribute('src', 'https://x/a.jpg?sig=1')
  })

  it('asks for fresh links once when the image fails, and shows a fallback', () => {
    const onExpired = vi.fn()
    render(<VerificationImage src="https://x/a.jpg?sig=1" alt="ID front" onExpired={onExpired} />)
    fireEvent.error(screen.getByAltText('ID front'))
    expect(onExpired).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('expired')
  })

  it('shows the image again once a new signed link arrives', () => {
    const { rerender } = render(<VerificationImage src="https://x/a.jpg?sig=1" alt="ID front" onExpired={() => {}} />)
    fireEvent.error(screen.getByAltText('ID front'))
    rerender(<VerificationImage src="https://x/a.jpg?sig=2" alt="ID front" onExpired={() => {}} />)
    expect(screen.getByAltText('ID front')).toHaveAttribute('src', 'https://x/a.jpg?sig=2')
  })

  it('does not loop: a link that fails again only shows the fallback with a manual reload', () => {
    const onExpired = vi.fn()
    render(<VerificationImage src="https://x/a.jpg?sig=1" alt="ID front" onExpired={onExpired} />)
    fireEvent.error(screen.getByAltText('ID front'))
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(onExpired).toHaveBeenCalledTimes(2)
  })

  it('renders nothing without a src', () => {
    const { container } = render(<VerificationImage src={null} alt="x" />)
    expect(container).toBeEmptyDOMElement()
  })
})
