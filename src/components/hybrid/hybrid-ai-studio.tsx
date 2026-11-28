"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Cpu,
  Cloud,
  ShieldCheck,
  Sliders,
  Database,
  UserCheck,
  Sparkles,
  Volume2,
  Upload,
  Download,
  Settings2,
  CheckCircle2,
  Loader2,
  Eye,
  Wand2,
  FolderOpen,
  LogOut,
} from "lucide-react";
import type { User } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  DEMO_COMIC_STRIPS,
  rasterizeToPngDataUrl,
  type DemoPanelItem,
} from "@/lib/demo-comics";
import {
  loadFirebaseSettings,
  saveFirebaseSettings,
  clearFirebaseSettingsOverride,
  isFirebaseConfigured,
} from "@/lib/firebase/config";
import {
  getFirebaseBundle,
  loadRemoteHybridRules,
  DEFAULT_REMOTE_RULES,
  ensureAnonymousOrCurrentUser,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeAuthUser,
  saveProjectToFirestore,
  listSavedProjects,
  type RemoteHybridRules,
  type SavedHybridProject,
} from "@/lib/firebase/services";
import {
  detectChromeNanoStatus,
  cleanPanelOcrHybrid,
  rewritePanelRecapHybrid,
  analyzePanelVisionCloud,
  synthesizeEpisodeArcHybrid,
  type HybridModeKey,
  type NarrationTone,
  type HybridCallTrace,
  type ChromeNanoAvailability,
} from "@/lib/firebase/hybrid-engine";

const MODE_OPTIONS: Array<{
  key: HybridModeKey;
  label: string;
  sub: string;
}> = [
  {
    key: "prefer_on_device",
    label: "Prefer On-Device",
    sub: "Gemini Nano 4 first → Cloud Gemini fallback",
  },
  {
    key: "only_on_device",
    label: "Only On-Device",
    sub: "100% local Chrome Nano 4 (offline/private)",
  },
  {
    key: "prefer_in_cloud",
    label: "Prefer Cloud",
    sub: "Cloud Gemini first → Nano 4 fallback",
  },
  {
    key: "only_in_cloud",
    label: "Only Cloud",
    sub: "Force Cloud Gemini via Firebase AI Logic",
  },
];

const TONE_OPTIONS: Array<{ key: NarrationTone; label: string }> = [
  { key: "dramatic", label: "Dramatic Storyteller" },
  { key: "concise", label: "Fast Beat Recap" },
  { key: "first_person", label: "1st-Person Protagonist" },
  { key: "accessibility", label: "Accessibility Audio-Desc" },
];

export function HybridAiStudio({ onBackToExplore }: { onBackToExplore?: () => void }) {
  const { toast } = useToast();

  // Strip & Panels State
  const [selectedStripId, setSelectedStripId] = useState<string>(DEMO_COMIC_STRIPS[0].id);
  const [seriesTitle, setSeriesTitle] = useState<string>(DEMO_COMIC_STRIPS[0].title);
  const [panels, setPanels] = useState<DemoPanelItem[]>(DEMO_COMIC_STRIPS[0].panels);
  const [arcSummary, setArcSummary] = useState<string>("");

  // Hybrid AI Controls
  const [mode, setMode] = useState<HybridModeKey>("prefer_on_device");
  const [tone, setTone] = useState<NarrationTone>("dramatic");
  const [rules, setRules] = useState<RemoteHybridRules>(DEFAULT_REMOTE_RULES);
  const [nanoStatus, setNanoStatus] = useState<{
    status: ChromeNanoAvailability;
    detail: string;
  }>({ status: "unavailable", detail: "Checking Chrome Gemini Nano 4…" });

  // Firebase Platform State
  const [fbConfigured, setFbConfigured] = useState<boolean>(false);
  const [appCheckMode, setAppCheckMode] = useState<string>("uninitialized");
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [configOpen, setConfigOpen] = useState<boolean>(false);
  const [savedOpen, setSavedOpen] = useState<boolean>(false);
  const [savedProjects, setSavedProjects] = useState<SavedHybridProject[]>([]);

  // Config Modal Form
  const [cfgApiKey, setCfgApiKey] = useState("");
  const [cfgAuthDomain, setCfgAuthDomain] = useState("");
  const [cfgProjectId, setCfgProjectId] = useState("");
  const [cfgAppId, setCfgAppId] = useState("");
  const [cfgRecaptchaKey, setCfgRecaptchaKey] = useState("");
  const [cfgUseDebug, setCfgUseDebug] = useState(true);
  const [cfgDebugToken, setCfgDebugToken] = useState("");
  const [rawJsonPaste, setRawJsonPaste] = useState("");

  // Execution & Telemetry State
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [traces, setTraces] = useState<HybridCallTrace[]>([]);

  const refreshFirebaseAndNano = useCallback(async (forceReinit = false) => {
    const nano = await detectChromeNanoStatus();
    setNanoStatus(nano);

    const settings = loadFirebaseSettings();
    setCfgApiKey(settings.firebaseConfig.apiKey || "");
    setCfgAuthDomain(settings.firebaseConfig.authDomain || "");
    setCfgProjectId(settings.firebaseConfig.projectId || "");
    setCfgAppId(settings.firebaseConfig.appId || "");
    setCfgRecaptchaKey(settings.recaptchaEnterpriseSiteKey || "");
    setCfgUseDebug(settings.useAppCheckDebugToken ?? true);
    setCfgDebugToken(settings.appCheckDebugToken || "");

    const configured = isFirebaseConfigured(settings.firebaseConfig);
    setFbConfigured(configured);

    if (configured) {
      const bundle = getFirebaseBundle(forceReinit);
      setAppCheckMode(bundle?.appCheckMode || "uninitialized");
      const loadedRules = await loadRemoteHybridRules();
      setRules(loadedRules);
      setMode(loadedRules.defaultInferenceMode);
    } else {
      setAppCheckMode("uninitialized");
      setRules(DEFAULT_REMOTE_RULES);
    }
  }, []);

  useEffect(() => {
    refreshFirebaseAndNano(false);
  }, [refreshFirebaseAndNano]);

  useEffect(() => {
    if (!fbConfigured) return;
    const unsub = subscribeAuthUser((u) => setAuthUser(u));
    return () => unsub();
  }, [fbConfigured]);

  const telemetry = useMemo(() => {
    const onDeviceCalls = traces.filter(
      (t) => t.actualSource === "on_device" || t.actualSource === "chrome_nano_direct"
    ).length;
    const inCloudCalls = traces.filter((t) => t.actualSource === "in_cloud").length;
    const avgLatencyMs = traces.length
      ? Math.round(traces.reduce((acc, t) => acc + t.latencyMs, 0) / traces.length)
      : 0;
    const tokensSaved = traces
      .filter((t) => t.actualSource !== "in_cloud")
      .reduce((acc, t) => acc + t.estimatedTokens, 0);
    return { onDeviceCalls, inCloudCalls, avgLatencyMs, tokensSaved };
  }, [traces]);

  const recordTrace = useCallback((trace: HybridCallTrace) => {
    setTraces((prev) => [trace, ...prev].slice(0, 40));
  }, []);

  const handleSelectStrip = (stripId: string) => {
    const found = DEMO_COMIC_STRIPS.find((s) => s.id === stripId);
    if (!found) return;
    setSelectedStripId(found.id);
    setSeriesTitle(found.title);
    setPanels(found.panels.map((p) => ({ ...p })));
    setArcSummary("");
  };

  const handleUploadPanels = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    Promise.all(
      files.slice(0, 12).map(
        (file, i) =>
          new Promise<DemoPanelItem>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              resolve({
                id: `custom-${Date.now()}-${i}`,
                title: file.name.replace(/\.[^.]+$/, ""),
                visualCue: "User-uploaded comic panel.",
                rawOcr: "PASTE OR EXTRACT PANEL DIALOGUE HERE...",
                cleanedOcr: "",
                recapLine: "",
                holdSeconds: 3.2,
                imageUrl: String(reader.result),
              });
            };
            reader.onerror = () => reject(new Error("Read failed"));
            reader.readAsDataURL(file);
          })
      )
    )
      .then((uploaded) => {
        setSelectedStripId("custom");
        setSeriesTitle(`Custom Webtoon Strip (${uploaded.length} Panels)`);
        setPanels(uploaded);
        setArcSummary("");
        toast({
          title: "Panels loaded",
          description: `Loaded ${uploaded.length} panel(s) into the Hybrid AI Studio.`,
        });
      })
      .catch(() => {
        toast({
          title: "Upload failed",
          description: "Could not read one or more image files.",
          variant: "destructive",
        });
      });
  };

  const runSinglePanelHybrid = async (panelId: string) => {
    const target = panels.find((p) => p.id === panelId);
    if (!target) return;

    setBusyKey(`panel-${panelId}`);
    try {
      const ocrRes = await cleanPanelOcrHybrid({
        rawOcr: target.rawOcr,
        mode,
        rules,
      });
      recordTrace(ocrRes.trace);

      const recapRes = await rewritePanelRecapHybrid({
        panelTitle: target.title,
        cleanedDialogue: ocrRes.text,
        visualCue: target.visualCue,
        tone,
        mode,
        rules,
      });
      recordTrace(recapRes.trace);

      const words = recapRes.text.split(/\s+/).filter(Boolean).length;
      const computedHold = Math.max(2.2, Number((words / 2.6 + 0.6).toFixed(1)));

      setPanels((prev) =>
        prev.map((p) =>
          p.id === panelId
            ? {
                ...p,
                cleanedOcr: ocrRes.text,
                recapLine: recapRes.text,
                holdSeconds: computedHold,
                lastSource: recapRes.trace.actualSource,
                lastLatencyMs: ocrRes.trace.latencyMs + recapRes.trace.latencyMs,
              }
            : p
        )
      );
    } catch (err) {
      toast({
        title: "Hybrid AI call needs setup",
        description: err instanceof Error ? err.message : "Inference failed",
        variant: "destructive",
      });
      if (!fbConfigured) setConfigOpen(true);
    } finally {
      setBusyKey(null);
    }
  };

  const runPanelVision = async (panelId: string) => {
    const target = panels.find((p) => p.id === panelId);
    if (!target) return;

    setBusyKey(`vision-${panelId}`);
    try {
      const pngDataUrl = await rasterizeToPngDataUrl(target.imageUrl);
      const visRes = await analyzePanelVisionCloud({
        panelTitle: target.title,
        imageDataUrl: pngDataUrl,
        rules,
      });
      recordTrace(visRes.trace);
      setPanels((prev) =>
        prev.map((p) =>
          p.id === panelId
            ? {
                ...p,
                visionNote: visRes.text,
                visualCue: visRes.text,
              }
            : p
        )
      );
      toast({
        title: "Cloud Vision Complete",
        description: "Multimodal scene analysis added via Firebase AI Logic Cloud.",
      });
    } catch (err) {
      toast({
        title: "Cloud Vision requires Firebase config",
        description: err instanceof Error ? err.message : "Vision call failed",
        variant: "destructive",
      });
      if (!fbConfigured) setConfigOpen(true);
    } finally {
      setBusyKey(null);
    }
  };

  const runFullBatchPipeline = async () => {
    setBusyKey("batch-all");
    try {
      const updatedPanels: DemoPanelItem[] = [];
      for (const panel of panels) {
        const ocrRes = await cleanPanelOcrHybrid({
          rawOcr: panel.rawOcr,
          mode,
          rules,
        });
        recordTrace(ocrRes.trace);

        const recapRes = await rewritePanelRecapHybrid({
          panelTitle: panel.title,
          cleanedDialogue: ocrRes.text,
          visualCue: panel.visualCue,
          tone,
          mode,
          rules,
        });
        recordTrace(recapRes.trace);

        const words = recapRes.text.split(/\s+/).filter(Boolean).length;
        const computedHold = Math.max(2.2, Number((words / 2.6 + 0.6).toFixed(1)));

        const nextPanel: DemoPanelItem = {
          ...panel,
          cleanedOcr: ocrRes.text,
          recapLine: recapRes.text,
          holdSeconds: computedHold,
          lastSource: recapRes.trace.actualSource,
          lastLatencyMs: ocrRes.trace.latencyMs + recapRes.trace.latencyMs,
        };
        updatedPanels.push(nextPanel);
        setPanels((prev) =>
          prev.map((p) => (p.id === panel.id ? nextPanel : p))
        );
      }

      const arcRes = await synthesizeEpisodeArcHybrid({
        seriesTitle,
        panelRecaps: updatedPanels.map((p) => p.recapLine || p.rawOcr),
        mode,
        rules,
      });
      recordTrace(arcRes.trace);
      setArcSummary(arcRes.text);

      toast({
        title: "Hybrid AI Recap Complete",
        description: `Processed ${updatedPanels.length} panels + episode arc via ${mode}.`,
      });
    } catch (err) {
      toast({
        title: "Hybrid batch stopped",
        description: err instanceof Error ? err.message : "Inference error",
        variant: "destructive",
      });
      if (!fbConfigured) setConfigOpen(true);
    } finally {
      setBusyKey(null);
    }
  };

  const speakText = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.03;
    window.speechSynthesis.speak(utter);
  };

  const handleSaveFirestore = async () => {
    setBusyKey("save-firestore");
    try {
      const payload: SavedHybridProject = {
        id: `${selectedStripId}-${Date.now()}`,
        title: seriesTitle,
        narrationStyle: tone,
        inferenceMode: mode,
        panels: panels.map((p) => ({
          id: p.id,
          title: p.title,
          rawOcr: p.rawOcr,
          cleanedOcr: p.cleanedOcr,
          recapLine: p.recapLine,
          visionNote: p.visionNote,
          holdSeconds: p.holdSeconds,
          lastSource: p.lastSource,
        })),
        arcSummary,
        telemetry,
        updatedAtIso: new Date().toISOString(),
      };
      const res = await saveProjectToFirestore(payload);
      toast({
        title:
          res.savedTo === "firestore"
            ? "Synced to Cloud Firestore"
            : "Saved locally (connect Firebase for Cloud Firestore)",
        description: `Document ID: ${res.docId}`,
      });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Firestore error",
        variant: "destructive",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleOpenSaved = async () => {
    setSavedOpen(true);
    const list = await listSavedProjects();
    setSavedProjects(list);
  };

  const handleExportScript = () => {
    let cursor = 0;
    const srtBlocks = panels.map((p, idx) => {
      const start = formatSrtTime(cursor);
      cursor += p.holdSeconds;
      const end = formatSrtTime(cursor);
      const line = p.recapLine || p.cleanedOcr || p.rawOcr;
      return `${idx + 1}\n${start} --> ${end}\n${line}\n`;
    });
    const blob = new Blob([srtBlocks.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${seriesTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-hybrid-recap.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyPastedJson = () => {
    try {
      const extract = (key: string) => {
        const m = rawJsonPaste.match(new RegExp(`${key}\\s*:\\s*["']([^"']+)["']`));
        return m ? m[1] : "";
      };
      const parsedObj =
        rawJsonPaste.trim().startsWith("{") && rawJsonPaste.includes('"apiKey"')
          ? JSON.parse(rawJsonPaste)
          : null;

      setCfgApiKey(parsedObj?.apiKey || extract("apiKey") || cfgApiKey);
      setCfgAuthDomain(parsedObj?.authDomain || extract("authDomain") || cfgAuthDomain);
      setCfgProjectId(parsedObj?.projectId || extract("projectId") || cfgProjectId);
      setCfgAppId(parsedObj?.appId || extract("appId") || cfgAppId);
      toast({ title: "Parsed Firebase snippet", description: "Click Save & Initialize below." });
    } catch {
      toast({
        title: "Could not parse snippet",
        description: "Paste a standard firebaseConfig object or fill fields directly.",
        variant: "destructive",
      });
    }
  };

  const handleSaveConfig = async () => {
    saveFirebaseSettings({
      firebaseConfig: {
        apiKey: cfgApiKey.trim(),
        authDomain: cfgAuthDomain.trim(),
        projectId: cfgProjectId.trim(),
        appId: cfgAppId.trim(),
      },
      recaptchaEnterpriseSiteKey: cfgRecaptchaKey.trim(),
      useAppCheckDebugToken: cfgUseDebug,
      appCheckDebugToken: cfgDebugToken.trim(),
    });
    await refreshFirebaseAndNano(true);
    setConfigOpen(false);
    toast({
      title: "Firebase AI Logic initialized",
      description: "App Check, Remote Config, Auth, and Firestore are active.",
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Top Hero Banner + Firebase Architecture Status Bar */}
      <div className="rounded-2xl border border-[#F5D27A]/35 bg-[#160810]/95 p-5 sm:p-7 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-[#E11D48] text-white border-none text-[10px] font-mono uppercase tracking-widest">
                #BuildHybridAI 2026
              </Badge>
              <Badge variant="outline" className="border-[#F5D27A]/50 text-[#F5D27A] text-[10px] font-mono">
                Firebase AI Logic · Web (Chrome Gemini Nano 4)
              </Badge>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#FFF8F5] tracking-tight">
              Hybrid AI Webtoon Recap &amp; Accessibility Studio
            </h1>
            <p className="text-xs sm:text-sm text-[#FFF8F5]/75 leading-relaxed">
              Runs per-panel OCR repair and dramatic recap narration <strong className="text-[#F5D27A]">on-device in Chrome with Gemini Nano 4</strong> at zero cloud cost, while seamlessly falling back to <strong className="text-[#F5D27A]">Cloud Gemini via Firebase AI Logic</strong> for multimodal vision and long-arc synthesis. Secured by App Check, tuned via Remote Config, and synced with Firestore &amp; Auth.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBackToExplore && (
              <Button variant="outline" size="sm" onClick={onBackToExplore} className="border-white/15 text-xs">
                ← Full Video Pipeline
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenSaved}
              className="border-[#F5D27A]/35 text-[#F5D27A] text-xs"
            >
              <FolderOpen className="h-3.5 w-3.5 mr-1.5" />
              Saved Projects
            </Button>
            <Button
              size="sm"
              onClick={() => setConfigOpen(true)}
              className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-xs"
            >
              <Settings2 className="h-3.5 w-3.5 mr-1.5" />
              {fbConfigured ? "Firebase Connected" : "Connect Firebase"}
            </Button>
          </div>
        </div>

        {/* 5-Pillar Live Diagnostic Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-white/10">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-emerald-400" /> Gemini Nano 4
              </span>
              <span
                className={
                  nanoStatus.status === "available"
                    ? "text-emerald-400"
                    : nanoStatus.status === "downloadable"
                    ? "text-amber-300"
                    : "text-rose-300"
                }
              >
                {nanoStatus.status === "available"
                  ? "READY"
                  : nanoStatus.status === "downloadable"
                  ? "DOWNLOADABLE"
                  : "CLOUD FALLBACK"}
              </span>
            </div>
            <p className="text-[11px] text-white/65 line-clamp-2" title={nanoStatus.detail}>
              {nanoStatus.detail}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-sky-400" /> App Check
              </span>
              <span className={fbConfigured ? "text-emerald-400" : "text-amber-300"}>
                {fbConfigured ? appCheckMode.toUpperCase() : "PENDING CFG"}
              </span>
            </div>
            <p className="text-[11px] text-white/65 line-clamp-2">
              {fbConfigured
                ? "Attesting Firebase AI Logic requests (debug & reCAPTCHA supported)."
                : "Click Connect Firebase to activate App Check attestation."}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-purple-400" /> Remote Config
              </span>
              <span className="text-emerald-400">{rules.source.toUpperCase()}</span>
            </div>
            <p className="text-[11px] text-white/65 line-clamp-2">
              Cloud model: <code className="text-white/90">{rules.cloudFallbackModel}</code> · Max{" "}
              {rules.maxWordsPerPanel}w/panel
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-amber-300" /> Firebase Auth
              </span>
              {authUser ? (
                <button
                  type="button"
                  onClick={() => signOutFirebase()}
                  className="text-[10px] text-rose-300 hover:underline flex items-center gap-0.5"
                >
                  <LogOut className="h-2.5 w-2.5" /> Out
                </button>
              ) : null}
            </div>
            {authUser ? (
              <p className="text-[11px] text-emerald-300 truncate">
                {authUser.isAnonymous
                  ? `Anon (${authUser.uid.slice(0, 8)}…)`
                  : authUser.email || authUser.displayName}
              </p>
            ) : (
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (!fbConfigured) return setConfigOpen(true);
                    await ensureAnonymousOrCurrentUser();
                  }}
                  className="text-[10px] px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white"
                >
                  Guest Auth
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!fbConfigured) return setConfigOpen(true);
                    try {
                      await signInWithGooglePopup();
                    } catch (e) {
                      toast({
                        title: "Google Sign-In",
                        description: e instanceof Error ? e.message : "Failed",
                        variant: "destructive",
                      });
                    }
                  }}
                  className="text-[10px] px-2 py-0.5 rounded bg-[#F5D27A]/20 hover:bg-[#F5D27A]/30 text-[#F5D27A]"
                >
                  Google
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#F5D27A]/30 bg-[#240B17]/70 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-[#F5D27A]" /> Hybrid Telemetry
              </span>
              <span>{telemetry.avgLatencyMs}ms avg</span>
            </div>
            <p className="text-[11px] text-white/90 font-mono">
              <span className="text-emerald-400">{telemetry.onDeviceCalls} Nano</span> ·{" "}
              <span className="text-sky-300">{telemetry.inCloudCalls} Cloud</span> ·{" "}
              <span className="text-[#F5D27A]">{telemetry.tokensSaved} tok saved</span>
            </p>
          </div>
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="rounded-2xl border border-white/10 bg-card/90 p-5 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4 space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              1. Comic Source (Original Apache-2.0 or Upload)
            </label>
            <div className="flex gap-2">
              <select
                value={selectedStripId}
                onChange={(e) => handleSelectStrip(e.target.value)}
                className="flex-1 h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              >
                {DEMO_COMIC_STRIPS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
                {selectedStripId === "custom" && (
                  <option value="custom">Custom Uploaded Panels</option>
                )}
              </select>
              <label className="inline-flex items-center justify-center h-9 px-3 rounded-lg border border-[#F5D27A]/40 bg-[#1B0912] text-xs text-[#F5D27A] hover:bg-[#2A0E1C] cursor-pointer shrink-0">
                <Upload className="h-3.5 w-3.5 mr-1.5" />
                Upload
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="hidden"
                  onChange={handleUploadPanels}
                />
              </label>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              2. Firebase AI Logic InferenceMode
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {MODE_OPTIONS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMode(m.key)}
                  title={m.sub}
                  className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                    mode === m.key
                      ? "border-[#E11D48] bg-[#E11D48]/15 text-foreground"
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <div className="text-[11px] font-semibold leading-tight">{m.label}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              3. Recap / Accessibility Style
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {TONE_OPTIONS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTone(t.key)}
                  className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                    tone === t.key
                      ? "border-[#F5D27A] bg-[#F5D27A]/15 text-foreground"
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <div className="text-[11px] font-semibold leading-tight">{t.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
          <div className="text-xs text-muted-foreground">
            Active route:{" "}
            <code className="text-[#F5D27A] font-mono">
              getGenerativeModel(ai, &#123; mode: &quot;{mode}&quot; &#125;)
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExportScript} className="text-xs">
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Export .SRT
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSaveFirestore}
              disabled={busyKey !== null}
              className="border-[#F5D27A]/40 text-[#F5D27A] text-xs"
            >
              {busyKey === "save-firestore" ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Database className="h-3.5 w-3.5 mr-1.5" />
              )}
              Save to Firestore
            </Button>
            <Button
              size="sm"
              onClick={runFullBatchPipeline}
              disabled={busyKey !== null}
              className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-xs shadow-lg"
            >
              {busyKey === "batch-all" ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              )}
              Run Hybrid AI on All {panels.length} Panels
            </Button>
          </div>
        </div>
      </div>

      {/* Episode Arc Summary Output */}
      {arcSummary && (
        <div className="rounded-2xl border border-[#F5D27A]/40 bg-[#1B0912]/90 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-widest text-[#F5D27A]">
              Generated Episode Hook &amp; Arc Director Notes
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => speakText(arcSummary)}
              className="h-7 text-xs text-[#F5D27A]"
            >
              <Volume2 className="h-3.5 w-3.5 mr-1" /> Listen
            </Button>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[#FFF8F5]/90 leading-relaxed">
            {arcSummary}
          </pre>
        </div>
      )}

      {/* Panel-by-Panel Hybrid Workbench */}
      <div className="space-y-4">
        {panels.map((panel, index) => {
          const isPanelBusy = busyKey === `panel-${panel.id}`;
          const isVisionBusy = busyKey === `vision-${panel.id}`;
          return (
            <div
              key={panel.id}
              className="rounded-2xl border border-border bg-card/90 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
            >
              <div className="md:col-span-3 space-y-2">
                <div className="aspect-[3/4] rounded-xl overflow-hidden border border-[#F5D27A]/25 bg-black relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={panel.imageUrl}
                    alt={panel.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/80 text-[10px] font-mono text-[#F5D27A] border border-[#F5D27A]/30">
                    #{index + 1} · {panel.holdSeconds}s
                  </span>
                  {panel.lastSource && (
                    <span
                      className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold ${
                        panel.lastSource === "in_cloud"
                          ? "bg-sky-500/90 text-black"
                          : "bg-emerald-400/95 text-black"
                      }`}
                    >
                      {panel.lastSource === "in_cloud"
                        ? `CLOUD · ${panel.lastLatencyMs}ms`
                        : `ON-DEVICE NANO · ${panel.lastLatencyMs}ms`}
                    </span>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => runPanelVision(panel.id)}
                  disabled={busyKey !== null}
                  className="w-full text-[11px] h-8"
                >
                  {isVisionBusy ? (
                    <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                  ) : (
                    <Eye className="h-3 w-3 mr-1.5 text-sky-400" />
                  )}
                  Cloud Vision Analyze
                </Button>
              </div>

              <div className="md:col-span-9 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{panel.title}</h3>
                    <p className="text-xs text-muted-foreground">{panel.visualCue}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {panel.recapLine && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => speakText(panel.recapLine)}
                        className="h-8 text-xs"
                      >
                        <Volume2 className="h-3.5 w-3.5 mr-1" /> Preview Voice
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() => runSinglePanelHybrid(panel.id)}
                      disabled={busyKey !== null}
                      className="h-8 text-xs"
                    >
                      {isPanelBusy ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Hybrid Clean + Rewrite
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-muted-foreground">
                      Raw Bubble OCR Input (Editable)
                    </label>
                    <Textarea
                      value={panel.rawOcr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPanels((prev) =>
                          prev.map((p) => (p.id === panel.id ? { ...p, rawOcr: val } : p))
                        );
                      }}
                      rows={3}
                      className="text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-emerald-400">
                      Cleaned Dialogue (SFX Stripped &amp; Repaired)
                    </label>
                    <Textarea
                      value={panel.cleanedOcr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPanels((prev) =>
                          prev.map((p) =>
                            p.id === panel.id ? { ...p, cleanedOcr: val } : p
                          )
                        );
                      }}
                      placeholder="Click 'Hybrid Clean + Rewrite' to repair OCR…"
                      rows={3}
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-mono uppercase text-[#F5D27A]">
                    Final Recap / Accessibility Narration Line ({tone})
                  </label>
                  <Textarea
                    value={panel.recapLine}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPanels((prev) =>
                        prev.map((p) => (p.id === panel.id ? { ...p, recapLine: val } : p))
                      );
                    }}
                    placeholder="Generated narration appears here…"
                    rows={2}
                    className="text-xs sm:text-sm border-[#F5D27A]/30"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Execution Trace Log */}
      <div className="rounded-2xl border border-border bg-card/90 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Live Firebase AI Logic Execution Trace (`response.inferenceSource`)
            </h3>
            <p className="text-xs text-muted-foreground">
              Verifies whether each prompt executed locally on Chrome Gemini Nano 4 (`on_device`) or fell back to Cloud Gemini (`in_cloud`).
            </p>
          </div>
          {traces.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setTraces([])} className="text-xs">
              Clear Trace
            </Button>
          )}
        </div>

        {traces.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No inference calls recorded yet. Click <strong>Run Hybrid AI on All Panels</strong> above to watch live routing!
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
            {traces.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/25 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 ${
                      t.actualSource === "in_cloud"
                        ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                        : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    }`}
                  >
                    {t.actualSource === "in_cloud" ? (
                      <span className="inline-flex items-center gap-1">
                        <Cloud className="h-3 w-3" /> IN_CLOUD
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Cpu className="h-3 w-3" /> ON_DEVICE (NANO 4)
                      </span>
                    )}
                  </span>
                  <span className="font-medium text-foreground shrink-0">{t.task}</span>
                  <span className="text-muted-foreground truncate max-w-md">
                    “{t.preview}”
                  </span>
                </div>
                <div className="font-mono text-[11px] text-muted-foreground shrink-0">
                  {t.latencyMs}ms · ~{t.estimatedTokens} tok · {t.timestamp}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Firebase Project & App Check Configuration Modal */}
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#F5D27A]" />
              Firebase AI Logic &amp; App Check Setup
            </DialogTitle>
            <DialogDescription>
              Configure via <code className="text-xs">.env.local</code> or paste your Firebase Web App config here for instant browser testing (stored only in your own browser&apos;s localStorage — never committed).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">
                Quick Paste (`firebaseConfig` snippet from Firebase Console)
              </label>
              <div className="flex gap-2">
                <Textarea
                  value={rawJsonPaste}
                  onChange={(e) => setRawJsonPaste(e.target.value)}
                  placeholder='const firebaseConfig = { apiKey: "...", projectId: "...", appId: "..." };'
                  rows={2}
                  className="text-xs font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleApplyPastedJson}
                  className="shrink-0 self-end"
                >
                  Parse
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] text-muted-foreground">apiKey *</label>
                <Input value={cfgApiKey} onChange={(e) => setCfgApiKey(e.target.value)} className="h-8 text-xs font-mono" />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground">projectId *</label>
                <Input value={cfgProjectId} onChange={(e) => setCfgProjectId(e.target.value)} className="h-8 text-xs font-mono" />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground">authDomain</label>
                <Input value={cfgAuthDomain} onChange={(e) => setCfgAuthDomain(e.target.value)} className="h-8 text-xs font-mono" />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground">appId *</label>
                <Input value={cfgAppId} onChange={(e) => setCfgAppId(e.target.value)} className="h-8 text-xs font-mono" />
              </div>
            </div>

            <div className="rounded-xl border border-border p-3 space-y-2 bg-muted/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium">Firebase App Check (Required by AI Logic)</span>
                <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgUseDebug}
                    onChange={(e) => setCfgUseDebug(e.target.checked)}
                  />
                  Enable Debug Token
                </label>
              </div>
              <Input
                value={cfgRecaptchaKey}
                onChange={(e) => setCfgRecaptchaKey(e.target.value)}
                placeholder="reCAPTCHA Enterprise Site Key (optional if using Debug Token)"
                className="h-8 text-xs font-mono"
              />
              {cfgUseDebug && (
                <Input
                  value={cfgDebugToken}
                  onChange={(e) => setCfgDebugToken(e.target.value)}
                  placeholder="Optional explicit App Check debug token UUID (blank = auto-generate)"
                  className="h-8 text-xs font-mono"
                />
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={async () => {
                  clearFirebaseSettingsOverride();
                  await refreshFirebaseAndNano(true);
                  setConfigOpen(false);
                }}
              >
                Reset to .env
              </Button>
              <Button type="button" size="sm" onClick={handleSaveConfig}>
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                Save &amp; Initialize Firebase
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Saved Firestore Projects Modal */}
      <Dialog open={savedOpen} onOpenChange={setSavedOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Saved Hybrid Recap Projects (Firestore)</DialogTitle>
            <DialogDescription>
              Load any saved panel script &amp; telemetry snapshot back into the studio.
            </DialogDescription>
          </DialogHeader>
          {savedProjects.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No saved projects yet. Click &quot;Save to Firestore&quot; after running a strip!
            </p>
          ) : (
            <div className="space-y-2">
              {savedProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{proj.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {proj.panels.length} panels · {proj.narrationStyle} ·{" "}
                      {proj.telemetry.onDeviceCalls} Nano / {proj.telemetry.inCloudCalls} Cloud
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSeriesTitle(proj.title);
                      setArcSummary(proj.arcSummary || "");
                      setPanels((prev) =>
                        proj.panels.map((sp, idx) => ({
                          id: sp.id,
                          title: sp.title,
                          visualCue: sp.visionNote || "Restored from Firestore",
                          rawOcr: sp.rawOcr,
                          cleanedOcr: sp.cleanedOcr,
                          recapLine: sp.recapLine,
                          visionNote: sp.visionNote,
                          holdSeconds: sp.holdSeconds,
                          imageUrl:
                            prev[idx]?.imageUrl ||
                            DEMO_COMIC_STRIPS[0].panels[idx % DEMO_COMIC_STRIPS[0].panels.length]
                              .imageUrl,
                          lastSource: sp.lastSource as DemoPanelItem["lastSource"],
                        }))
                      );
                      setSavedOpen(false);
                    }}
                  >
                    Load
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatSrtTime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const ms = Math.round((totalSeconds - Math.floor(totalSeconds)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}
