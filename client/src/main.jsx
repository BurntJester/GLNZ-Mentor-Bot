import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ClerkProvider } from '@clerk/react'

const PUBLISHABLE_KEY = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '').trim();
const APP_BASE_URL = typeof window !== 'undefined' && /^\/mentor(\/|$)/i.test(window.location.pathname) ? '/mentor/' : '/';

if (
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('stormforge.industries') &&
  PUBLISHABLE_KEY.startsWith('pk_test_')
) {
  console.warn('[GLNZ Mentor] Running on production domain with a Clerk development key (pk_test_...). Rebuild client with VITE_CLERK_PUBLISHABLE_KEY=pk_live_... for public launch.');
}

const root = createRoot(document.getElementById('root'));

if (!PUBLISHABLE_KEY) {
  console.error('[Freemason Mentor] Missing VITE_CLERK_PUBLISHABLE_KEY. Set it in client/.env (dev) or client/.env.production (prod) before building.');
  root.render(
    <StrictMode>
      <div className="min-h-screen w-full flex items-center justify-center bg-neutral-950 text-neutral-100 p-6">
        <div className="max-w-md w-full bg-neutral-900 border border-rose-500/50 rounded-2xl p-6 text-center space-y-3 shadow-2xl">
          <div className="w-11 h-11 mx-auto rounded-xl bg-rose-950/70 border border-rose-400/50 flex items-center justify-center text-rose-200 font-black text-lg">
            !
          </div>
          <h1 className="text-base font-bold uppercase tracking-wider text-rose-200">
            Authentication Not Configured
          </h1>
          <p className="text-xs text-neutral-300 leading-relaxed">
            This build is missing <code className="px-1.5 py-0.5 rounded bg-neutral-950 border border-neutral-800 text-amber-200 font-mono">VITE_CLERK_PUBLISHABLE_KEY</code>. Set a valid Clerk publishable key in <code className="font-mono text-neutral-200">client/.env</code> or <code className="font-mono text-neutral-200">client/.env.production</code> and rebuild.
          </p>
        </div>
      </div>
    </StrictMode>,
  );
} else {
  root.render(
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
  );
}
