/**
 * Strict Customer Data Schema in exact serial order:
 * 1. name (Customer Full Name)
 * 2. phone (Mobile number, e.g. 01708696300 - optional for legacy rows like Md Lavlu)
 * 3. username (PPPoE Username, e.g. kr009)
 * 4. zone (Area/Location, e.g. Mohon miyar notun hat)
 * + internal auth field: password (6-digit numeric PIN for customer login)
 */
export interface CustomerRecord {
  name: string;
  phone: string;
  username: string;
  zone: string;
  password: string;
}

export interface Customer extends CustomerRecord {
  id: string;
}

export interface AuthSession {
  role: 'admin' | 'support' | 'customer';
  customer?: Customer;
  supportPhone?: string;
}

export interface SupportAdminRecord {
  phone: string;
  password: string;
  createdAt: string;
}

export interface SupportAdmin extends SupportAdminRecord {
  id: string;
}

/**
 * Validation constants & regex patterns synchronized verbatim
 * with firebase-blueprint.json and firestore.rules.
 */
export const CUSTOMER_SCHEMA = {
  NAME_MIN: 1,
  NAME_MAX: 120,
  PHONE_MAX: 25,
  PHONE_REGEX: /^$|^[0-9+\-\s()]{5,25}$/,
  USERNAME_MIN: 1,
  USERNAME_MAX: 64,
  ZONE_MIN: 1,
  ZONE_MAX: 100,
  PASSWORD_MAX: 6,
  PASSWORD_REGEX: /^$|^[0-9]{6}$/,
  ID_MAX: 128,
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
} as const;

export const SUPPORT_ADMIN_SCHEMA = {
  PHONE_MIN: 5,
  PHONE_MAX: 25,
  PHONE_REGEX: /^[0-9+\-\s()]{5,25}$/,
  PASSWORD_LENGTH: 6,
  PASSWORD_REGEX: /^[0-9]{6}$/,
} as const;

export const BUNDLED_CSV_PATH = '/assets/aistudio/cleaned_customers__1__3424224b.csv';

/**
 * Normalizes phone numbers by trimming spaces so login comparisons stay reliable.
 */
export function normalizePhone(value: string): string {
  return value.trim();
}

/**
 * Creates a deterministic, rule-compliant Firestore document ID for a Support Admin.
 */
export function makeSupportAdminId(phone: string): string {
  const cleaned = phone.replace(/[^a-zA-Z0-9]/g, '').slice(0, 40);
  return `sup_${cleaned || Date.now().toString(36)}`;
}

/**
 * Validates Support Admin phone number and 6-digit password.
 */
export function validateSupportAdminRecord(input: {
  phone: string;
  password: string;
}): {
  valid: boolean;
  errors: { phone?: string; password?: string };
  sanitized: { phone: string; password: string };
} {
  const phone = normalizePhone(input.phone).slice(0, SUPPORT_ADMIN_SCHEMA.PHONE_MAX);
  const password = input.password.trim().slice(0, SUPPORT_ADMIN_SCHEMA.PASSWORD_LENGTH);
  const errors: { phone?: string; password?: string } = {};

  if (!SUPPORT_ADMIN_SCHEMA.PHONE_REGEX.test(phone)) {
    errors.phone = 'Enter a valid phone number (5–25 digits).';
  }
  if (!SUPPORT_ADMIN_SCHEMA.PASSWORD_REGEX.test(password)) {
    errors.password = 'Password must be exactly 6 digits (0–9).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: { phone, password },
  };
}

/**
 * Creates a deterministic, rule-compliant Firestore document ID
 * from a customer's PPPoE username. Non-alphanumeric chars (like dots in `kr2..`)
 * are replaced with underscores while preserving uniqueness.
 */
export function makeCustomerId(username: string, fallbackSeed?: string): string {
  const cleaned = username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 100);
  if (cleaned.length > 0) {
    return `cust_${cleaned}`;
  }
  const suffix = (fallbackSeed || Date.now().toString(36))
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40);
  return `cust_${suffix}`;
}

/**
 * Validates and sanitizes a customer record against the blueprint constraints.
 */
export function validateCustomerRecord(input: CustomerRecord): {
  valid: boolean;
  errors: Partial<Record<keyof CustomerRecord, string>>;
  sanitized: CustomerRecord;
} {
  const sanitized: CustomerRecord = {
    name: input.name.trim().slice(0, CUSTOMER_SCHEMA.NAME_MAX),
    phone: normalizePhone(input.phone).slice(0, CUSTOMER_SCHEMA.PHONE_MAX),
    username: input.username.trim().slice(0, CUSTOMER_SCHEMA.USERNAME_MAX),
    zone: input.zone.trim().slice(0, CUSTOMER_SCHEMA.ZONE_MAX),
    password: input.password.trim().slice(0, CUSTOMER_SCHEMA.PASSWORD_MAX),
  };

  const errors: Partial<Record<keyof CustomerRecord, string>> = {};

  if (sanitized.name.length < CUSTOMER_SCHEMA.NAME_MIN) {
    errors.name = 'Customer name is required.';
  }

  if (sanitized.phone && !CUSTOMER_SCHEMA.PHONE_REGEX.test(sanitized.phone)) {
    errors.phone = 'Enter a valid phone number (5–25 digits) or leave blank.';
  }

  if (sanitized.username.length < CUSTOMER_SCHEMA.USERNAME_MIN) {
    errors.username = 'PPPoE username is required.';
  }

  if (sanitized.zone.length < CUSTOMER_SCHEMA.ZONE_MIN) {
    errors.zone = 'Zone is required.';
  }

  if (sanitized.password && !CUSTOMER_SCHEMA.PASSWORD_REGEX.test(sanitized.password)) {
    errors.password = 'Password must be exactly 6 digits (0–9) or left blank.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized,
  };
}

/**
 * Splits a single CSV line safely respecting double-quoted fields.
 */
function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses a customer CSV file into validated Customer objects.
 * Supports header columns: Name, Mobile/Phone Number/Phone, Username, Zone, Password (optional).
 * Gracefully allows blank phone numbers (e.g., Md Lavlu / kr179 / Kajikenda giram).
 */
export function parseCsvCustomers(csvText: string): Customer[] {
  const cleanedText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanedText) return [];

  const lines = cleanedText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const headerCells = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader =
    headerCells.includes('name') ||
    headerCells.includes('username') ||
    headerCells.includes('mobile') ||
    headerCells.includes('phone') ||
    headerCells.includes('phone number');

  let nameIdx = 0;
  let phoneIdx = 1;
  let usernameIdx = 2;
  let zoneIdx = 3;
  let passwordIdx = 4;

  if (hasHeader) {
    const findIdx = (candidates: string[]) =>
      headerCells.findIndex((h) => candidates.includes(h));

    const foundName = findIdx(['name', 'full name', 'customer name']);
    const foundPhone = findIdx(['mobile', 'phone', 'phone number', 'mobile number', 'contact']);
    const foundUsername = findIdx(['username', 'pppoe username', 'user', 'id']);
    const foundZone = findIdx(['zone', 'area', 'location']);
    const foundPassword = findIdx(['password', 'pin', '6-digit password', 'login pin']);

    if (foundName !== -1) nameIdx = foundName;
    if (foundPhone !== -1) phoneIdx = foundPhone;
    if (foundUsername !== -1) usernameIdx = foundUsername;
    if (foundZone !== -1) zoneIdx = foundZone;
    passwordIdx = foundPassword;
  }

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const usedIds = new Set<string>();
  const customers: Customer[] = [];

  dataLines.forEach((line, index) => {
    const cols = splitCsvLine(line);
    const rawName = (cols[nameIdx] ?? '').trim();
    const rawPhone = (cols[phoneIdx] ?? '').trim();
    const rawUsername = (cols[usernameIdx] ?? '').trim();
    const rawZone = (cols[zoneIdx] ?? '').trim();
    const rawPassword =
      passwordIdx !== -1 ? (cols[passwordIdx] ?? '').trim() : '';

    if (!rawName && !rawUsername) return;

    const safePassword = CUSTOMER_SCHEMA.PASSWORD_REGEX.test(rawPassword)
      ? rawPassword
      : '';
    const safePhone = CUSTOMER_SCHEMA.PHONE_REGEX.test(rawPhone) ? rawPhone : '';

    let docId = makeCustomerId(rawUsername, `row_${index + 1}`);
    if (usedIds.has(docId)) {
      let counter = 2;
      while (usedIds.has(`${docId}_${counter}`)) {
        counter++;
      }
      docId = `${docId}_${counter}`;
    }
    usedIds.add(docId);

    customers.push({
      id: docId,
      name: (rawName || rawUsername).slice(0, CUSTOMER_SCHEMA.NAME_MAX),
      phone: safePhone.slice(0, CUSTOMER_SCHEMA.PHONE_MAX),
      username: (rawUsername || `user_${index + 1}`).slice(0, CUSTOMER_SCHEMA.USERNAME_MAX),
      zone: (rawZone || 'Unassigned').slice(0, CUSTOMER_SCHEMA.ZONE_MAX),
      password: safePassword,
    });
  });

  return customers;
}

/**
 * Generates a secure random 6-digit numeric login PIN.
 */
export function generateSixDigitPin(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return String(num);
}

/**
 * Formats customers back to CSV in strict serial order.
 */
export function customersToCsv(customers: Customer[]): string {
  const escape = (val: string) => {
    if (/[",\n\r]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  const header = 'Name,Mobile,Username,Zone,Password';
  const rows = customers.map((c) =>
    [c.name, c.phone, c.username, c.zone, c.password].map(escape).join(',')
  );
  return [header, ...rows].join('\n');
}
