import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  clearCustomFirebaseConfig,
  getDefaultFirebaseConfig,
  loadActiveFirebaseConfig,
  saveCustomFirebaseConfig,
  type FirebaseProjectConfig,
} from '../lib/firebaseConfig';
import { reinitializeFirebase } from '../lib/firebase';

interface FirebaseSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onConfigChanged: () => void;
}

export function FirebaseSettingsModal({
  open,
  onClose,
  onConfigChanged,
}: FirebaseSettingsModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [authDomain, setAuthDomain] = useState('');
  const [projectId, setProjectId] = useState('');
  const [storageBucket, setStorageBucket] = useState('');
  const [messagingSenderId, setMessagingSenderId] = useState('');
  const [appId, setAppId] = useState('');
  const [firestoreDatabaseId, setFirestoreDatabaseId] = useState('');
  const [isCustom, setIsCustom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const active = loadActiveFirebaseConfig();
    setApiKey(active.config.apiKey || '');
    setAuthDomain(active.config.authDomain || '');
    setProjectId(active.config.projectId || '');
    setStorageBucket(active.config.storageBucket || '');
    setMessagingSenderId(active.config.messagingSenderId || '');
    setAppId(active.config.appId || '');
    setFirestoreDatabaseId(active.config.firestoreDatabaseId || '');
    setIsCustom(active.isCustom);
    setError(null);
  }, [open]);

  if (!open) return null;

  const snippet = `// firebaseConfig.js
export const firebaseConfig = {
  apiKey: "${apiKey || 'YOUR_API_KEY'}",
  authDomain: "${authDomain || 'YOUR_PROJECT.firebaseapp.com'}",
  projectId: "${projectId || 'YOUR_PROJECT_ID'}",
  storageBucket: "${storageBucket || 'YOUR_PROJECT.appspot.com'}",
  messagingSenderId: "${messagingSenderId || 'YOUR_SENDER_ID'}",
  appId: "${appId || 'YOUR_APP_ID'}"${
    firestoreDatabaseId ? `,\n  firestoreDatabaseId: "${firestoreDatabaseId}"` : ''
  }
};`;

  async function handleCopySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!apiKey.trim() || !authDomain.trim() || !projectId.trim() || !appId.trim()) {
      setError('apiKey, authDomain, projectId, and appId are required.');
      return;
    }

    setSaving(true);
    try {
      const next: FirebaseProjectConfig = {
        apiKey: apiKey.trim(),
        authDomain: authDomain.trim(),
        projectId: projectId.trim(),
        storageBucket: storageBucket.trim(),
        messagingSenderId: messagingSenderId.trim(),
        appId: appId.trim(),
        firestoreDatabaseId: firestoreDatabaseId.trim() || undefined,
      };
      saveCustomFirebaseConfig(next);
      await reinitializeFirebase();
      setIsCustom(true);
      onConfigChanged();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to apply Firebase config.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    try {
      clearCustomFirebaseConfig();
      const def = getDefaultFirebaseConfig();
      setApiKey(def.apiKey);
      setAuthDomain(def.authDomain);
      setProjectId(def.projectId);
      setStorageBucket(def.storageBucket || '');
      setMessagingSenderId(def.messagingSenderId || '');
      setAppId(def.appId);
      setFirestoreDatabaseId(def.firestoreDatabaseId || '');
      setIsCustom(false);
      await reinitializeFirebase();
      onConfigChanged();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="firebase-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="firebase-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Firebase Firestore Settings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isCustom
                ? 'Using custom Firebase project override stored in this browser.'
                : 'Connected to your provisioned Firebase Firestore project.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="fb-project" className="text-xs font-medium text-slate-700">
                projectId
              </label>
              <input
                id="fb-project"
                type="text"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="fb-db" className="text-xs font-medium text-slate-700">
                firestoreDatabaseId (optional)
              </label>
              <input
                id="fb-db"
                type="text"
                value={firestoreDatabaseId}
                onChange={(e) => setFirestoreDatabaseId(e.target.value)}
                placeholder="(default)"
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="fb-apikey" className="text-xs font-medium text-slate-700">
                apiKey
              </label>
              <input
                id="fb-apikey"
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="fb-auth" className="text-xs font-medium text-slate-700">
                authDomain
              </label>
              <input
                id="fb-auth"
                type="text"
                value={authDomain}
                onChange={(e) => setAuthDomain(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="fb-appid" className="text-xs font-medium text-slate-700">
                appId
              </label>
              <input
                id="fb-appid"
                type="text"
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="fb-bucket" className="text-xs font-medium text-slate-700">
                storageBucket
              </label>
              <input
                id="fb-bucket"
                type="text"
                value={storageBucket}
                onChange={(e) => setStorageBucket(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="fb-sender" className="text-xs font-medium text-slate-700">
                messagingSenderId
              </label>
              <input
                id="fb-sender"
                type="text"
                value={messagingSenderId}
                onChange={(e) => setMessagingSenderId(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                firebaseConfig.js snippet
              </span>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Config</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {snippet}
            </pre>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Security note: Remember to review and harden your Firestore security rules (for example, adding Firebase Authentication with admin claims) before sharing this application publicly.
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving || !isCustom}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Default
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap"
              >
                Apply Config
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
