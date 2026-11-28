import type { FirebaseOptions } from "firebase/app";

export interface HybridFirebaseSettings {
  firebaseConfig: FirebaseOptions;
  recaptchaEnterpriseSiteKey?: string;
  useAppCheckDebugToken?: boolean;
  appCheckDebugToken?: string;
}

const STORAGE_KEY = "manhwa_hybrid_firebase_settings_v1";

export function getEnvFirebaseConfig(): FirebaseOptions {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
  };
}

export function loadFirebaseSettings(): HybridFirebaseSettings {
  const envCfg = getEnvFirebaseConfig();
  const base: HybridFirebaseSettings = {
    firebaseConfig: envCfg,
    recaptchaEnterpriseSiteKey:
      process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY || "",
    useAppCheckDebugToken:
      process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG === "true" || true,
    appCheckDebugToken:
      process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN || "",
  };

  if (typeof window === "undefined") return base;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<HybridFirebaseSettings>;
    return {
      firebaseConfig: {
        ...envCfg,
        ...(parsed.firebaseConfig || {}),
      },
      recaptchaEnterpriseSiteKey:
        parsed.recaptchaEnterpriseSiteKey ?? base.recaptchaEnterpriseSiteKey,
      useAppCheckDebugToken:
        parsed.useAppCheckDebugToken ?? base.useAppCheckDebugToken,
      appCheckDebugToken:
        parsed.appCheckDebugToken ?? base.appCheckDebugToken,
    };
  } catch {
    return base;
  }
}

export function saveFirebaseSettings(settings: HybridFirebaseSettings): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function clearFirebaseSettingsOverride(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function isFirebaseConfigured(cfg?: FirebaseOptions): boolean {
  const c = cfg || loadFirebaseSettings().firebaseConfig;
  return Boolean(c.apiKey && c.projectId && c.appId);
}
