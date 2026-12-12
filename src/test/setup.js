import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Unmounts everything RTL rendered after each test -- without this, DOM
// nodes (and any timers/listeners a component set up) leak into the next
// test instead of a clean slate.
afterEach(() => {
  cleanup()
})

// Newer Node versions define a global `localStorage` that is unusable unless
// started with --localstorage-file, and it shadows jsdom's. Fall back to a
// plain in-memory Storage so tests can exercise localStorage-backed code.
if (typeof globalThis.localStorage?.getItem !== 'function') {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => (data.has(String(k)) ? data.get(String(k)) : null),
      setItem: (k, v) => void data.set(String(k), String(v)),
      removeItem: (k) => void data.delete(String(k)),
      clear: () => data.clear(),
    },
  })
}
