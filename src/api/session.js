// Non-secret "I am signed in as user N" marker.
//
// The real credentials are HttpOnly cookies that JS cannot read, so the SPA
// needs its own cheap signal for "is anyone logged in" (route guards, the
// `enabled` flag on useMe, the 401 handler). This holds only the user id --
// never a token -- and is also what other tabs watch to follow a logout or
// an account switch (see the `storage` listener in client.js).

export const SESSION_KEY = 'dl_session'

export const LEGACY_ACCESS_KEY = 'access_token'
export const LEGACY_REFRESH_KEY = 'refresh_token'

export function getSessionUserId() {
  return localStorage.getItem(SESSION_KEY)
}

export function hasSession() {
  return Boolean(getSessionUserId())
}

export function setSession(userId) {
  if (userId != null) localStorage.setItem(SESSION_KEY, String(userId))
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}

export function decodeJwtUserId(token) {
  try {
    const payload = token.split('.')[1]
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    return JSON.parse(atob(padded)).user_id ?? null
  } catch {
    return null
  }
}
