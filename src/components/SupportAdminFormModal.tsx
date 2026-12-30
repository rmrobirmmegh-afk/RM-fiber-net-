import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, RefreshCw, X } from 'lucide-react';
import {
  generateSixDigitPin,
  validateSupportAdminRecord,
  type SupportAdmin,
} from '../types/customer';

interface SupportAdminFormModalProps {
  open: boolean;
  initialSupport?: SupportAdmin | null;
  onClose: () => void;
  onSave: (phone: string, password: string) => Promise<void>;
}

export function SupportAdminFormModal({
  open,
  initialSupport,
  onClose,
  onSave,
}: SupportAdminFormModalProps) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [errors, setErrors] = useState<{ phone?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialSupport) {
      setPhone(initialSupport.phone);
      setPassword(initialSupport.password);
    } else {
      setPhone('');
      setPassword('');
    }
    setErrors({});
    setSubmitError(null);
    setShowPassword(true);
  }, [open, initialSupport]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateSupportAdminRecord({ phone, password });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSave(validation.sanitized.phone, validation.sanitized.password);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to save Support Admin.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="support-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              {initialSupport ? 'Edit Support Admin' : 'Add Support'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Read-only access: can view and search customer info only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          {submitError && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="support-phone"
              className="block text-sm font-medium text-slate-700"
            >
              Phone Number <span className="text-red-500">*</span>
            </label>
            <input
              id="support-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
              }}
              placeholder="e.g., 017XXXXXXXX"
              maxLength={25}
              readOnly={Boolean(initialSupport)}
              className={`w-full h-10 px-3.5 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                initialSupport ? 'bg-slate-50 text-slate-600' : 'bg-white'
              }`}
              required
            />
            {errors.phone && (
              <p className="text-xs text-red-600">{errors.phone}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="support-password"
                className="block text-sm font-medium text-slate-700"
              >
                6-Digit Password <span className="text-red-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateSixDigitPin());
                  if (errors.password)
                    setErrors((p) => ({ ...p, password: undefined }));
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                Generate PIN
              </button>
            </div>
            <div className="relative">
              <input
                id="support-password"
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                value={password}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
                  setPassword(digitsOnly);
                  if (errors.password)
                    setErrors((p) => ({ ...p, password: undefined }));
                }}
                placeholder="6 digits (e.g., 123456)"
                maxLength={6}
                className="w-full h-10 pl-3.5 pr-11 text-sm font-mono tracking-widest bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-red-600">{errors.password}</p>
            )}
          </div>

          <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : initialSupport ? (
                'Update Support'
              ) : (
                'Create Support Admin'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
