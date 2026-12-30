import { useEffect, useState } from 'react';
import { Loader2, Trash2, X } from 'lucide-react';
import type { Customer } from '../types/customer';

interface DeleteConfirmModalProps {
  customer: Customer | null;
  onCancel: () => void;
  onConfirm: (customer: Customer) => Promise<void>;
}

export function DeleteConfirmModal({
  customer,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!customer) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !deleting) onCancel();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [customer, deleting, onCancel]);

  if (!customer) return null;

  async function handleConfirm() {
    if (!customer) return;
    setDeleting(true);
    try {
      await onConfirm(customer);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2
            id="delete-modal-title"
            className="font-display text-lg font-semibold text-slate-900"
          >
            Delete Customer
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            This will permanently remove the customer record and revoke their login PIN from Firestore.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Name</span>
              <span className="font-medium text-slate-900 text-right">{customer.name}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Phone Number</span>
              <span className="font-mono text-slate-800 text-right">
                {customer.phone || 'Not provided'}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Username</span>
              <span className="font-mono text-slate-800 text-right">{customer.username}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Zone</span>
              <span className="text-slate-800 text-right">{customer.zone}</span>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={deleting}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={deleting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 rounded-lg transition-colors whitespace-nowrap"
            >
              {deleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  Delete Record
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
