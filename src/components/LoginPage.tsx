import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, Lock, Phone, Wifi, AlertCircle } from 'lucide-react';
import { verifyLoginCredentials } from '../lib/customerStore';
import type { AuthSession } from '../types/customer';

interface LoginPageProps {
  onLoginSuccess: (session: AuthSession) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await verifyLoginCredentials(identifier, password);
      if (!result.ok) {
        setError(result.error || 'Unable to sign in. Please check your credentials.');
        return;
      }
      if (result.role === 'admin') {
        onLoginSuccess({ role: 'admin' });
      } else if (result.role === 'support') {
        onLoginSuccess({ role: 'support', supportPhone: result.supportPhone });
      } else if (result.customer) {
        onLoginSuccess({ role: 'customer', customer: result.customer });
      }
    } catch {
      setError('An error occurred while verifying your credentials. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand & Context Panel */}
      <div className="relative lg:w-[46%] bg-slate-900 text-white px-8 py-12 lg:px-14 lg:py-16 flex flex-col justify-between overflow-hidden">
        {/* Subtle geometric fiber-grid SVG backdrop */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.07]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="network-grid"
              width="48"
              height="48"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 48 0 L 0 0 0 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#network-grid)" />
        </svg>

        <div className="relative z-10 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <Wifi className="w-5 h-5 text-white" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
            NetDesk ISP
          </span>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-md">
          <h1 className="font-display text-3xl lg:text-[2.25rem] font-semibold leading-tight tracking-tight text-white [text-wrap:balance]">
            Broadband subscriber access and directory management.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300">
            Sign in with your registered mobile number and 6-digit PIN to view your PPPoE account details, or sign in as administrator to manage customers and zones.
          </p>

          <div className="mt-8 pt-6 border-t border-slate-700/80 grid grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-medium text-slate-400">Service Coverage</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                25 Zones
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400">Active Directory</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                272+ Lines
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          NetDesk ISP · Subscriber Portal · English &amp; বাংলা ready
        </p>
      </div>

      {/* Right Focused Login Form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 lg:px-12">
        <div className="w-full max-w-[400px]">
          <div className="mb-8">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              Sign in to your account
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Sign in as Admin, or use your Support Admin phone number and 6-digit password.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5"
            noValidate
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-identifier"
                className="block text-sm font-medium text-slate-700"
              >
                Phone Number / Username
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="017XXXXXXXX or admin"
                  className="w-full h-11 pl-10 pr-3.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700"
              >
                6-Digit Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter password or 6-digit PIN"
                  className="w-full h-11 pl-10 pr-11 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors tracking-wider"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            Forgot your 6-digit PIN? Contact your local ISP office to set or reset it.
          </p>
        </div>
      </div>
    </div>
  );
}
