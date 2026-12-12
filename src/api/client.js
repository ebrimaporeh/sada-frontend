import axios from 'axios'
import { QueryClient } from '@tanstack/react-query'
import { queryKeys } from './queryKeys'
import {
  LEGACY_ACCESS_KEY,
  LEGACY_REFRESH_KEY,
  SESSION_KEY,
  clearSession,
  decodeJwtUserId,
  getSessionUserId,
  hasSession,
  setSession,
} from './session'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,  // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

// Vite replaces import.meta.env.VITE_* with a literal string at build time
// (npm run build), not at runtime -- editing this var in Vercel's dashboard
// has no effect on an already-built deployment until a fresh build actually
// runs (push a commit, or Redeploy with build cache off).
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1'

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

// ─── CSRF ───────────────────────────────────────────────────────────────────
//
// Auth lives in HttpOnly cookies, so unsafe requests need a CSRF token. The
// API host's cookies are unreadable from here; GET /auth/csrf/ returns the
// token in the body. It is kept in memory only.

const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete'])
let csrfPromise = null

function fetchCsrfToken({ force = false } = {}) {
  if (force || !csrfPromise) {
    csrfPromise = axios
      .get(`${BASE_URL}/auth/csrf/`, { withCredentials: true })
      .then((res) => res.data.data.csrfToken)
      .catch((err) => {
        csrfPromise = null // don't cache a failure
        throw err
      })
  }
  return csrfPromise
}

export function resetCsrfToken() {
  csrfPromise = null
}

function isCsrfFailure(error) {
  return (
    error.response?.status === 403 &&
    /csrf/i.test(JSON.stringify(error.response.data ?? ''))
  )
}

// ─── Request interceptor ────────────────────────────────────────────────────

apiClient.interceptors.request.use(async (config) => {
  config._sentAt = Date.now()
  if (UNSAFE_METHODS.has((config.method || 'get').toLowerCase())) {
    config.headers['X-CSRFToken'] = await fetchCsrfToken()
  }
  return config
})

// ─── Refresh ────────────────────────────────────────────────────────────────

const REFRESH_LOCK = 'dl-refresh'
const LAST_REFRESH_KEY = 'dl_last_refresh'

// An empty body makes the API read the refresh cookie; a { refresh } body is
// the bearer-mode path, used only to trade a legacy localStorage token for
// cookies (see migrateLegacyTokens).
async function postRefresh(body = {}) {
  return axios.post(`${BASE_URL}/auth/refresh/`, body, {
    withCredentials: true,
    headers: { 'X-CSRFToken': await fetchCsrfToken() },
  })
}

// Cookies are shared by every tab and refresh tokens rotate, so two tabs
// refreshing at once would present a just-blacklisted token. The Web Lock
// serialises refreshes across tabs; a tab that waited on the lock skips its
// own refresh if another tab completed one after this request was sent.
let inFlightRefresh = null

function refreshSession(requestSentAt) {
  if (!inFlightRefresh) {
    const run = async () => {
      if (Number(localStorage.getItem(LAST_REFRESH_KEY)) > requestSentAt) return
      await postRefresh()
      localStorage.setItem(LAST_REFRESH_KEY, String(Date.now()))
    }
    const locked = navigator.locks
      ? navigator.locks.request(REFRESH_LOCK, run)
      : run()
    inFlightRefresh = locked.finally(() => {
      inFlightRefresh = null
    })
  }
  return inFlightRefresh
}

// ─── Response interceptor ───────────────────────────────────────────────────

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    if (!originalRequest) return Promise.reject(error)

    // Stale CSRF token (cookie rotated or cleared): fetch a new one, retry once.
    if (isCsrfFailure(error) && !originalRequest._csrfRetry) {
      originalRequest._csrfRetry = true
      originalRequest.headers['X-CSRFToken'] = await fetchCsrfToken({ force: true })
      return apiClient(originalRequest)
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      // No session marker means the user was never signed in - let the error
      // propagate so React Query can handle it without redirecting.
      if (!hasSession()) return Promise.reject(error)

      originalRequest._retry = true
      try {
        await refreshSession(originalRequest._sentAt ?? Date.now())
      } catch (refreshError) {
        // Only a rejected refresh token means "signed out". A network error
        // or 5xx leaves the session alone so a blip doesn't log anyone out.
        const status = refreshError.response?.status
        if (status === 400 || status === 401) _clearAuthAndRedirect()
        return Promise.reject(refreshError)
      }
      return apiClient(originalRequest)
    }

    return Promise.reject(error)
  },
)

function _clearAuthAndRedirect() {
  clearSession()
  window.location.href = '/login'
}

// ─── Legacy localStorage tokens ─────────────────────────────────────────────
//
// Before cookie auth, tokens lived in localStorage. If a browser still has
// them, trade the refresh token once for cookies (bearer-mode refresh), then
// delete both keys. Run before the app renders.

export async function migrateLegacyTokens() {
  const legacyRefresh = localStorage.getItem(LEGACY_REFRESH_KEY)
  if (!legacyRefresh) {
    localStorage.removeItem(LEGACY_ACCESS_KEY)
    return
  }
  try {
    const { data } = await postRefresh({ refresh: legacyRefresh })
    setSession(decodeJwtUserId(data.access))
  } catch (err) {
    const status = err.response?.status
    // Keep the tokens through a network error/5xx so the next load can retry;
    // a rejected token is dead and is dropped.
    if (status !== 400 && status !== 401) return
  }
  localStorage.removeItem(LEGACY_ACCESS_KEY)
  localStorage.removeItem(LEGACY_REFRESH_KEY)
}

// ─── Cross-tab identity guard ───────────────────────────────────────────────
//
// Cookies are shared by every tab, but this tab's React Query cache is not
// namespaced per user. If another tab logs out, or signs in as a different
// account, this tab must not keep rendering (or refilling its cache with)
// the wrong identity. The session marker (user id) in localStorage changes
// in that case, and the `storage` event fires in every *other* tab.

window.addEventListener('storage', (event) => {
  if (event.key !== SESSION_KEY) return

  const incomingUserId = getSessionUserId()
  if (!incomingUserId) {
    queryClient.clear()
    window.location.href = '/login'
    return
  }

  const cachedUser = queryClient.getQueryData(queryKeys.auth.me())
  if (cachedUser && String(cachedUser.id) !== String(incomingUserId)) {
    queryClient.clear()
    window.location.reload()
  }
})
