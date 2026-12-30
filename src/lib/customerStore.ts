import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  deleteDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BUNDLED_CSV_PATH,
  makeSupportAdminId,
  normalizePhone,
  parseCsvCustomers,
  validateCustomerRecord,
  validateSupportAdminRecord,
  type Customer,
  type CustomerRecord,
  type SupportAdmin,
} from '../types/customer';
import {
  getDb,
  handleFirestoreError,
  isOfflineError,
  isQuotaError,
  OperationType,
} from './firebase';

const COLLECTION_NAME = 'customers';
const SUPPORT_COLLECTION_NAME = 'support_admins';
const LOCAL_CACHE_KEY = 'netdesk_isp_customers_cache_v1';
const SUPPORT_LOCAL_CACHE_KEY = 'netdesk_isp_support_admins_cache_v1';
const QUERY_LIMIT = 1000;
const SUPPORT_QUERY_LIMIT = 200;

export type SyncMode = 'firestore-live' | 'firestore-empty' | 'local-fallback';

export function sortCustomers(list: Customer[]): Customer[] {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) ||
    a.username.localeCompare(b.username, 'en', { sensitivity: 'base' })
  );
}

export function saveCustomersToLocalCache(customers: Customer[]): void {
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(customers));
  } catch {
    // Ignore storage quota issues.
  }
}

export function readCustomersFromLocalCache(): Customer[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortCustomers(
      parsed.filter(
        (c): c is Customer =>
          c &&
          typeof c.id === 'string' &&
          typeof c.name === 'string' &&
          typeof c.username === 'string' &&
          typeof c.zone === 'string'
      ).map((c) => ({
        id: c.id,
        name: c.name,
        phone: typeof c.phone === 'string' ? c.phone : '',
        username: c.username,
        zone: c.zone,
        password: typeof c.password === 'string' ? c.password : '',
      }))
    );
  } catch {
    return [];
  }
}

let bundledCsvPromise: Promise<Customer[]> | null = null;

/**
 * Loads the pre-attached cleaned_customers.csv (272 rows, 25 zones).
 * Keeps Md Lavlu (kr179) cleanly with an empty phone string.
 */
export async function loadBundledCsvCustomers(): Promise<Customer[]> {
  if (!bundledCsvPromise) {
    bundledCsvPromise = fetch(BUNDLED_CSV_PATH)
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load bundled customer CSV.');
        return res.text();
      })
      .then((text) => sortCustomers(parseCsvCustomers(text)))
      .catch((err) => {
        console.error('CSV load error:', err);
        bundledCsvPromise = null;
        return [];
      });
  }
  return bundledCsvPromise;
}

/**
 * Returns local cache if populated; otherwise seeds local cache from the bundled CSV.
 */
export async function loadPreloadedLocalCustomers(): Promise<Customer[]> {
  const cached = readCustomersFromLocalCache();
  if (cached.length > 0) return cached;
  const csvRows = await loadBundledCsvCustomers();
  if (csvRows.length > 0) {
    saveCustomersToLocalCache(csvRows);
  }
  return csvRows;
}

/**
 * Real-time subscription to Firestore /customers collection bounded by limit(1000).
 * Seamlessly falls back to pre-loaded local CSV records when Firestore is empty or offline.
 */
export function subscribeToCustomers(callbacks: {
  onData: (customers: Customer[], mode: SyncMode, cloudCount: number) => void;
  onStatusMessage?: (message: string | null) => void;
}): Unsubscribe {
  const db = getDb();
  const customersQuery = query(collection(db, COLLECTION_NAME), limit(QUERY_LIMIT));

  let cancelled = false;

  const unsubscribe = onSnapshot(
    customersQuery,
    async (snapshot) => {
      if (cancelled) return;

      const cloudRows: Customer[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        cloudRows.push({
          id: docSnap.id,
          name: typeof d.name === 'string' ? d.name : '',
          phone: typeof d.phone === 'string' ? d.phone : '',
          username: typeof d.username === 'string' ? d.username : '',
          zone: typeof d.zone === 'string' ? d.zone : '',
          password: typeof d.password === 'string' ? d.password : '',
        });
      });

      if (cloudRows.length > 0) {
        const sorted = sortCustomers(cloudRows);
        saveCustomersToLocalCache(sorted);
        callbacks.onStatusMessage?.(null);
        callbacks.onData(sorted, 'firestore-live', sorted.length);
      } else {
        // Firestore collection is empty — pre-load local CSV so table is immediately usable.
        const fallback = await loadPreloadedLocalCustomers();
        if (cancelled) return;
        callbacks.onStatusMessage?.(null);
        callbacks.onData(fallback, 'firestore-empty', 0);
      }
    },
    async (error) => {
      if (cancelled) return;
      console.error('Firestore listener fallback triggered:', error);
      const fallback = await loadPreloadedLocalCustomers();
      if (cancelled) return;

      if (isQuotaError(error)) {
        callbacks.onStatusMessage?.(
          'Firestore daily free quota exceeded. Running in local fallback mode until reset (midnight Pacific).'
        );
      } else if (isOfflineError(error)) {
        callbacks.onStatusMessage?.(
          'Firestore is unreachable right now. Showing local records until connection is restored.'
        );
      } else {
        try {
          handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
        } catch {
          callbacks.onStatusMessage?.(
            'Could not sync with Firestore rules/config. Showing local fallback records.'
          );
        }
      }
      callbacks.onData(fallback, 'local-fallback', 0);
    }
  );

  return () => {
    cancelled = true;
    unsubscribe();
  };
}

/**
 * Adds or updates a single customer strictly writing the 4 schema fields + password.
 */
export async function upsertCustomer(
  id: string,
  record: CustomerRecord,
  existingList: Customer[]
): Promise<{ customer: Customer; savedToCloud: boolean; notice?: string }> {
  const validation = validateCustomerRecord(record);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid customer fields.';
    throw new Error(firstError);
  }

  const sanitized = validation.sanitized;
  const savedCustomer: Customer = { id, ...sanitized };

  // Update local cache immediately for crisp UX & fallback safety.
  const nextLocal = sortCustomers([
    ...existingList.filter((c) => c.id !== id),
    savedCustomer,
  ]);
  saveCustomersToLocalCache(nextLocal);

  const docPath = `${COLLECTION_NAME}/${id}`;
  try {
    await setDoc(doc(getDb(), COLLECTION_NAME, id), {
      name: sanitized.name,
      phone: sanitized.phone,
      username: sanitized.username,
      zone: sanitized.zone,
      password: sanitized.password,
    });
    return { customer: savedCustomer, savedToCloud: true };
  } catch (error) {
    if (isQuotaError(error)) {
      return {
        customer: savedCustomer,
        savedToCloud: false,
        notice: 'Saved locally. Firestore daily quota exceeded; sync again later.',
      };
    }
    if (isOfflineError(error)) {
      return {
        customer: savedCustomer,
        savedToCloud: false,
        notice: 'Saved locally while offline. Reconnect to sync with Firestore.',
      };
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

/**
 * Deletes a single customer from Firestore and local cache.
 */
export async function deleteCustomerRecord(
  id: string,
  existingList: Customer[]
): Promise<{ deletedFromCloud: boolean; notice?: string }> {
  const nextLocal = existingList.filter((c) => c.id !== id);
  saveCustomersToLocalCache(nextLocal);

  const docPath = `${COLLECTION_NAME}/${id}`;
  try {
    await deleteDoc(doc(getDb(), COLLECTION_NAME, id));
    return { deletedFromCloud: true };
  } catch (error) {
    if (isQuotaError(error)) {
      return {
        deletedFromCloud: false,
        notice: 'Deleted locally. Firestore daily quota exceeded.',
      };
    }
    if (isOfflineError(error)) {
      return {
        deletedFromCloud: false,
        notice: 'Deleted locally while offline.',
      };
    }
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

/**
 * Bulk imports customer records into Firestore using safe chunked writeBatch (200 docs/batch).
 */
export async function bulkImportCustomers(
  records: Customer[],
  existingList: Customer[],
  options?: {
    preserveExistingPasswords?: boolean;
    onProgress?: (completed: number, total: number) => void;
  }
): Promise<{ imported: number; savedToCloud: boolean; notice?: string }> {
  const existingMap = new Map(existingList.map((c) => [c.id, c]));
  const mergedMap = new Map(existingList.map((c) => [c.id, c]));

  const sanitizedList: Customer[] = [];
  for (const raw of records) {
    const existing = existingMap.get(raw.id);
    const mergedPassword =
      options?.preserveExistingPasswords && !raw.password && existing?.password
        ? existing.password
        : raw.password;

    const validation = validateCustomerRecord({
      name: raw.name,
      phone: raw.phone,
      username: raw.username,
      zone: raw.zone,
      password: mergedPassword,
    });

    if (!validation.valid) continue;

    const finalRecord: Customer = {
      id: raw.id,
      ...validation.sanitized,
    };
    sanitizedList.push(finalRecord);
    mergedMap.set(finalRecord.id, finalRecord);
  }

  // Always update local cache.
  const allMerged = sortCustomers([...mergedMap.values()]);
  saveCustomersToLocalCache(allMerged);

  const CHUNK_SIZE = 200;
  let completed = 0;

  try {
    const db = getDb();
    for (let i = 0; i < sanitizedList.length; i += CHUNK_SIZE) {
      const chunk = sanitizedList.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, COLLECTION_NAME, item.id), {
          name: item.name,
          phone: item.phone,
          username: item.username,
          zone: item.zone,
          password: item.password,
        });
      }
      await batch.commit();
      completed += chunk.length;
      options?.onProgress?.(completed, sanitizedList.length);
    }
    return { imported: sanitizedList.length, savedToCloud: true };
  } catch (error) {
    if (isQuotaError(error)) {
      return {
        imported: sanitizedList.length,
        savedToCloud: false,
        notice: 'Loaded locally. Firestore daily quota exceeded during cloud import.',
      };
    }
    if (isOfflineError(error)) {
      return {
        imported: sanitizedList.length,
        savedToCloud: false,
        notice: 'Loaded locally while offline. Check Firebase connectivity and retry import.',
      };
    }
    handleFirestoreError(error, OperationType.WRITE, COLLECTION_NAME);
  }
}

/* -------------------------------------------------------------------------- */
/*                       Support Admin Storage & Sync                         */
/* -------------------------------------------------------------------------- */

export function readSupportAdminsFromLocalCache(): SupportAdmin[] {
  try {
    const raw = window.localStorage.getItem(SUPPORT_LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is SupportAdmin =>
          s &&
          typeof s.id === 'string' &&
          typeof s.phone === 'string' &&
          typeof s.password === 'string'
      )
      .map((s) => ({
        id: s.id,
        phone: s.phone,
        password: s.password,
        createdAt:
          typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export function saveSupportAdminsToLocalCache(list: SupportAdmin[]): void {
  try {
    window.localStorage.setItem(SUPPORT_LOCAL_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota issues.
  }
}

export function subscribeToSupportAdmins(callbacks: {
  onData: (admins: SupportAdmin[]) => void;
}): Unsubscribe {
  const db = getDb();
  const q = query(
    collection(db, SUPPORT_COLLECTION_NAME),
    limit(SUPPORT_QUERY_LIMIT)
  );
  let cancelled = false;

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      if (cancelled) return;
      const rows: SupportAdmin[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        rows.push({
          id: docSnap.id,
          phone: typeof d.phone === 'string' ? d.phone : '',
          password: typeof d.password === 'string' ? d.password : '',
          createdAt:
            typeof d.createdAt === 'string'
              ? d.createdAt
              : new Date().toISOString(),
        });
      });
      rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      saveSupportAdminsToLocalCache(rows);
      callbacks.onData(rows);
    },
    (error) => {
      if (cancelled) return;
      console.warn('Support admins listener fell back to local cache:', error);
      callbacks.onData(readSupportAdminsFromLocalCache());
    }
  );

  return () => {
    cancelled = true;
    unsubscribe();
  };
}

export async function upsertSupportAdmin(
  phoneInput: string,
  passwordInput: string,
  existingList: SupportAdmin[]
): Promise<{ admin: SupportAdmin; savedToCloud: boolean; notice?: string }> {
  const validation = validateSupportAdminRecord({
    phone: phoneInput,
    password: passwordInput,
  });
  if (!validation.valid) {
    const firstError =
      validation.errors.phone ||
      validation.errors.password ||
      'Invalid support admin credentials.';
    throw new Error(firstError);
  }

  const { phone, password } = validation.sanitized;
  const id = makeSupportAdminId(phone);
  const existing = existingList.find((s) => s.id === id);
  const createdAt = existing?.createdAt || new Date().toISOString();

  const record: SupportAdmin = { id, phone, password, createdAt };
  const nextLocal = [record, ...existingList.filter((s) => s.id !== id)].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
  saveSupportAdminsToLocalCache(nextLocal);

  try {
    await setDoc(doc(getDb(), SUPPORT_COLLECTION_NAME, id), {
      phone,
      password,
      createdAt,
    });
    return { admin: record, savedToCloud: true };
  } catch (error) {
    if (isQuotaError(error)) {
      return {
        admin: record,
        savedToCloud: false,
        notice: 'Saved locally. Firestore daily quota exceeded.',
      };
    }
    if (isOfflineError(error)) {
      return {
        admin: record,
        savedToCloud: false,
        notice: 'Saved locally while offline.',
      };
    }
    handleFirestoreError(error, OperationType.WRITE, `${SUPPORT_COLLECTION_NAME}/${id}`);
  }
}

export async function deleteSupportAdmin(
  id: string,
  existingList: SupportAdmin[]
): Promise<{ deletedFromCloud: boolean; notice?: string }> {
  saveSupportAdminsToLocalCache(existingList.filter((s) => s.id !== id));

  try {
    await deleteDoc(doc(getDb(), SUPPORT_COLLECTION_NAME, id));
    return { deletedFromCloud: true };
  } catch (error) {
    if (isQuotaError(error)) {
      return {
        deletedFromCloud: false,
        notice: 'Deleted locally. Firestore daily quota exceeded.',
      };
    }
    if (isOfflineError(error)) {
      return {
        deletedFromCloud: false,
        notice: 'Deleted locally while offline.',
      };
    }
    handleFirestoreError(error, OperationType.DELETE, `${SUPPORT_COLLECTION_NAME}/${id}`);
  }
}

/* -------------------------------------------------------------------------- */
/*                               Login Verification                           */
/* -------------------------------------------------------------------------- */

export interface LoginResult {
  ok: boolean;
  role?: 'admin' | 'support' | 'customer';
  customer?: Customer;
  supportPhone?: string;
  error?: string;
}

const ADMIN_PASSWORD_SHA256 =
  '1608ac168d9efa8eec00ea041cb84b0296a27dec8367241a2965581fb1187827';

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verifies login credentials in order:
 * 1. Main Admin (`admin` + configured password hash)
 * 2. Support Admin (Phone Number + 6-digit password in `support_admins`) -> read-only panel
 * 3. Legacy customer login (if a customer still has a 6-digit password set)
 */
export async function verifyLoginCredentials(
  identifierInput: string,
  passwordInput: string
): Promise<LoginResult> {
  const identifier = identifierInput.trim();
  const password = passwordInput.trim();

  if (!identifier || !password) {
    return {
      ok: false,
      error: 'Please enter both your Phone Number / Username and Password.',
    };
  }

  // 1. Main Admin Login
  if (identifier === 'admin') {
    const hash = await sha256Hex(password);
    if (hash === ADMIN_PASSWORD_SHA256) {
      return { ok: true, role: 'admin' };
    }
    return { ok: false, error: 'Incorrect admin password.' };
  }

  const normalizedPhone = normalizePhone(identifier);

  // 2. Support Admin Login check (Firestore first, then local cache)
  let matchedSupport: SupportAdmin | null = null;
  let checkedCloud = false;

  try {
    const sq = query(
      collection(getDb(), SUPPORT_COLLECTION_NAME),
      where('phone', '==', normalizedPhone),
      limit(1)
    );
    const supportSnap = await getDocs(sq);
    checkedCloud = true;
    if (!supportSnap.empty) {
      const docSnap = supportSnap.docs[0];
      const d = docSnap.data();
      matchedSupport = {
        id: docSnap.id,
        phone: typeof d.phone === 'string' ? d.phone : '',
        password: typeof d.password === 'string' ? d.password : '',
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
      };
    }
  } catch (error) {
    console.warn('Firestore support admin lookup failed, checking local cache:', error);
    checkedCloud = false;
  }

  if (!matchedSupport) {
    const localSupports = readSupportAdminsFromLocalCache();
    const localSup = localSupports.find(
      (s) => normalizePhone(s.phone) === normalizedPhone
    );
    if (localSup) {
      matchedSupport = localSup;
    }
  }

  if (matchedSupport) {
    if (matchedSupport.password === password) {
      return {
        ok: true,
        role: 'support',
        supportPhone: matchedSupport.phone,
      };
    }
    return {
      ok: false,
      error: 'Incorrect 6-digit password. Please check your PIN and try again.',
    };
  }

  // 3. Fallback check for legacy customer login
  let matchedCustomer: Customer | null = null;
  try {
    const q = query(
      collection(getDb(), COLLECTION_NAME),
      where('phone', '==', normalizedPhone),
      limit(1)
    );
    const snap = await getDocs(q);
    checkedCloud = true;
    if (!snap.empty) {
      const docSnap = snap.docs[0];
      const d = docSnap.data();
      matchedCustomer = {
        id: docSnap.id,
        name: typeof d.name === 'string' ? d.name : '',
        phone: typeof d.phone === 'string' ? d.phone : '',
        username: typeof d.username === 'string' ? d.username : '',
        zone: typeof d.zone === 'string' ? d.zone : '',
        password: typeof d.password === 'string' ? d.password : '',
      };
    }
  } catch (error) {
    console.warn('Firestore customer login lookup failed:', error);
  }

  if (!matchedCustomer) {
    const localList = await loadPreloadedLocalCustomers();
    const localMatch = localList.find(
      (c) => normalizePhone(c.phone) === normalizedPhone && normalizedPhone !== ''
    );
    if (localMatch) {
      matchedCustomer = localMatch;
    } else if (!checkedCloud) {
      return {
        ok: false,
        error: 'Unable to reach Firebase and no local account matched this phone number.',
      };
    }
  }

  if (matchedCustomer && matchedCustomer.password && matchedCustomer.password === password) {
    return {
      ok: true,
      role: 'customer',
      customer: matchedCustomer,
    };
  }

  return {
    ok: false,
    error: 'Invalid phone number or 6-digit password.',
  };
}
