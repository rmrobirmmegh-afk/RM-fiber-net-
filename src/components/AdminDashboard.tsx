import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  bulkImportCustomers,
  deleteCustomerRecord,
  deleteSupportAdmin,
  subscribeToCustomers,
  subscribeToSupportAdmins,
  upsertCustomer,
  upsertSupportAdmin,
  type SyncMode,
} from '../lib/customerStore';
import {
  customersToCsv,
  type Customer,
  type CustomerRecord,
  type SupportAdmin,
} from '../types/customer';
import { CustomerFormModal } from './CustomerFormModal';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { CsvImportModal } from './CsvImportModal';
import { FirebaseSettingsModal } from './FirebaseSettingsModal';
import { SupportAdminFormModal } from './SupportAdminFormModal';

interface AdminDashboardProps {
  mode?: 'admin' | 'support';
  supportPhone?: string;
  onSignOut: () => void;
}

type AdminTab = 'customers' | 'support';
type PageSize = 50 | 100 | 1000;

export function AdminDashboard({
  mode = 'admin',
  supportPhone,
  onSignOut,
}: AdminDashboardProps) {
  const isReadOnly = mode === 'support';

  const [activeTab, setActiveTab] = useState<AdminTab>('customers');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [supportAdmins, setSupportAdmins] = useState<SupportAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncMode, setSyncMode] = useState<SyncMode>('firestore-empty');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [listenerVersion, setListenerVersion] = useState(0);

  // Filters & Top Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedZone, setSelectedZone] = useState('ALL');
  const [pageSize, setPageSize] = useState<PageSize>(100);
  const [currentPage, setCurrentPage] = useState(1);

  // Support Admin PIN visibility & copy
  const [revealedSupportIds, setRevealedSupportIds] = useState<Set<string>>(new Set());
  const [copiedSupportId, setCopiedSupportId] = useState<string | null>(null);

  // Customer Modals (admin only)
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'add' | 'edit'>('add');
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Support Admin Modals (admin only)
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [editingSupport, setEditingSupport] = useState<SupportAdmin | null>(null);
  const [deletingSupport, setDeletingSupport] = useState<SupportAdmin | null>(null);
  const [deletingSupportBusy, setDeletingSupportBusy] = useState(false);

  // Quick seed & Toast
  const [quickSeeding, setQuickSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }

  useEffect(() => {
    setLoading(true);
    const unsubCustomers = subscribeToCustomers({
      onData: (rows, nextMode) => {
        setCustomers(rows);
        setSyncMode(nextMode);
        setLoading(false);
      },
      onStatusMessage: (msg) => {
        setStatusMessage(msg);
      },
    });

    const unsubSupport = isReadOnly
      ? () => {}
      : subscribeToSupportAdmins({
          onData: (rows) => setSupportAdmins(rows),
        });

    return () => {
      unsubCustomers();
      unsubSupport();
    };
  }, [listenerVersion, isReadOnly]);

  // Dynamic sorted zone list with counts
  const zoneStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of customers) {
      map.set(c.zone, (map.get(c.zone) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) =>
      a[0].localeCompare(b[0], 'en', { sensitivity: 'base' })
    );
  }, [customers]);

  const zoneNames = useMemo(() => zoneStats.map(([name]) => name), [zoneStats]);

  const existingUsernames = useMemo(
    () => new Set(customers.map((c) => c.username.toLowerCase())),
    [customers]
  );

  // Summary Metrics
  const totalCustomers = customers.length;
  const totalZones = zoneNames.length;
  const missingPhoneCount = useMemo(
    () => customers.filter((c) => !c.phone).length,
    [customers]
  );

  // Filtered list (Name, Phone Number, or Username)
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (selectedZone !== 'ALL' && c.zone !== selectedZone) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q)
      );
    });
  }, [customers, searchQuery, selectedZone]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedZone, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCustomers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredCustomers.slice(start, start + pageSize);
  }, [filteredCustomers, safePage, pageSize]);

  const slOffset = (safePage - 1) * pageSize;

  function handleTopSearchChange(value: string) {
    setSearchQuery(value);
    if (activeTab !== 'customers' && value.trim().length > 0) {
      setActiveTab('customers');
    }
  }

  /* Customer CRUD Handlers (Admin only) */
  function openAddModal() {
    if (isReadOnly) return;
    setFormMode('add');
    setEditingCustomer(null);
    setFormOpen(true);
  }

  function openEditModal(customer: Customer) {
    if (isReadOnly) return;
    setFormMode('edit');
    setEditingCustomer(customer);
    setFormOpen(true);
  }

  async function handleSaveCustomer(id: string, record: CustomerRecord) {
    if (isReadOnly) return;
    const outcome = await upsertCustomer(id, record, customers);
    setCustomers((prev) => {
      const filtered = prev.filter((c) => c.id !== id);
      return [...filtered, outcome.customer].sort(
        (a, b) =>
          a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) ||
          a.username.localeCompare(b.username, 'en', { sensitivity: 'base' })
      );
    });
    if (outcome.savedToCloud) {
      showToast(
        formMode === 'add'
          ? `Added ${record.name} to Firestore.`
          : `Updated ${record.name} in Firestore.`
      );
    } else {
      showToast(outcome.notice || `Saved ${record.name} locally.`);
    }
  }

  async function handleDeleteConfirm(customer: Customer) {
    if (isReadOnly) return;
    const outcome = await deleteCustomerRecord(customer.id, customers);
    setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
    setDeletingCustomer(null);
    showToast(
      outcome.deletedFromCloud
        ? `Deleted ${customer.name} from Firestore.`
        : outcome.notice || `Deleted ${customer.name} locally.`
    );
  }

  async function handleBulkImport(
    records: Customer[],
    options: {
      preserveExistingPasswords: boolean;
      onProgress: (done: number, total: number) => void;
    }
  ) {
    const outcome = await bulkImportCustomers(records, customers, options);
    if (outcome.savedToCloud) {
      setSyncMode('firestore-live');
      showToast(`Imported ${outcome.imported} customers into Firebase Firestore.`);
    } else if (outcome.notice) {
      showToast(outcome.notice);
    }
    return outcome;
  }

  async function handleQuickSeedToFirestore() {
    if (isReadOnly || customers.length === 0) return;
    setQuickSeeding(true);
    try {
      const outcome = await bulkImportCustomers(customers, customers, {
        preserveExistingPasswords: true,
      });
      if (outcome.savedToCloud) {
        setSyncMode('firestore-live');
        showToast(`Synced all ${outcome.imported} records to Firebase Firestore.`);
      } else {
        showToast(outcome.notice || 'Unable to sync right now.');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to import records to Firestore.'
      );
    } finally {
      setQuickSeeding(false);
    }
  }

  function handleExportCsv() {
    if (isReadOnly) return;
    const csv = customersToCsv(filteredCustomers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      selectedZone === 'ALL'
        ? 'isp_customers_export.csv'
        : `isp_customers_${selectedZone.replace(/\s+/g, '_').toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredCustomers.length} rows to CSV.`);
  }

  /* Support Admin CRUD Handlers (Admin only) */
  function openAddSupportModal() {
    if (isReadOnly) return;
    setEditingSupport(null);
    setSupportModalOpen(true);
  }

  function openEditSupportModal(admin: SupportAdmin) {
    if (isReadOnly) return;
    setEditingSupport(admin);
    setSupportModalOpen(true);
  }

  async function handleSaveSupportAdmin(phone: string, password: string) {
    if (isReadOnly) return;
    const outcome = await upsertSupportAdmin(phone, password, supportAdmins);
    setSupportAdmins((prev) =>
      [outcome.admin, ...prev.filter((s) => s.id !== outcome.admin.id)].sort(
        (a, b) => b.createdAt.localeCompare(a.createdAt)
      )
    );
    showToast(
      outcome.savedToCloud
        ? `Support Admin ${phone} saved to Firestore.`
        : outcome.notice || `Support Admin ${phone} saved locally.`
    );
  }

  async function handleConfirmDeleteSupport() {
    if (isReadOnly || !deletingSupport) return;
    setDeletingSupportBusy(true);
    try {
      const outcome = await deleteSupportAdmin(deletingSupport.id, supportAdmins);
      setSupportAdmins((prev) => prev.filter((s) => s.id !== deletingSupport.id));
      showToast(
        outcome.deletedFromCloud
          ? `Removed Support Admin ${deletingSupport.phone}.`
          : outcome.notice || `Removed Support Admin ${deletingSupport.phone} locally.`
      );
      setDeletingSupport(null);
    } finally {
      setDeletingSupportBusy(false);
    }
  }

  function toggleRevealSupportPin(id: string) {
    setRevealedSupportIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleCopySupportPin(admin: SupportAdmin) {
    try {
      await navigator.clipboard.writeText(admin.password);
      setCopiedSupportId(admin.id);
      window.setTimeout(() => setCopiedSupportId(null), 1500);
    } catch {
      // Ignore clipboard failures.
    }
  }

  const syncLabel =
    syncMode === 'firestore-live'
      ? 'Firestore synced'
      : syncMode === 'firestore-empty'
      ? 'Pre-loaded CSV'
      : 'Local fallback';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar with prominent Global Search */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-blue-700 flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4 text-white" />
            </div>
            <span className="font-display text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap">
              NetDesk ISP
            </span>
          </div>

          {/* Top Search Input (Desktop & Tablet) */}
          <div className="hidden sm:block flex-1 max-w-md mx-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => handleTopSearchChange(e.target.value)}
                placeholder="Search Name, Phone Number, or Username..."
                aria-label="Search customers by name, phone number, or username"
                className="w-full h-9.5 pl-10 pr-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
              />
            </div>
          </div>

          {/* Navigation Links (Admin only) + Sign Out */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {!isReadOnly && (
              <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600">
                <button
                  type="button"
                  onClick={() => setActiveTab('customers')}
                  className={`transition-colors whitespace-nowrap ${
                    activeTab === 'customers'
                      ? 'text-blue-700 font-semibold'
                      : 'hover:text-slate-900'
                  }`}
                >
                  Customers
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('support')}
                  className={`transition-colors whitespace-nowrap ${
                    activeTab === 'support'
                      ? 'text-blue-700 font-semibold'
                      : 'hover:text-slate-900'
                  }`}
                >
                  Support Admin
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  Firebase
                </button>
              </nav>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Mobile Search Row */}
        <div className="sm:hidden px-4 pb-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleTopSearchChange(e.target.value)}
              placeholder="Search Name, Phone, or Username..."
              aria-label="Search customers by name, phone number, or username"
              className="w-full h-10 pl-10 pr-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
            />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Admin Panel Tab Switcher (mobile/tablet & clear visual entry to Support Admin) */}
        {!isReadOnly && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'customers'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Customers ({totalCustomers})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('support')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'support'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Support Admin ({supportAdmins.length})
              </button>
            </div>

            <span
              className={`text-xs font-medium ${
                syncMode === 'firestore-live'
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {syncLabel}
            </span>
          </div>
        )}

        {/* Header Row & Primary Actions */}
        {activeTab === 'customers' ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                  {isReadOnly ? 'Customer Information' : 'Admin Panel'}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  {isReadOnly ? (
                    <>
                      Read-only support view
                      {supportPhone && (
                        <>
                          <span className="mx-2 text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-700">
                            {supportPhone}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    'Manage ISP subscribers, zones, and read-only support accounts.'
                  )}
                </p>
              </div>

              {!isReadOnly && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Settings className="w-4 h-4" />
                    Firebase
                  </button>
                  <button
                    type="button"
                    onClick={() => setCsvModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4" />
                    Import CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Export CSV
                  </button>
                  <a
                    href="/netdesk-isp.html"
                    download="netdesk-isp.html"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Download HTML
                  </a>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Add Customer
                  </button>
                </div>
              )}
            </div>

            {/* Cloud Sync Banner (Admin only when Firestore empty) */}
            {!isReadOnly && syncMode === 'firestore-empty' && !loading && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Your Firestore collection is empty
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Showing {customers.length} pre-loaded records from{' '}
                      <span className="font-mono">cleaned_customers.csv</span>. Push
                      them to Firebase Firestore in one click to enable live cloud sync.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleQuickSeedToFirestore}
                  disabled={quickSeeding}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {quickSeeding ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Syncing...
                    </>
                  ) : (
                    `Import ${customers.length} to Firestore`
                  )}
                </button>
              </div>
            )}

            {statusMessage && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
                {statusMessage}
              </div>
            )}

            {/* 3 Summary Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-sm font-medium text-slate-500">Total Customers</p>
                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                  {loading ? '—' : totalCustomers}
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {missingPhoneCount > 0
                    ? `${missingPhoneCount} missing phone number`
                    : 'All phone numbers provided'}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-sm font-medium text-slate-500">Total Zones</p>
                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                  {loading ? '—' : totalZones}
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  Populated dynamically from directory
                </p>
              </div>

              {isReadOnly ? (
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-sm font-medium text-slate-500">
                    Matching Results
                  </p>
                  <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                    {loading ? '—' : filteredCustomers.length}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    View-only access enabled
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('support')}
                  className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-5 text-left transition-colors"
                >
                  <p className="text-sm font-medium text-slate-500">Support Admins</p>
                  <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                    {supportAdmins.length}
                  </p>
                  <p className="mt-1.5 text-xs text-blue-700 font-medium">
                    Manage read-only accounts →
                  </p>
                </button>
              )}
            </section>

            {/* Zone Filter Toolbar + Customer Data Table */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-sm text-slate-600">
                  <select
                    aria-label="Filter by zone"
                    value={selectedZone}
                    onChange={(e) => setSelectedZone(e.target.value)}
                    className="h-9.5 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 max-w-[260px]"
                  >
                    <option value="ALL">All Zones ({totalZones})</option>
                    {zoneStats.map(([zoneName, count]) => (
                      <option key={zoneName} value={zoneName}>
                        {zoneName} ({count})
                      </option>
                    ))}
                  </select>

                  {(searchQuery || selectedZone !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedZone('ALL');
                      }}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
                    >
                      Clear filters
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 text-xs text-slate-600">
                  <span className="tabular-nums">
                    Showing{' '}
                    <strong className="font-semibold text-slate-900">
                      {filteredCustomers.length}
                    </strong>{' '}
                    of {totalCustomers}
                    {selectedZone !== 'ALL' && ` in ${selectedZone}`}
                  </span>

                  <label className="flex items-center gap-1.5 whitespace-nowrap">
                    <span>Rows:</span>
                    <select
                      value={pageSize}
                      onChange={(e) =>
                        setPageSize(Number(e.target.value) as PageSize)
                      }
                      className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={1000}>All</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Customer Data Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                      <th className="py-3 pl-5 pr-3 w-16">SL</th>
                      <th className="py-3 px-3">Name</th>
                      <th className="py-3 px-3">Phone Number</th>
                      <th className="py-3 px-3">Username</th>
                      <th className="py-3 px-3">Zone</th>
                      {!isReadOnly && (
                        <th className="py-3 pl-3 pr-5 text-right w-32">Actions</th>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-sm">
                    {loading ? (
                      Array.from({ length: 8 }).map((_, idx) => (
                        <tr key={idx} className="h-11">
                          <td className="pl-5 pr-3">
                            <div className="h-3.5 w-6 bg-slate-200/70 rounded animate-pulse" />
                          </td>
                          <td className="px-3">
                            <div className="h-3.5 w-36 bg-slate-200/70 rounded animate-pulse" />
                          </td>
                          <td className="px-3">
                            <div className="h-3.5 w-28 bg-slate-200/70 rounded animate-pulse" />
                          </td>
                          <td className="px-3">
                            <div className="h-3.5 w-16 bg-slate-200/70 rounded animate-pulse" />
                          </td>
                          <td className="px-3">
                            <div className="h-3.5 w-32 bg-slate-200/70 rounded animate-pulse" />
                          </td>
                          {!isReadOnly && <td className="pl-3 pr-5" />}
                        </tr>
                      ))
                    ) : paginatedCustomers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isReadOnly ? 5 : 6}
                          className="py-16 px-6 text-center"
                        >
                          <p className="text-sm font-medium text-slate-900">
                            No matching customers found
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Try searching another name, phone number, or username.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      paginatedCustomers.map((customer, index) => {
                        const serialNumber = slOffset + index + 1;

                        return (
                          <tr
                            key={customer.id}
                            className="h-11 hover:bg-slate-50/90 transition-colors"
                          >
                            <td className="pl-5 pr-3 font-mono text-xs tabular-nums text-slate-400">
                              {serialNumber}
                            </td>
                            <td className="px-3 font-medium text-slate-900 whitespace-nowrap">
                              {customer.name}
                            </td>
                            <td className="px-3 font-mono tabular-nums whitespace-nowrap">
                              {customer.phone ? (
                                <span className="text-slate-700">
                                  {customer.phone}
                                </span>
                              ) : isReadOnly ? (
                                <span className="font-sans text-xs text-slate-400">
                                  Not provided
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(customer)}
                                  className="font-sans text-xs text-amber-700 hover:underline"
                                >
                                  Not provided
                                </button>
                              )}
                            </td>
                            <td className="px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                              {customer.username}
                            </td>
                            <td className="px-3 text-slate-600 whitespace-nowrap">
                              {customer.zone}
                            </td>
                            {!isReadOnly && (
                              <td className="pl-3 pr-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(customer)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                                    aria-label={`Edit ${customer.name}`}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingCustomer(customer)}
                                    className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                    aria-label={`Delete ${customer.name}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              {!loading && totalPages > 1 && (
                <div className="px-4 sm:px-5 py-3 border-t border-slate-200 flex items-center justify-between gap-4 text-xs text-slate-600">
                  <span className="tabular-nums">
                    Page <strong className="text-slate-900">{safePage}</strong> of{' '}
                    {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                      className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={safePage >= totalPages}
                      className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        ) : (
          /* Support Admin Management Tab (Main Admin ONLY) */
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                  Support Admin
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Create read-only accounts using a phone number and 6-digit password.
                  Support Admins can only view and search customer information.
                </p>
              </div>

              <button
                type="button"
                onClick={openAddSupportModal}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Support
              </button>
            </div>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                      <th className="py-3 pl-5 pr-3 w-16">SL</th>
                      <th className="py-3 px-3">Phone Number</th>
                      <th className="py-3 px-3">6-Digit Password</th>
                      <th className="py-3 px-3">Access Level</th>
                      <th className="py-3 pl-3 pr-5 text-right w-36">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-sm">
                    {supportAdmins.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-16 px-6 text-center">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
                            <ShieldCheck className="w-5 h-5" />
                          </div>
                          <p className="text-sm font-medium text-slate-900">
                            No Support Admin accounts yet
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Click &ldquo;Add Support&rdquo; to create a read-only login with a
                            phone number and 6-digit password.
                          </p>
                          <button
                            type="button"
                            onClick={openAddSupportModal}
                            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Support
                          </button>
                        </td>
                      </tr>
                    ) : (
                      supportAdmins.map((admin, idx) => {
                        const isRevealed = revealedSupportIds.has(admin.id);
                        return (
                          <tr
                            key={admin.id}
                            className="h-12 hover:bg-slate-50/90 transition-colors"
                          >
                            <td className="pl-5 pr-3 font-mono text-xs tabular-nums text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="px-3 font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                              {admin.phone}
                            </td>
                            <td className="px-3 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-mono text-xs font-medium tabular-nums text-emerald-700 tracking-wider">
                                  {isRevealed ? admin.password : '••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleRevealSupportPin(admin.id)}
                                  aria-label={isRevealed ? 'Hide PIN' : 'Show PIN'}
                                  className="p-1 text-slate-400 hover:text-slate-700 rounded"
                                >
                                  {isRevealed ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopySupportPin(admin)}
                                  aria-label="Copy PIN"
                                  className="p-1 text-slate-400 hover:text-blue-700 rounded"
                                >
                                  {copiedSupportId === admin.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="px-3 text-xs text-slate-600 whitespace-nowrap">
                              View only (cannot add, edit, or delete)
                            </td>
                            <td className="pl-3 pr-5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditSupportModal(admin)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingSupport(admin)}
                                  className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                  aria-label={`Delete Support Admin ${admin.phone}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Admin-Only Modals */}
      {!isReadOnly && (
        <>
          <CustomerFormModal
            open={formOpen}
            mode={formMode}
            initialCustomer={editingCustomer}
            zones={zoneNames}
            existingUsernames={existingUsernames}
            onClose={() => setFormOpen(false)}
            onSave={handleSaveCustomer}
          />

          <DeleteConfirmModal
            customer={deletingCustomer}
            onCancel={() => setDeletingCustomer(null)}
            onConfirm={handleDeleteConfirm}
          />

          <CsvImportModal
            open={csvModalOpen}
            onClose={() => setCsvModalOpen(false)}
            onImport={handleBulkImport}
          />

          <FirebaseSettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            onConfigChanged={() => {
              setListenerVersion((v) => v + 1);
              showToast('Reconnected to Firebase project.');
            }}
          />

          <SupportAdminFormModal
            open={supportModalOpen}
            initialSupport={editingSupport}
            onClose={() => setSupportModalOpen(false)}
            onSave={handleSaveSupportAdmin}
          />

          {deletingSupport && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Remove Support Admin
                </h2>
                <p className="text-sm text-slate-600">
                  Support account{' '}
                  <span className="font-mono font-medium text-slate-900">
                    {deletingSupport.phone}
                  </span>{' '}
                  will no longer be able to sign in.
                </p>
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeletingSupport(null)}
                    disabled={deletingSupportBusy}
                    className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDeleteSupport}
                    disabled={deletingSupportBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 rounded-lg"
                  >
                    {deletingSupportBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Removing...
                      </>
                    ) : (
                      'Remove'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white text-sm px-4 py-3 rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
