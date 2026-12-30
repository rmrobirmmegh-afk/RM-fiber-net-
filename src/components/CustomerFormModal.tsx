import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import {
  makeCustomerId,
  validateCustomerRecord,
  type Customer,
  type CustomerRecord,
} from '../types/customer';

interface CustomerFormModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  initialCustomer?: Customer | null;
  zones: string[];
  existingUsernames: Set<string>;
  onClose: () => void;
  onSave: (id: string, record: CustomerRecord) => Promise<void>;
}

export function CustomerFormModal({
  open,
  mode,
  initialCustomer,
  zones,
  existingUsernames,
  onClose,
  onSave,
}: CustomerFormModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [zone, setZone] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof CustomerRecord, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialCustomer) {
      setName(initialCustomer.name);
      setPhone(initialCustomer.phone);
      setUsername(initialCustomer.username);
      setZone(initialCustomer.zone);
    } else {
      setName('');
      setPhone('');
      setUsername('');
      setZone('');
    }
    setErrors({});
    setSubmitError(null);
  }, [open, mode, initialCustomer]);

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

    const record: CustomerRecord = {
      name,
      phone,
      username,
      zone,
      password: mode === 'edit' && initialCustomer ? initialCustomer.password : '',
    };
    const result = validateCustomerRecord(record);

    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    const normalizedUser = result.sanitized.username.toLowerCase();
    const isDuplicateUsername =
      mode === 'add'
        ? existingUsernames.has(normalizedUser)
        : initialCustomer &&
          initialCustomer.username.toLowerCase() !== normalizedUser &&
          existingUsernames.has(normalizedUser);

    if (isDuplicateUsername) {
      setErrors({ username: 'This PPPoE username already exists.' });
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const targetId =
        mode === 'edit' && initialCustomer
          ? initialCustomer.id
          : makeCustomerId(result.sanitized.username);
      await onSave(targetId, result.sanitized);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to save customer record.'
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
      aria-labelledby="customer-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="customer-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              {mode === 'add' ? 'Add New Customer' : 'Edit Customer'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes save directly to Firebase Firestore.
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

          {/* 1. Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="field-name"
              className="block text-sm font-medium text-slate-700"
            >
              1. Name <span className="text-red-500">*</span>
            </label>
            <input
              id="field-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="e.g., Abdul.Rohim or রহিম উদ্দিন"
              maxLength={120}
              className="w-full h-10 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              required
            />
            {errors.name && (
              <p className="text-xs text-red-600">{errors.name}</p>
            )}
          </div>

          {/* 2. Phone Number */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="field-phone"
                className="block text-sm font-medium text-slate-700"
              >
                2. Phone Number
              </label>
              <span className="text-xs text-slate-400">Optional</span>
            </div>
            <input
              id="field-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
              }}
              placeholder="e.g., 01708696300"
              maxLength={25}
              className="w-full h-10 px-3.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            {errors.phone && (
              <p className="text-xs text-red-600">{errors.phone}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 3. Username */}
            <div className="space-y-1.5">
              <label
                htmlFor="field-username"
                className="block text-sm font-medium text-slate-700"
              >
                3. Username <span className="text-red-500">*</span>
              </label>
              <input
                id="field-username"
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errors.username)
                    setErrors((p) => ({ ...p, username: undefined }));
                }}
                placeholder="e.g., kr009"
                maxLength={64}
                className="w-full h-10 px-3.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                required
              />
              {errors.username && (
                <p className="text-xs text-red-600">{errors.username}</p>
              )}
            </div>

            {/* 4. Zone */}
            <div className="space-y-1.5">
              <label
                htmlFor="field-zone"
                className="block text-sm font-medium text-slate-700"
              >
                4. Zone <span className="text-red-500">*</span>
              </label>
              <input
                id="field-zone"
                type="text"
                list="isp-zones-datalist"
                value={zone}
                onChange={(e) => {
                  setZone(e.target.value);
                  if (errors.zone) setErrors((p) => ({ ...p, zone: undefined }));
                }}
                placeholder="e.g., faker hat"
                maxLength={100}
                className="w-full h-10 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                required
              />
              <datalist id="isp-zones-datalist">
                {zones.map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
              {errors.zone && (
                <p className="text-xs text-red-600">{errors.zone}</p>
              )}
            </div>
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
              ) : mode === 'add' ? (
                'Save Customer'
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
