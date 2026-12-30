import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import { loadActiveFirebaseConfig, type FirebaseProjectConfig } from './firebaseConfig';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let activeApp: FirebaseApp | null = null;
let activeDb: Firestore | null = null;
let activeAuth: Auth | null = null;
let activeIsCustom = false;
let activeConfigSnapshot: FirebaseProjectConfig | null = null;

function initFirebase() {
  const { config, isCustom } = loadActiveFirebaseConfig();
  activeConfigSnapshot = config;
  activeIsCustom = isCustom;

  const existingApps = getApps();
  if (existingApps.length > 0 && !activeApp) {
    activeApp = existingApps[0];
  } else if (!activeApp) {
    activeApp = initializeApp(config);
  }

  // Always pass explicit firestoreDatabaseId for AI Studio provisioned Enterprise DB;
  // custom user projects may omit it to use (default).
  activeDb = config.firestoreDatabaseId
    ? getFirestore(activeApp, config.firestoreDatabaseId)
    : getFirestore(activeApp);
  activeAuth = getAuth(activeApp);
}

initFirebase();

export function getDb(): Firestore {
  if (!activeDb) initFirebase();
  return activeDb!;
}

export function getFirebaseAuth(): Auth {
  if (!activeAuth) initFirebase();
  return activeAuth!;
}

export function getActiveConfigMeta() {
  if (!activeConfigSnapshot) initFirebase();
  return {
    config: activeConfigSnapshot!,
    isCustom: activeIsCustom,
  };
}

export async function reinitializeFirebase(): Promise<void> {
  if (activeApp) {
    try {
      await deleteApp(activeApp);
    } catch {
      // Ignore cleanup errors on switch.
    }
    activeApp = null;
    activeDb = null;
    activeAuth = null;
  }
  initFirebase();
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const auth = activeAuth;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded');
}

export function isOfflineError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('the client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('failed to get document because the client is offline')
  );
}

/**
 * Startup connectivity check per Firebase integration guidelines.
 * Permission-denied on test/connection confirms the backend is reachable.
 */
export async function testConnection(): Promise<{
  reachable: boolean;
  offline: boolean;
}> {
  try {
    await getDocFromServer(doc(getDb(), 'test', 'connection'));
    return { reachable: true, offline: false };
  } catch (error) {
    if (isOfflineError(error)) {
      console.error('Please check your Firebase configuration.');
      return { reachable: false, offline: true };
    }
    return { reachable: true, offline: false };
  }
}

export const db = getDb();
export const auth = getFirebaseAuth();
