import React from 'react'
import ReactDOM from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { router } from '@/routes/rootRoute'
import { queryClient, migrateLegacyTokens } from '@/api/client'
import '@/index.css'

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

// Trade any pre-cookie localStorage tokens for cookies before the first route
// guard runs, so existing sessions survive the switch.
migrateLegacyTokens().finally(() => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={googleClientId}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        {/* <ReactQueryDevtools initialIsOpen={false} /> */}
      </QueryClientProvider>
    </GoogleOAuthProvider>
  </React.StrictMode>,
))
