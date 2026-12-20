import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ClerkProvider } from '@clerk/react'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || "pk_test_Y3JlYXRpdmUtbWlkZ2UtNzE0NC5jbGVyay5hY2NvdW50cy5kZXYk";
const APP_BASE_URL = typeof window !== 'undefined' && /^\/mentor(\/|$)/i.test(window.location.pathname) ? '/mentor/' : '/';

if (
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('stormforge.industries') &&
  String(PUBLISHABLE_KEY).startsWith('pk_test_')
) {
  console.warn('[GLNZ Mentor] Running on production domain with a Clerk development key (pk_test_...). Rebuild client with VITE_CLERK_PUBLISHABLE_KEY=pk_live_... for public launch.');
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      afterSignOutUrl={APP_BASE_URL}
      signInFallbackRedirectUrl={APP_BASE_URL}
      signUpFallbackRedirectUrl={APP_BASE_URL}
      appearance={{
        variables: {
          colorPrimary: '#40070c',
          colorBackground: '#ffffff',
          colorText: '#260407',
          colorTextSecondary: '#643236',
          colorInputBackground: '#ffffff',
          colorInputText: '#260407',
          borderRadius: '0.75rem',
        },
      }}
    >
      <App />
    </ClerkProvider>
  </StrictMode>,
)
