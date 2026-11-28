"use client";

import { initializeApp, getApps, deleteApp, type FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  CustomProvider,
  type AppCheck,
} from "firebase/app-check";
import {
  getAI,
  GoogleAIBackend,
  type AI,
} from "firebase/ai";
import {
  getRemoteConfig,
  fetchAndActivate,
  getValue,
  type RemoteConfig,
} from "firebase/remote-config";
import {
  getAuth,
  signInAnonymously,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as fbSignOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
  type Firestore,
} from "firebase/firestore";
import { isFirebaseConfigured, loadFirebaseSettings } from "./config";

export interface RemoteHybridRules {
  defaultInferenceMode: "prefer_on_device" | "only_on_device" | "prefer_in_cloud" | "only_in_cloud";
  cloudFallbackModel: string;
  maxWordsPerPanel: number;
  enableSfxStripper: boolean;
  narrationSystemPrompt: string;
  source: "remote_config" | "defaults";
}

export const DEFAULT_REMOTE_RULES: RemoteHybridRules = {
  defaultInferenceMode: "prefer_on_device",
  cloudFallbackModel: "gemini-3.8-flash-lite",
  maxWordsPerPanel: 42,
  enableSfxStripper: true,
  narrationSystemPrompt:
    "You are an expert webtoon and comic recap narrator. Convert noisy speech-bubble OCR into vivid, concise third-person narration suitable for spoken audio and accessibility screen readers. Strip sound-effect clutter, preserve character intent, and keep each panel punchy.",
  source: "defaults",
};

interface FirebaseBundle {
  app: FirebaseApp;
  appCheck: AppCheck | null;
  appCheckMode: "recaptcha_enterprise" | "debug_token" | "uninitialized";
  ai: AI;
  remoteConfig: RemoteConfig | null;
  auth: Auth;
  db: Firestore;
}

let cachedBundle: FirebaseBundle | null = null;

declare global {
  interface Window {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  }
}

export function getFirebaseBundle(forceReinit = false): FirebaseBundle | null {
  if (typeof window === "undefined") return null;
  if (cachedBundle && !forceReinit) return cachedBundle;

  const settings = loadFirebaseSettings();
  if (!isFirebaseConfigured(settings.firebaseConfig)) {
    return null;
  }

  if (forceReinit) {
    cachedBundle = null;
    for (const existing of getApps()) {
      deleteApp(existing).catch(() => {});
    }
  }

  const app =
    getApps().find((a) => a.name === "manhwa-hybrid-ai") ||
    initializeApp(settings.firebaseConfig, "manhwa-hybrid-ai");

  // 1. Firebase App Check (Required by Firebase AI Logic; debug tokens supported for judging)
  let appCheck: AppCheck | null = null;
  let appCheckMode: FirebaseBundle["appCheckMode"] = "uninitialized";

  try {
    if (settings.useAppCheckDebugToken) {
      (self as unknown as Window).FIREBASE_APPCHECK_DEBUG_TOKEN =
        settings.appCheckDebugToken && settings.appCheckDebugToken.trim().length > 0
          ? settings.appCheckDebugToken.trim()
          : true;
    }

    const siteKey =
      settings.recaptchaEnterpriseSiteKey?.trim() ||
      "6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI";

    if (settings.recaptchaEnterpriseSiteKey?.trim() || settings.useAppCheckDebugToken) {
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
      appCheckMode = settings.useAppCheckDebugToken
        ? "debug_token"
        : "recaptcha_enterprise";
    } else {
      appCheck = initializeAppCheck(app, {
        provider: new CustomProvider({
          getToken: async () => ({
            token: "unconfigured-appcheck",
            expireTimeMillis: Date.now() + 60 * 60 * 1000,
          }),
        }),
        isTokenAutoRefreshEnabled: false,
      });
      appCheckMode = "debug_token";
    }
  } catch {
    // Already initialized on hot reload
    appCheckMode = settings.useAppCheckDebugToken
      ? "debug_token"
      : "recaptcha_enterprise";
  }

  // 2. Firebase AI Logic (GoogleAIBackend — supports Chrome Gemini Nano 4 + Gemini Cloud fallback)
  const ai = getAI(app, { backend: new GoogleAIBackend() });

  // 3. Firebase Remote Config
  let remoteConfig: RemoteConfig | null = null;
  try {
    remoteConfig = getRemoteConfig(app);
    remoteConfig.settings.minimumFetchIntervalMillis = 60_000;
    remoteConfig.defaultConfig = {
      default_inference_mode: DEFAULT_REMOTE_RULES.defaultInferenceMode,
      cloud_fallback_model: DEFAULT_REMOTE_RULES.cloudFallbackModel,
      max_words_per_panel: DEFAULT_REMOTE_RULES.maxWordsPerPanel,
      enable_sfx_stripper: DEFAULT_REMOTE_RULES.enableSfxStripper,
      narration_system_prompt: DEFAULT_REMOTE_RULES.narrationSystemPrompt,
    };
  } catch {
    remoteConfig = null;
  }

  // 4. Firebase Authentication & Cloud Firestore
  const auth = getAuth(app);
  const db = getFirestore(app);

  cachedBundle = {
    app,
    appCheck,
    appCheckMode,
    ai,
    remoteConfig,
    auth,
    db,
  };
  return cachedBundle;
}

export async function loadRemoteHybridRules(): Promise<RemoteHybridRules> {
  const bundle = getFirebaseBundle();
  if (!bundle?.remoteConfig) return DEFAULT_REMOTE_RULES;

  try {
    await fetchAndActivate(bundle.remoteConfig);
    const modeRaw = getValue(bundle.remoteConfig, "default_inference_mode").asString();
    const validModes = [
      "prefer_on_device",
      "only_on_device",
      "prefer_in_cloud",
      "only_in_cloud",
    ] as const;
    const defaultInferenceMode = (validModes as readonly string[]).includes(modeRaw)
      ? (modeRaw as RemoteHybridRules["defaultInferenceMode"])
      : DEFAULT_REMOTE_RULES.defaultInferenceMode;

    return {
      defaultInferenceMode,
      cloudFallbackModel:
        getValue(bundle.remoteConfig, "cloud_fallback_model").asString() ||
        DEFAULT_REMOTE_RULES.cloudFallbackModel,
      maxWordsPerPanel:
        Number(getValue(bundle.remoteConfig, "max_words_per_panel").asNumber()) ||
        DEFAULT_REMOTE_RULES.maxWordsPerPanel,
      enableSfxStripper:
        getValue(bundle.remoteConfig, "enable_sfx_stripper").asBoolean(),
      narrationSystemPrompt:
        getValue(bundle.remoteConfig, "narration_system_prompt").asString() ||
        DEFAULT_REMOTE_RULES.narrationSystemPrompt,
      source: "remote_config",
    };
  } catch {
    return DEFAULT_REMOTE_RULES;
  }
}

export async function ensureAnonymousOrCurrentUser(): Promise<User | null> {
  const bundle = getFirebaseBundle();
  if (!bundle) return null;
  if (bundle.auth.currentUser) return bundle.auth.currentUser;
  const cred = await signInAnonymously(bundle.auth);
  return cred.user;
}

export async function signInWithGooglePopup(): Promise<User | null> {
  const bundle = getFirebaseBundle();
  if (!bundle) throw new Error("Firebase is not configured yet.");
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(bundle.auth, provider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  const bundle = getFirebaseBundle();
  if (!bundle) return;
  await fbSignOut(bundle.auth);
}

export function subscribeAuthUser(cb: (user: User | null) => void): () => void {
  const bundle = getFirebaseBundle();
  if (!bundle) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(bundle.auth, cb);
}

export interface SavedHybridProject {
  id: string;
  title: string;
  narrationStyle: string;
  inferenceMode: string;
  panels: Array<{
    id: string;
    title: string;
    rawOcr: string;
    cleanedOcr: string;
    recapLine: string;
    visionNote?: string;
    holdSeconds: number;
    lastSource?: string;
  }>;
  arcSummary?: string;
  telemetry: {
    onDeviceCalls: number;
    inCloudCalls: number;
    avgLatencyMs: number;
    tokensSaved: number;
  };
  uid?: string;
  updatedAtIso: string;
}

export async function saveProjectToFirestore(
  project: SavedHybridProject
): Promise<{ savedTo: "firestore" | "local_fallback"; docId: string }> {
  const bundle = getFirebaseBundle();
  if (!bundle) {
    if (typeof window !== "undefined") {
      const existing = loadLocalFallbackProjects().filter((p) => p.id !== project.id);
      window.localStorage.setItem(
        "manhwa_hybrid_saved_projects_v1",
        JSON.stringify([project, ...existing].slice(0, 20))
      );
    }
    return { savedTo: "local_fallback", docId: project.id };
  }

  const user = await ensureAnonymousOrCurrentUser().catch(() => null);
  if (!user?.uid) {
    if (typeof window !== "undefined") {
      const existing = loadLocalFallbackProjects().filter((p) => p.id !== project.id);
      window.localStorage.setItem(
        "manhwa_hybrid_saved_projects_v1",
        JSON.stringify([project, ...existing].slice(0, 20))
      );
    }
    return { savedTo: "local_fallback", docId: project.id };
  }

  const sanitizedPanels = project.panels.map((p) => {
    const item: Record<string, string | number> = {
      id: p.id,
      title: p.title,
      rawOcr: p.rawOcr || "",
      cleanedOcr: p.cleanedOcr || "",
      recapLine: p.recapLine || "",
      holdSeconds: Number(p.holdSeconds) || 3.2,
    };
    if (p.visionNote) item.visionNote = p.visionNote;
    if (p.lastSource) item.lastSource = p.lastSource;
    return item;
  });

  const ref = doc(collection(bundle.db, "hybrid_recap_projects"), project.id);
  await setDoc(
    ref,
    {
      id: project.id,
      uid: user.uid,
      title: project.title,
      narrationStyle: project.narrationStyle,
      inferenceMode: project.inferenceMode,
      panels: sanitizedPanels,
      arcSummary: project.arcSummary || "",
      telemetry: project.telemetry,
      updatedAtIso: project.updatedAtIso,
      updatedAtServer: serverTimestamp(),
    },
    { merge: true }
  );
  return { savedTo: "firestore", docId: project.id };
}

export function loadLocalFallbackProjects(): SavedHybridProject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("manhwa_hybrid_saved_projects_v1");
    return raw ? (JSON.parse(raw) as SavedHybridProject[]) : [];
  } catch {
    return [];
  }
}

export async function listSavedProjects(): Promise<SavedHybridProject[]> {
  const bundle = getFirebaseBundle();
  if (!bundle) return loadLocalFallbackProjects();
  try {
    const user = await ensureAnonymousOrCurrentUser().catch(() => null);
    if (!user?.uid) return loadLocalFallbackProjects();

    const q = query(
      collection(bundle.db, "hybrid_recap_projects"),
      where("uid", "==", user.uid),
      limit(15)
    );
    const snap = await getDocs(q);
    const out: SavedHybridProject[] = [];
    snap.forEach((d) => {
      out.push(d.data() as SavedHybridProject);
    });
    out.sort((a, b) => (b.updatedAtIso || "").localeCompare(a.updatedAtIso || ""));
    return out.length > 0 ? out : loadLocalFallbackProjects();
  } catch {
    return loadLocalFallbackProjects();
  }
}
