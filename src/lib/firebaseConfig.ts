import defaultFirebaseConfig from '../../firebase-applet-config.json';

export interface FirebaseProjectConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

const CUSTOM_CONFIG_STORAGE_KEY = 'netdesk_isp_custom_firebase_config_v1';

/**
 * Returns the active Firebase configuration.
 * Uses a custom config saved via Admin Panel -> Firebase Settings if present;
 * otherwise uses the auto-provisioned firebase-applet-config.json.
 */
export function loadActiveFirebaseConfig(): {
  config: FirebaseProjectConfig;
  isCustom: boolean;
} {
  try {
    const raw = window.localStorage.getItem(CUSTOM_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FirebaseProjectConfig>;
      if (parsed.apiKey && parsed.projectId && parsed.appId && parsed.authDomain) {
        return {
          config: {
            apiKey: parsed.apiKey.trim(),
            authDomain: parsed.authDomain.trim(),
            projectId: parsed.projectId.trim(),
            storageBucket: parsed.storageBucket?.trim() || '',
            messagingSenderId: parsed.messagingSenderId?.trim() || '',
            appId: parsed.appId.trim(),
            firestoreDatabaseId: parsed.firestoreDatabaseId?.trim() || undefined,
          },
          isCustom: true,
        };
      }
    }
  } catch {
    // Ignore malformed local override and fall back to provisioned config.
  }

  return {
    config: defaultFirebaseConfig as FirebaseProjectConfig,
    isCustom: false,
  };
}

export function getDefaultFirebaseConfig(): FirebaseProjectConfig {
  return defaultFirebaseConfig as FirebaseProjectConfig;
}

export function saveCustomFirebaseConfig(config: FirebaseProjectConfig): void {
  window.localStorage.setItem(CUSTOM_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export function clearCustomFirebaseConfig(): void {
  window.localStorage.removeItem(CUSTOM_CONFIG_STORAGE_KEY);
}
