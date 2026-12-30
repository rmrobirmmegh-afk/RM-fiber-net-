import { useState } from 'react';
import { Check, Copy, LogOut, Wifi } from 'lucide-react';
import type { Customer } from '../types/customer';

interface CustomerDashboardProps {
  customer: Customer;
  onSignOut: () => void;
}

export function CustomerDashboard({ customer, onSignOut }: CustomerDashboardProps) {
  const [copiedField, setCopiedField] = useState<'username' | 'phone' | null>(null);

  async function copyValue(value: string, field: 'username' | 'phone') {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  // Strictly the 4 core fields in exact serial order.
  const profileRows: {
    serial: number;
    label: string;
    value: string;
    mono?: boolean;
    copyKey?: 'username' | 'phone';
  }[] = [
    { serial: 1, label: 'Name', value: customer.name },
    {
      serial: 2,
      label: 'Phone Number',
      value: customer.phone || 'Not provided',
      mono: Boolean(customer.phone),
      copyKey: customer.phone ? 'phone' : undefined,
    },
    {
      serial: 3,
      label: 'Username',
      value: customer.username,
      mono: true,
      copyKey: 'username',
    },
    { serial: 4, label: 'Zone', value: customer.zone },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean single-row top bar */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-700 flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4 text-white" />
            </div>
            <span className="font-display text-base font-semibold text-slate-900 whitespace-nowrap shrink-0">
              NetDesk ISP
            </span>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-6 py-10 sm:py-14">
        <div className="mb-8">
          <p className="text-sm text-slate-500">Subscriber Account</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            {customer.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {customer.zone} <span aria-hidden="true">·</span>{' '}
            <span className="font-mono text-slate-800">{customer.username}</span>
          </p>
        </div>

        {/* Profile Details Card strictly in serial order */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Account Details
            </h2>
            <span className="text-xs text-slate-500 whitespace-nowrap">
              Serial order 1–4
            </span>
          </div>

          <dl className="divide-y divide-slate-200">
            {profileRows.map((row) => (
              <div
                key={row.serial}
                className="px-6 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6"
              >
                <dt className="flex items-center gap-3 text-sm font-medium text-slate-500 sm:w-48 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-400 w-4">
                    0{row.serial}
                  </span>
                  <span>{row.label}</span>
                </dt>
                <dd className="flex items-center justify-between sm:justify-end gap-3 flex-1 min-w-0">
                  <span
                    className={`text-base text-slate-900 break-words ${
                      row.mono ? 'font-mono tabular-nums font-medium' : 'font-medium'
                    } ${row.value === 'Not provided' ? 'text-amber-700 italic font-normal' : ''}`}
                  >
                    {row.value}
                  </span>
                  {row.copyKey && (
                    <button
                      type="button"
                      onClick={() => copyValue(row.value, row.copyKey!)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                      aria-label={`Copy ${row.label}`}
                    >
                      {copiedField === row.copyKey ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <p className="mt-6 text-xs text-slate-500 leading-relaxed">
          If your phone number, zone, or PPPoE username needs to be updated, or if you want to change your 6-digit login PIN, please contact your ISP administrator.
        </p>
      </main>
    </div>
  );
}
