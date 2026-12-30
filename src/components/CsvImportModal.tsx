import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { loadBundledCsvCustomers } from '../lib/customerStore';
import { parseCsvCustomers, type Customer } from '../types/customer';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (
    records: Customer[],
    options: {
      preserveExistingPasswords: boolean;
      onProgress: (done: number, total: number) => void;
    }
  ) => Promise<{ imported: number; savedToCloud: boolean; notice?: string }>;
}

export function CsvImportModal({ open, onClose, onImport }: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceLabel, setSourceLabel] = useState<string>('cleaned_customers.csv');
  const [previewRows, setPreviewRows] = useState<Customer[]>([]);
  const [preservePasswords, setPreservePasswords] = useState(true);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setResultMsg(null);
    setProgress(null);
    setSourceLabel('cleaned_customers.csv (bundled)');
    loadBundledCsvCustomers().then((rows) => {
      setPreviewRows(rows);
    });
  }, [open]);

  if (!open) return null;

  const uniqueZones = new Set(previewRows.map((r) => r.zone)).size;
  const blankPhoneCount = previewRows.filter((r) => !r.phone).length;

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResultMsg(null);
    try {
      const text = await file.text();
      const parsed = parseCsvCustomers(text);
      if (parsed.length === 0) {
        setError('No valid customer rows were found in this CSV file.');
        return;
      }
      setSourceLabel(file.name);
      setPreviewRows(parsed);
    } catch {
      setError('Could not read the selected CSV file.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleUseBundled() {
    setError(null);
    setResultMsg(null);
    const rows = await loadBundledCsvCustomers();
    setSourceLabel('cleaned_customers.csv (bundled)');
    setPreviewRows(rows);
  }

  async function handleStartImport() {
    if (previewRows.length === 0) return;
    setError(null);
    setResultMsg(null);
    setImporting(true);
    setProgress({ done: 0, total: previewRows.length });

    try {
      const outcome = await onImport(previewRows, {
        preserveExistingPasswords: preservePasswords,
        onProgress: (done, total) => setProgress({ done, total }),
      });

      if (outcome.savedToCloud) {
        setResultMsg(
          `Successfully imported ${outcome.imported} customer records into Firebase Firestore.`
        );
      } else {
        setResultMsg(
          outcome.notice ||
            `Loaded ${outcome.imported} customer records locally.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Bulk import failed. Please try again.'
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="csv-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Bulk Import CSV to Firestore
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Expected columns: Name, Mobile, Username, Zone (optional Password)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {resultMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{resultMsg}</span>
            </div>
          )}

          {/* Source Selection */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleUseBundled}
              disabled={importing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              Use cleaned_customers.csv (272)
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Custom CSV
            </button>
          </div>

          {/* Preview Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
              <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="truncate">{sourceLabel}</span>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-2 border-t border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Records</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {previewRows.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Zones</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {uniqueZones}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Blank Phone</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-amber-700">
                  {blankPhoneCount}
                </p>
              </div>
            </div>

            {blankPhoneCount > 0 && (
              <p className="text-xs text-slate-600">
                Records without a phone number (e.g., <span className="font-mono">Md Lavlu / kr179</span>) are imported safely and can be updated anytime from the Edit button.
              </p>
            )}
          </div>

          {/* Preserve Passwords Toggle */}
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={preservePasswords}
              onChange={(e) => setPreservePasswords(e.target.checked)}
              disabled={importing}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-600 leading-relaxed">
              Preserve existing 6-digit login PINs when re-importing records that have no password column.
            </span>
          </label>

          {/* Progress Bar */}
          {progress && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600">
                <span>{importing ? 'Importing to Firestore...' : 'Import finished'}</span>
                <span className="font-mono tabular-nums">
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-700 transition-transform duration-150 origin-left"
                  style={{
                    transform: `scaleX(${
                      progress.total > 0 ? progress.done / progress.total : 0
                    })`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              {resultMsg ? 'Done' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleStartImport}
              disabled={importing || previewRows.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Importing...
                </>
              ) : (
                `Import ${previewRows.length} Customers`
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
