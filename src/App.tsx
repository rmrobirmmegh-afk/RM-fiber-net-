import { useEffect, useState } from 'react';
import { testConnection } from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginPage } from './components/LoginPage';
import { AdminDashboard } from './components/AdminDashboard';
import { CustomerDashboard } from './components/CustomerDashboard';
import type { AuthSession } from './types/customer';

const SESSION_KEY = 'netdesk_isp_session_v1';

function readInitialSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed.role === 'admin') return { role: 'admin' };
    if (parsed.role === 'support') {
      return { role: 'support', supportPhone: parsed.supportPhone };
    }
    if (parsed.role === 'customer' && parsed.customer) {
      return { role: 'customer', customer: parsed.customer };
    }
  } catch {
    // Ignore malformed session storage.
  }
  return null;
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(readInitialSession);

  useEffect(() => {
    // Startup connectivity check per Firebase integration guidelines.
    void testConnection();
  }, []);

  function handleLoginSuccess(nextSession: AuthSession) {
    setSession(nextSession);
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // Ignore storage failures.
    }
  }

  function handleSignOut() {
    setSession(null);
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage failures.
    }
  }

  return (
    <ErrorBoundary>
      {!session && <LoginPage onLoginSuccess={handleLoginSuccess} />}
      {session?.role === 'admin' && (
        <AdminDashboard mode="admin" onSignOut={handleSignOut} />
      )}
      {session?.role === 'support' && (
        <AdminDashboard
          mode="support"
          supportPhone={session.supportPhone}
          onSignOut={handleSignOut}
        />
      )}
      {session?.role === 'customer' && session.customer && (
        <CustomerDashboard customer={session.customer} onSignOut={handleSignOut} />
      )}
    </ErrorBoundary>
  );
}
