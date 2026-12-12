import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios from 'axios'
import { apiClient, migrateLegacyTokens, resetCsrfToken } from './client'
import { getSessionUserId, setSession } from './session'

// A JWT-shaped string whose payload decodes to { user_id: 7 }.
const jwtFor = (id) => `h.${btoa(JSON.stringify({ user_id: id }))}.s`

let calls
let respond
const adapter = async (config) => {
  // Snapshot headers: a retry reuses (and mutates) the same config object.
  calls.push({ ...config, headers: { ...config.headers } })
  const res = await respond(config)
  if (res.status >= 400) {
    const err = new Error('fail')
    err.config = config
    err.response = res
    throw err
  }
  return { config, headers: {}, ...res }
}

beforeEach(() => {
  localStorage.clear()
  resetCsrfToken()
  calls = []
  respond = async () => ({ status: 200, data: {} })
  apiClient.defaults.adapter = adapter
  vi.restoreAllMocks()
  vi.spyOn(axios, 'get').mockResolvedValue({ data: { data: { csrfToken: 'csrf-1' } } })
  vi.spyOn(axios, 'post').mockResolvedValue({ data: {} })
  delete navigator.locks
})

describe('apiClient cookies + CSRF', () => {
  it('sends credentials and never an Authorization header, even with legacy tokens present', async () => {
    localStorage.setItem('access_token', 'legacy')
    await apiClient.get('/campaigns/')
    expect(apiClient.defaults.withCredentials).toBe(true)
    expect(calls[0].headers.Authorization).toBeUndefined()
  })

  it('adds X-CSRFToken on unsafe methods only, fetching the token once', async () => {
    await apiClient.get('/a/')
    await apiClient.post('/a/', {})
    await apiClient.delete('/a/')
    expect(calls[0].headers['X-CSRFToken']).toBeUndefined()
    expect(calls[1].headers['X-CSRFToken']).toBe('csrf-1')
    expect(calls[2].headers['X-CSRFToken']).toBe('csrf-1')
    expect(axios.get).toHaveBeenCalledTimes(1)
    expect(axios.get.mock.calls[0][1]).toMatchObject({ withCredentials: true })
  })
})

describe('401 handling', () => {
  it('does not refresh or redirect when nobody is signed in', async () => {
    respond = async () => ({ status: 401, data: {} })
    await expect(apiClient.get('/me/')).rejects.toBeTruthy()
    expect(axios.post).not.toHaveBeenCalled()
  })

  it('refreshes once via the cookie for concurrent 401s, then retries each request', async () => {
    setSession(7)
    let fresh = false
    respond = async () => (fresh ? { status: 200, data: { ok: 1 } } : { status: 401, data: {} })
    axios.post.mockImplementation(async () => {
      fresh = true
      return { data: {} }
    })
    const results = await Promise.all([apiClient.get('/a/'), apiClient.get('/b/'), apiClient.get('/c/')])
    expect(results.map((r) => r.data.ok)).toEqual([1, 1, 1])
    expect(axios.post).toHaveBeenCalledTimes(1)
    const [url, body, opts] = axios.post.mock.calls[0]
    expect(url).toMatch(/\/auth\/refresh\/$/)
    expect(body).toEqual({}) // empty body => API reads the refresh cookie
    expect(opts.withCredentials).toBe(true)
  })

  it('serialises refresh through the Web Lock', async () => {
    setSession(7)
    const request = vi.fn((name, cb) => cb())
    navigator.locks = { request }
    let fresh = false
    respond = async () => (fresh ? { status: 200, data: {} } : { status: 401, data: {} })
    axios.post.mockImplementation(async () => {
      fresh = true
      return { data: {} }
    })
    await apiClient.get('/a/')
    expect(request).toHaveBeenCalledWith('dl-refresh', expect.any(Function))
  })

  it('skips its own refresh when another tab refreshed after the request was sent', async () => {
    setSession(7)
    let fresh = false
    respond = async () => {
      if (fresh) return { status: 200, data: {} }
      // another tab refreshes while this request is in flight
      localStorage.setItem('dl_last_refresh', String(Date.now() + 1000))
      fresh = true
      return { status: 401, data: {} }
    }
    await apiClient.get('/a/')
    expect(axios.post).not.toHaveBeenCalled()
  })

  it('signs out when the refresh is rejected (401)', async () => {
    setSession(7)
    const loc = { href: '/dashboard' }
    vi.spyOn(window, 'location', 'get').mockReturnValue(loc)
    respond = async () => ({ status: 401, data: {} })
    axios.post.mockRejectedValue({ response: { status: 401 } })
    await expect(apiClient.get('/a/')).rejects.toBeTruthy()
    expect(getSessionUserId()).toBeNull()
    expect(loc.href).toBe('/login')
  })

  it.each([[undefined], [503]])('keeps the session when refresh fails with %s', async (status) => {
    setSession(7)
    respond = async () => ({ status: 401, data: {} })
    axios.post.mockRejectedValue(status ? { response: { status } } : new Error('Network Error'))
    await expect(apiClient.get('/a/')).rejects.toBeTruthy()
    expect(getSessionUserId()).toBe('7')
  })
})

describe('CSRF failure', () => {
  it('re-fetches the token and retries once', async () => {
    axios.get
      .mockResolvedValueOnce({ data: { data: { csrfToken: 'old' } } })
      .mockResolvedValueOnce({ data: { data: { csrfToken: 'new' } } })
    let n = 0
    respond = async () =>
      n++ === 0
        ? { status: 403, data: { message: 'CSRF Failed: token missing' } }
        : { status: 200, data: {} }
    await apiClient.post('/a/', {})
    expect(calls[0].headers['X-CSRFToken']).toBe('old')
    expect(calls[1].headers['X-CSRFToken']).toBe('new')
  })
})

describe('migrateLegacyTokens', () => {
  it('exchanges the legacy refresh token once, then deletes both keys', async () => {
    localStorage.setItem('access_token', 'old-access')
    localStorage.setItem('refresh_token', 'old-refresh')
    axios.post.mockResolvedValue({ data: { access: jwtFor(7), refresh: 'new' } })
    await migrateLegacyTokens()
    expect(axios.post).toHaveBeenCalledTimes(1)
    expect(axios.post.mock.calls[0][1]).toEqual({ refresh: 'old-refresh' })
    expect(localStorage.getItem('access_token')).toBeNull()
    expect(localStorage.getItem('refresh_token')).toBeNull()
    expect(getSessionUserId()).toBe('7')
  })

  it('does nothing when there are no legacy tokens', async () => {
    await migrateLegacyTokens()
    expect(axios.post).not.toHaveBeenCalled()
  })

  it('drops a rejected token but keeps it through a network error', async () => {
    localStorage.setItem('refresh_token', 'r')
    axios.post.mockRejectedValue(new Error('Network Error'))
    await migrateLegacyTokens()
    expect(localStorage.getItem('refresh_token')).toBe('r')

    axios.post.mockRejectedValue({ response: { status: 401 } })
    await migrateLegacyTokens()
    expect(localStorage.getItem('refresh_token')).toBeNull()
    expect(getSessionUserId()).toBeNull()
  })
})
