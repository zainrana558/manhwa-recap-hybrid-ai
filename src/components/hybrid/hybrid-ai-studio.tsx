"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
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
  LogOut,
  Play,
  Square,
  Gauge,
  MessageSquare,
  Clapperboard,
  Zap,
  Send,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { User } from "firebase/auth";
import { motion } from "framer-motion";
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
  sliceUploadedComicFile,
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
  warmupOnDeviceModel,
  processPanelUnifiedHybrid,
  directPanelStructuredHybrid,
  analyzePanelVisionCloud,
  synthesizeEpisodeArcHybrid,
  runHeadToHeadBenchmark,
  askStoryCoDirectorHybrid,
  type HybridModeKey,
  type NarrationTone,
  type TargetLanguage,
  type HybridCallTrace,
  type ChromeNanoAvailability,
  type HeadToHeadBenchmarkResult,
  type CoDirectorMessage,
} from "@/lib/firebase/hybrid-engine";

export type StudioTab = "studio" | "benchmark" | "director" | "saved";

const MODE_OPTIONS: Array<{
  key: HybridModeKey;
  label: string;
  sub: string;
}> = [
  { key: "prefer_on_device", label: "Auto Hybrid (Recommended)", sub: "Gemini Nano 4 first → Cloud Gemini fallback" },
  { key: "only_on_device", label: "On-Device Only (Nano 4)", sub: "100% local Chrome Nano 4 ($0/token, private)" },
  { key: "prefer_in_cloud", label: "Prefer Cloud Gemini", sub: "Cloud Gemini first → Nano 4 fallback" },
  { key: "only_in_cloud", label: "Cloud Only (Firebase AI)", sub: "Force Cloud Gemini via Firebase AI Logic" },
];

const TONE_OPTIONS: Array<{ key: NarrationTone; label: string }> = [
  { key: "dramatic", label: "Dramatic Cinema" },
  { key: "concise", label: "Fast Beat Recap" },
  { key: "first_person", label: "1st-Person Story" },
  { key: "accessibility", label: "Accessibility Audio-Desc" },
];

const LANGUAGE_OPTIONS: TargetLanguage[] = [
  "English",
  "Spanish",
  "Japanese",
  "Korean",
  "French",
  "Urdu",
];

const LANG_BCP47: Record<TargetLanguage, string> = {
  English: "en-US",
  Spanish: "es-ES",
  Japanese: "ja-JP",
  Korean: "ko-KR",
  French: "fr-FR",
  Urdu: "ur-PK",
};

const QUICK_DIRECTOR_PROMPTS = [
  "Generate 5 viral YouTube titles & chapter timestamps for this strip.",
  "Make the narration punchier and more dramatic.",
  "Check Audio-Description clarity for blind/low-vision readers.",
  "Write a 15-second trailer voiceover for this episode.",
];

export function HybridAiStudio({
  activeTab = "studio",
  onTabChange,
}: {
  activeTab?: StudioTab;
  onTabChange?: (tab: StudioTab) => void;
}) {
  const { toast } = useToast();

  // Strip & Panels State
  const [selectedStripId, setSelectedStripId] = useState<string>(DEMO_COMIC_STRIPS[0].id);
  const [seriesTitle, setSeriesTitle] = useState<string>(DEMO_COMIC_STRIPS[0].title);
  const [panels, setPanels] = useState<DemoPanelItem[]>(DEMO_COMIC_STRIPS[0].panels);
  const [arcSummary, setArcSummary] = useState<string>("");

  // Progressive Disclosure UI Toggles (Clean by default, all features 1 click away!)
  const [showSystemDetails, setShowSystemDetails] = useState<boolean>(false);
  const [showAdvancedControls, setShowAdvancedControls] = useState<boolean>(false);
  const [expandedPanels, setExpandedPanels] = useState<Record<string, boolean>>({});
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Hybrid AI Controls
  const [mode, setMode] = useState<HybridModeKey>("prefer_on_device");
  const [tone, setTone] = useState<NarrationTone>("dramatic");
  const [language, setLanguage] = useState<TargetLanguage>("English");
  const [rules, setRules] = useState<RemoteHybridRules>(DEFAULT_REMOTE_RULES);
  const [nanoStatus, setNanoStatus] = useState<{
    status: ChromeNanoAvailability;
    detail: string;
  }>({ status: "unavailable", detail: "Checking Chrome Gemini Nano 4…" });
  const [warmupPct, setWarmupPct] = useState<number | null>(null);

  // Firebase Platform State
  const [fbConfigured, setFbConfigured] = useState<boolean>(false);
  const [appCheckMode, setAppCheckMode] = useState<string>("uninitialized");
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [configOpen, setConfigOpen] = useState<boolean>(false);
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

  // Interactive Storyboard Cinema Player State
  const [cinemaPlaying, setCinemaPlaying] = useState<boolean>(false);
  const [cinemaIndex, setCinemaIndex] = useState<number>(0);
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(true);
  const cinemaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Benchmark Arena State
  const [benchPanelIdx, setBenchPanelIdx] = useState<number>(0);
  const [benchResult, setBenchResult] = useState<HeadToHeadBenchmarkResult | null>(null);

  // Co-Director Chat State
  const [chatHistory, setChatHistory] = useState<CoDirectorMessage[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [streamingChatReply, setStreamingChatReply] = useState<string>("");

  const setTab = useCallback(
    (next: StudioTab) => {
      onTabChange?.(next);
    },
    [onTabChange]
  );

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

    const list = await listSavedProjects();
    setSavedProjects(list);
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
    const avgTtftMs = traces.length
      ? Math.round(traces.reduce((acc, t) => acc + t.ttftMs, 0) / traces.length)
      : 0;
    const tokensSaved = traces
      .filter((t) => t.actualSource !== "in_cloud")
      .reduce((acc, t) => acc + t.estimatedTokens, 0);
    return { onDeviceCalls, inCloudCalls, avgLatencyMs, avgTtftMs, tokensSaved };
  }, [traces]);

  const recordTrace = useCallback((trace: HybridCallTrace) => {
    setTraces((prev) => [trace, ...prev].slice(0, 50));
  }, []);

  const playAmbientPad = useCallback(
    (mood: string) => {
      if (!bgmEnabled || typeof window === "undefined") return;
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") ctx.resume();

        const freqs =
          mood === "cyber-synth"
            ? [110, 164.81, 246.94]
            : mood === "heroic-strings"
            ? [130.81, 196.0, 261.63]
            : mood === "dark-ambient"
            ? [82.41, 123.47, 155.56]
            : [98.0, 146.83, 220.0];

        const now = ctx.currentTime;
        freqs.forEach((f) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = mood === "cyber-synth" ? "sawtooth" : "triangle";
          osc.frequency.setValueAtTime(f, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.025, now + 0.35);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 3.2);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 3.3);
        });
      } catch {
        // ignore audio policy block
      }
    },
    [bgmEnabled]
  );

  const stopCinemaPlayer = useCallback(() => {
    setCinemaPlaying(false);
    if (cinemaTimerRef.current) {
      clearTimeout(cinemaTimerRef.current);
      cinemaTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    return () => stopCinemaPlayer();
  }, [stopCinemaPlayer]);

  const startCinemaStep = useCallback(
    (idx: number) => {
      if (idx >= panels.length) {
        stopCinemaPlayer();
        setCinemaIndex(0);
        return;
      }
      setCinemaIndex(idx);
      const panel = panels[idx];
      const line = panel.recapLine || panel.cleanedOcr || panel.rawOcr;
      const rate = panel.directorPlan?.voicePace || 1.03;
      playAmbientPad(panel.directorPlan?.bgmMood || "orchestral-pulse");

      const advanceDelayMs = Math.max(2600, Math.round(panel.holdSeconds * 1000));

      if (typeof window !== "undefined" && "speechSynthesis" in window && line) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(line);
        utter.lang = LANG_BCP47[language] || "en-US";
        utter.rate = rate;
        utter.onend = () => {
          cinemaTimerRef.current = setTimeout(() => startCinemaStep(idx + 1), 420);
        };
        utter.onerror = () => {
          cinemaTimerRef.current = setTimeout(() => startCinemaStep(idx + 1), advanceDelayMs);
        };
        window.speechSynthesis.speak(utter);
      } else {
        cinemaTimerRef.current = setTimeout(() => startCinemaStep(idx + 1), advanceDelayMs);
      }
    },
    [panels, language, playAmbientPad, stopCinemaPlayer]
  );

  const toggleCinemaPlay = () => {
    if (cinemaPlaying) {
      stopCinemaPlayer();
    } else {
      setCinemaPlaying(true);
      startCinemaStep(0);
    }
  };

  const handleSelectStrip = (stripId: string) => {
    stopCinemaPlayer();
    const found = DEMO_COMIC_STRIPS.find((s) => s.id === stripId);
    if (!found) return;
    setSelectedStripId(found.id);
    setSeriesTitle(found.title);
    setPanels(found.panels.map((p) => ({ ...p })));
    setArcSummary("");
    setCinemaIndex(0);
    setStatusNotice(null);
  };

  const handleUploadPanels = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    stopCinemaPlayer();
    setBusyKey("uploading");
    try {
      const allSlices: DemoPanelItem[] = [];
      for (let i = 0; i < Math.min(files.length, 8); i++) {
        const sliced = await sliceUploadedComicFile(files[i], i + 1);
        allSlices.push(...sliced);
      }
      setSelectedStripId("custom");
      setSeriesTitle(`Custom Webtoon (${allSlices.length} Panels)`);
      setPanels(allSlices);
      setArcSummary("");
      setCinemaIndex(0);
      toast({
        title: "Comic Ready",
        description: `Loaded ${allSlices.length} panel(s) locally in your browser.`,
      });
    } catch {
      setStatusNotice("Could not read one or more uploaded images. Please upload PNG, JPG, or WebP.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleWarmupNano = async () => {
    setWarmupPct(1);
    const res = await warmupOnDeviceModel((pct) => setWarmupPct(pct));
    const status = await detectChromeNanoStatus();
    setNanoStatus(status);
    setTimeout(() => setWarmupPct(null), 1200);
    toast({
      title: res.ok ? "Gemini Nano 4 Ready" : "On-Device Status",
      description: res.detail,
    });
  };

  const formatFriendlyError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes("429") || raw.toLowerCase().includes("quota")) {
      return "Cloud free-tier daily quota reached. Enable Chrome Gemini Nano 4 for unlimited local runs, or switch cloud model in Co-Director → Remote Config Lab.";
    }
    if (raw.includes("500") || raw.includes("503") || raw.toLowerCase().includes("high demand")) {
      return "Cloud Gemini is briefly busy. Please click Generate again in a few seconds (or use On-Device Nano 4).";
    }
    return raw;
  };

  // Unified 1-call-per-panel generator (3x faster & 3x less quota!)
  const runSinglePanelHybrid = async (panelId: string) => {
    const target = panels.find((p) => p.id === panelId);
    if (!target) return;

    setStatusNotice(null);
    setBusyKey(`panel-${panelId}`);
    try {
      const res = await processPanelUnifiedHybrid({
        panelTitle: target.title,
        rawOcr: target.rawOcr,
        visualCue: target.visualCue,
        tone,
        language,
        mode,
        rules,
      });
      recordTrace(res.trace);

      const words = res.narrationLine.split(/\s+/).filter(Boolean).length;
      const computedHold = Math.max(2.4, Number((words / 2.6 + 0.6).toFixed(1)));

      setPanels((prev) =>
        prev.map((p) =>
          p.id === panelId
            ? {
                ...p,
                cleanedOcr: res.cleanedDialogue,
                recapLine: res.narrationLine,
                directorPlan: res.directorPlan,
                holdSeconds: computedHold,
                lastSource: res.trace.actualSource,
                lastLatencyMs: res.trace.latencyMs,
                lastTtftMs: res.trace.ttftMs,
                lastTokensPerSec: res.trace.tokensPerSec,
              }
            : p
        )
      );
    } catch (err) {
      setStatusNotice(formatFriendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  const runPanelDirector = async (panelId: string) => {
    const target = panels.find((p) => p.id === panelId);
    if (!target) return;
    setStatusNotice(null);
    setBusyKey(`dir-${panelId}`);
    try {
      const res = await directPanelStructuredHybrid({
        panelTitle: target.title,
        visualCue: target.visualCue,
        dialogue: target.recapLine || target.cleanedOcr || target.rawOcr,
        mode,
        rules,
      });
      recordTrace(res.trace);
      setPanels((prev) =>
        prev.map((p) => (p.id === panelId ? { ...p, directorPlan: res.plan } : p))
      );
      toast({
        title: "Camera Direction Updated",
        description: `${res.plan.cameraMove} · ${res.plan.emotionTag} · ${res.plan.bgmMood}`,
      });
    } catch (err) {
      setStatusNotice(formatFriendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  const runPanelVision = async (panelId: string) => {
    const target = panels.find((p) => p.id === panelId);
    if (!target) return;
    setStatusNotice(null);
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
                visionNote: visRes.sceneDescription,
                visualCue: visRes.sceneDescription,
                rawOcr:
                  visRes.extractedDialogue &&
                  (p.rawOcr.startsWith("CLICK 'VISION") || !p.rawOcr.trim())
                    ? visRes.extractedDialogue
                    : p.rawOcr,
              }
            : p
        )
      );
      toast({
        title: "Vision + OCR Complete",
        description: "Extracted visual scene & speech-bubble dialogue.",
      });
    } catch (err) {
      setStatusNotice(formatFriendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  const runFullBatchPipeline = async () => {
    setStatusNotice(null);
    setBusyKey("batch-all");
    try {
      const updatedPanels: DemoPanelItem[] = [];
      for (const panel of panels) {
        const res = await processPanelUnifiedHybrid({
          panelTitle: panel.title,
          rawOcr: panel.rawOcr,
          visualCue: panel.visualCue,
          tone,
          language,
          mode,
          rules,
        });
        recordTrace(res.trace);

        const words = res.narrationLine.split(/\s+/).filter(Boolean).length;
        const computedHold = Math.max(2.4, Number((words / 2.6 + 0.6).toFixed(1)));

        const nextPanel: DemoPanelItem = {
          ...panel,
          cleanedOcr: res.cleanedDialogue,
          recapLine: res.narrationLine,
          directorPlan: res.directorPlan,
          holdSeconds: computedHold,
          lastSource: res.trace.actualSource,
          lastLatencyMs: res.trace.latencyMs,
          lastTtftMs: res.trace.ttftMs,
          lastTokensPerSec: res.trace.tokensPerSec,
        };
        updatedPanels.push(nextPanel);
        setPanels((prev) => prev.map((p) => (p.id === panel.id ? nextPanel : p)));
      }

      const arcRes = await synthesizeEpisodeArcHybrid({
        seriesTitle,
        panelRecaps: updatedPanels.map((p) => p.recapLine || p.rawOcr),
        language,
        mode,
        rules,
        onStreamChunk: (partial) => setArcSummary(partial),
      });
      recordTrace(arcRes.trace);
      setArcSummary(arcRes.text);

      toast({
        title: "Recap Ready!",
        description: `Generated narration + camera direction for all ${updatedPanels.length} panels. Press Play Movie!`,
      });
    } catch (err) {
      setStatusNotice(formatFriendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunBenchmark = async () => {
    const target = panels[benchPanelIdx] || panels[0];
    if (!target) return;
    setBusyKey("benchmark");
    try {
      const res = await runHeadToHeadBenchmark({
        panelTitle: target.title,
        rawOcr: target.rawOcr,
        visualCue: target.visualCue,
        rules,
      });
      setBenchResult(res);
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendChat = async (overrideMsg?: string) => {
    const msg = (overrideMsg ?? chatInput).trim();
    if (!msg) return;
    setChatInput("");
    setStatusNotice(null);
    setChatHistory((prev) => [...prev, { role: "user", text: msg }]);
    setStreamingChatReply("");
    setBusyKey("chat");

    try {
      const panelContext = panels
        .map(
          (p, i) =>
            `Panel ${i + 1} (${p.title}): Raw="${p.rawOcr}" | Narration="${
              p.recapLine || "(pending)"
            }"`
        )
        .join("\n");

      const res = await askStoryCoDirectorHybrid({
        seriesTitle,
        panelContext,
        history: chatHistory,
        userMessage: msg,
        mode,
        rules,
        onStreamChunk: (partial) => setStreamingChatReply(partial),
      });
      recordTrace(res.trace);
      setChatHistory((prev) => [
        ...prev,
        {
          role: "model",
          text: res.text,
          source: res.trace.actualSource,
          latencyMs: res.trace.latencyMs,
        },
      ]);
      setStreamingChatReply("");
    } catch (err) {
      setStatusNotice(formatFriendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  const speakText = (text: string, rate = 1.03) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LANG_BCP47[language] || "en-US";
    utter.rate = rate;
    window.speechSynthesis.speak(utter);
  };

  const handleSaveFirestore = async () => {
    setStatusNotice(null);
    setBusyKey("save-firestore");
    try {
      const payload: SavedHybridProject = {
        id: `${selectedStripId}-${Date.now()}`,
        title: `${seriesTitle} (${language})`,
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
        telemetry: {
          onDeviceCalls: telemetry.onDeviceCalls,
          inCloudCalls: telemetry.inCloudCalls,
          avgLatencyMs: telemetry.avgLatencyMs,
          tokensSaved: telemetry.tokensSaved,
        },
        updatedAtIso: new Date().toISOString(),
      };
      const res = await saveProjectToFirestore(payload);
      const list = await listSavedProjects();
      setSavedProjects(list);
      toast({
        title:
          res.savedTo === "firestore"
            ? "Synced to Cloud Firestore"
            : "Saved Locally",
        description: `Project ID: ${res.docId}`,
      });
    } catch (err) {
      setStatusNotice(formatFriendlyError(err));
    } finally {
      setBusyKey(null);
    }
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
    a.download = `${seriesTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-recap.srt`;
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
      toast({ title: "Parsed Firebase config", description: "Click Save & Initialize below." });
    } catch {
      toast({ title: "Could not parse snippet", variant: "destructive" });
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
    toast({ title: "Firebase Connected" });
  };

  const activeCinemaPanel = panels[cinemaIndex] || panels[0];
  const activeCameraMove = activeCinemaPanel?.directorPlan?.cameraMove || "ken-burns-zoom-in";

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Compact Single-Row Status Bar (Expandable for Full 5-Pillar Diagnostics) */}
      <div className="rounded-2xl border border-[#F5D27A]/30 bg-[#160810]/95 px-4 py-3 shadow-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/10">
              <Cpu className="h-3 w-3 text-emerald-400" />
              <span className={nanoStatus.status === "available" ? "text-emerald-300" : "text-sky-300"}>
                {nanoStatus.status === "available" ? "Nano 4 Ready" : "Hybrid Cloud Ready"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-white/80">
              <ShieldCheck className="h-3 w-3 text-sky-400" />
              {fbConfigured ? "Firebase Connected" : "Local Mode"}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-[#F5D27A]">
              <Database className="h-3 w-3" />
              {telemetry.onDeviceCalls} Nano · {telemetry.inCloudCalls} Cloud
            </span>
          </div>

          <div className="flex items-center gap-2">
            {authUser ? (
              <span className="text-[11px] font-mono text-emerald-300 hidden sm:inline">
                {authUser.isAnonymous ? `Guest (${authUser.uid.slice(0, 6)})` : authUser.email}
              </span>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  if (!fbConfigured) return setConfigOpen(true);
                  await ensureAnonymousOrCurrentUser();
                }}
                className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSystemDetails((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded-full border border-[#F5D27A]/35 text-[#F5D27A] hover:bg-[#F5D27A]/10 cursor-pointer"
            >
              System Details
              {showSystemDetails ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {/* Expandable 5-Pillar Firebase Architecture Details */}
        {showSystemDetails && (
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[11px]">
              <div className="rounded-xl bg-black/35 border border-white/10 p-2.5 space-y-1">
                <div className="font-mono text-[10px] text-[#F5D27A] uppercase flex justify-between">
                  <span>Gemini Nano 4</span>
                  <span className="text-emerald-300">{nanoStatus.status.toUpperCase()}</span>
                </div>
                <p className="text-white/65 line-clamp-2">{nanoStatus.detail}</p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 p-2.5 space-y-1">
                <div className="font-mono text-[10px] text-[#F5D27A] uppercase flex justify-between">
                  <span>App Check</span>
                  <span className="text-emerald-300">{appCheckMode.toUpperCase()}</span>
                </div>
                <p className="text-white/65">Attesting Firebase AI Logic requests.</p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 p-2.5 space-y-1">
                <div className="font-mono text-[10px] text-[#F5D27A] uppercase flex justify-between">
                  <span>Remote Config</span>
                  <span className="text-emerald-300">{rules.source.toUpperCase()}</span>
                </div>
                <p className="text-white/65">
                  Model: <code>{rules.cloudFallbackModel}</code> · {rules.maxWordsPerPanel}w
                </p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 p-2.5 space-y-1">
                <div className="font-mono text-[10px] text-[#F5D27A] uppercase flex justify-between">
                  <span>Auth</span>
                  {authUser && (
                    <button
                      type="button"
                      onClick={() => signOutFirebase()}
                      className="text-rose-300 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <LogOut className="h-2.5 w-2.5" /> Out
                    </button>
                  )}
                </div>
                <div className="flex gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!fbConfigured) return setConfigOpen(true);
                      await ensureAnonymousOrCurrentUser();
                    }}
                    className="text-[10px] px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    Guest Auth
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!fbConfigured) return setConfigOpen(true);
                      await signInWithGooglePopup().catch(() => {});
                    }}
                    className="text-[10px] px-2 py-0.5 rounded bg-[#F5D27A]/20 hover:bg-[#F5D27A]/30 text-[#F5D27A] cursor-pointer"
                  >
                    Google
                  </button>
                </div>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 p-2.5 flex flex-col justify-between gap-1.5">
                <div className="font-mono text-[10px] text-[#F5D27A] uppercase">Quick Setup</div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleWarmupNano}
                    className="text-[10px] px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                  >
                    {warmupPct !== null ? `Nano ${warmupPct}%` : "Warmup Nano"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfigOpen(true)}
                    className="text-[10px] px-2 py-1 rounded bg-[#E11D48]/30 text-white hover:bg-[#E11D48]/50 cursor-pointer"
                  >
                    Firebase Config
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Calm Inline Notice Banner (Replaces jarring red error popups!) */}
      {statusNotice && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-[11px] font-mono text-amber-300 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: CLEAN 3-STEP STUDIO & CINEMA PLAYER                            */}
      {/* ===================================================================== */}
      {activeTab === "studio" && (
        <div className="space-y-5">
          {/* Clean 3-Step Control Bar */}
          <div className="rounded-2xl border border-white/10 bg-card/95 p-4 sm:p-5 space-y-4 shadow-xl">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {/* Step 1: Comic */}
              <div className="md:col-span-5 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    1. Choose Comic
                  </label>
                  <a
                    href="/demo-webtoons/ep03_p01.jpg"
                    download="pepper-carrot-ep03-page1-cc-by-4.0.jpg"
                    className="text-[10px] font-mono text-[#F5D27A] hover:underline"
                  >
                    Sample JPG ↓
                  </a>
                </div>
                <div className="flex gap-2">
                  <select
                    value={selectedStripId}
                    onChange={(e) => handleSelectStrip(e.target.value)}
                    className="flex-1 h-10 rounded-xl border border-border bg-background px-3 text-xs text-foreground"
                  >
                    {DEMO_COMIC_STRIPS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                    {selectedStripId === "custom" && (
                      <option value="custom">Uploaded Comic ({panels.length} Panels)</option>
                    )}
                  </select>
                  <label className="inline-flex items-center justify-center h-10 px-3 rounded-xl border border-[#F5D27A]/40 bg-[#1B0912] text-xs text-[#F5D27A] hover:bg-[#2A0E1C] cursor-pointer shrink-0">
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

              {/* Step 2: Style & Language */}
              <div className="md:col-span-4 grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    2. Style
                  </label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value as NarrationTone)}
                    className="w-full h-10 rounded-xl border border-border bg-background px-2.5 text-xs text-foreground"
                  >
                    {TONE_OPTIONS.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as TargetLanguage)}
                    className="w-full h-10 rounded-xl border border-border bg-background px-2.5 text-xs text-foreground"
                  >
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Step 3: Primary Action */}
              <div className="md:col-span-3 flex gap-2">
                <Button
                  onClick={runFullBatchPipeline}
                  disabled={busyKey !== null}
                  className="flex-1 h-10 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-xs font-semibold shadow-lg cursor-pointer"
                >
                  {busyKey === "batch-all" ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-1.5" />
                  )}
                  Generate Recap
                </Button>
              </div>
            </div>

            {/* Collapsible Advanced AI Options (InferenceMode, Save, Export) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
              <button
                type="button"
                onClick={() => setShowAdvancedControls((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5 text-[#F5D27A]" />
                Advanced AI Options ({MODE_OPTIONS.find((m) => m.key === mode)?.label})
                {showAdvancedControls ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={handleExportScript} className="h-8 text-xs">
                  <Download className="h-3.5 w-3.5 mr-1" /> .SRT
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSaveFirestore}
                  disabled={busyKey !== null}
                  className="h-8 border-[#F5D27A]/40 text-[#F5D27A] text-xs"
                >
                  {busyKey === "save-firestore" ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                  ) : (
                    <Database className="h-3.5 w-3.5 mr-1" />
                  )}
                  Save to Firestore
                </Button>
              </div>
            </div>

            {showAdvancedControls && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                {MODE_OPTIONS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMode(m.key)}
                    title={m.sub}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      mode === m.key
                        ? "border-[#E11D48] bg-[#E11D48]/15 text-foreground"
                        : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{m.label}</div>
                    <div className="text-[10px] opacity-70 truncate">{m.sub}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 16:9 Cinema Screening Stage */}
          <div className="rounded-2xl border border-[#F5D27A]/35 bg-[#0E050A] overflow-hidden shadow-2xl">
            <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#160810]">
              <div className="flex items-center gap-2">
                <Clapperboard className="h-4 w-4 text-[#F5D27A]" />
                <span className="text-xs font-medium text-[#FFF8F5]">
                  {seriesTitle} — Panel {cinemaIndex + 1}/{panels.length}
                </span>
                {activeCinemaPanel?.directorPlan && (
                  <span className="hidden md:inline-flex px-2 py-0.5 rounded-full bg-[#F5D27A]/15 text-[10px] font-mono text-[#F5D27A]">
                    🎥 {activeCinemaPanel.directorPlan.cameraMove} · {activeCinemaPanel.directorPlan.emotionTag}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-[11px] text-white/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bgmEnabled}
                    onChange={(e) => setBgmEnabled(e.target.checked)}
                  />
                  Music
                </label>
                <Button
                  size="sm"
                  onClick={toggleCinemaPlay}
                  className={
                    cinemaPlaying
                      ? "bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 cursor-pointer"
                      : "bg-gradient-to-r from-[#F5D27A] to-[#C49334] text-[#14060C] font-semibold hover:brightness-105 text-xs h-8 cursor-pointer"
                  }
                >
                  {cinemaPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 mr-1.5" /> Stop
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 mr-1.5" /> Play Movie
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="relative aspect-[16/9] max-h-[390px] w-full bg-black overflow-hidden flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeCinemaPanel?.imageUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-30 blur-2xl scale-110"
              />
              <motion.img
                key={`${activeCinemaPanel?.id}-${cinemaPlaying ? "play" : "idle"}-${activeCameraMove}`}
                src={activeCinemaPanel?.imageUrl}
                alt={activeCinemaPanel?.title}
                initial={
                  activeCameraMove === "pan-top-to-bottom"
                    ? { scale: 1.15, y: -24 }
                    : activeCameraMove === "slow-pull-back"
                    ? { scale: 1.18, y: 0 }
                    : { scale: 1.0, y: 6 }
                }
                animate={
                  cinemaPlaying
                    ? activeCameraMove === "pan-top-to-bottom"
                      ? { scale: 1.15, y: 24 }
                      : activeCameraMove === "slow-pull-back"
                      ? { scale: 1.0, y: 0 }
                      : activeCameraMove === "dramatic-shake"
                      ? { scale: 1.12, x: [0, -5, 5, -3, 3, 0] }
                      : { scale: 1.12, y: -8 }
                    : { scale: 1.02, y: 0 }
                }
                transition={{ duration: activeCinemaPanel?.holdSeconds || 3.5, ease: "easeInOut" }}
                className="relative z-10 h-full max-h-[370px] w-auto object-contain shadow-2xl"
              />

              <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-6 pt-8 pb-3.5 text-center space-y-2">
                <p className="max-w-2xl mx-auto text-sm sm:text-base font-medium text-[#FFF8F5] drop-shadow">
                  {activeCinemaPanel?.recapLine ||
                    activeCinemaPanel?.cleanedOcr ||
                    activeCinemaPanel?.visualCue}
                </p>
                <div className="flex items-center justify-center gap-1.5">
                  {panels.map((p, i) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        stopCinemaPlayer();
                        setCinemaIndex(i);
                      }}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === cinemaIndex ? "w-8 bg-[#F5D27A]" : "w-2 bg-white/30 hover:bg-white/60"
                      }`}
                      aria-label={`Panel ${i + 1}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Episode Arc Summary Output */}
          {arcSummary && (
            <div className="rounded-2xl border border-[#F5D27A]/40 bg-[#1B0912]/90 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-[#F5D27A]">
                  Episode Hook &amp; YouTube Packaging ({language})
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

          {/* Clean Panel Cards (1 Narration Box Visible, Raw OCR & Vision in Clean Expander) */}
          <div className="space-y-3">
            {panels.map((panel, index) => {
              const isPanelBusy = busyKey === `panel-${panel.id}`;
              const isVisionBusy = busyKey === `vision-${panel.id}`;
              const isDirBusy = busyKey === `dir-${panel.id}`;
              const isExpanded = !!expandedPanels[panel.id];
              return (
                <div
                  key={panel.id}
                  className="rounded-2xl border border-border bg-card/90 p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-start"
                >
                  <div className="sm:col-span-3">
                    <div
                      onClick={() => setCinemaIndex(index)}
                      className="aspect-[3/4] rounded-xl overflow-hidden border border-[#F5D27A]/25 bg-black relative cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={panel.imageUrl}
                        alt={panel.title}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/80 text-[10px] font-mono text-[#F5D27A]">
                        #{index + 1} · {panel.holdSeconds}s
                      </span>
                      {panel.lastSource && (
                        <span
                          className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[9.5px] font-mono font-semibold ${
                            panel.lastSource === "in_cloud"
                              ? "bg-sky-400 text-black"
                              : "bg-emerald-400 text-black"
                          }`}
                        >
                          {panel.lastSource === "in_cloud"
                            ? `CLOUD · ${panel.lastLatencyMs}ms`
                            : `NANO 4 · ${panel.lastLatencyMs}ms`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="sm:col-span-9 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">{panel.title}</h3>
                        <p className="text-xs text-muted-foreground">{panel.visualCue}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {(panel.recapLine || panel.cleanedOcr) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              speakText(
                                panel.recapLine || panel.cleanedOcr,
                                panel.directorPlan?.voicePace || 1.03
                              )
                            }
                            className="h-8 text-xs"
                          >
                            <Volume2 className="h-3.5 w-3.5 mr-1" /> Listen
                          </Button>
                        )}
                        <Button
                          size="sm"
                          onClick={() => runSinglePanelHybrid(panel.id)}
                          disabled={busyKey !== null}
                          className="h-8 text-xs cursor-pointer"
                        >
                          {isPanelBusy ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <Wand2 className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Generate Panel
                        </Button>
                      </div>
                    </div>

                    <Textarea
                      value={panel.recapLine}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPanels((prev) =>
                          prev.map((p) => (p.id === panel.id ? { ...p, recapLine: val } : p))
                        );
                      }}
                      placeholder="Click 'Generate Panel' or 'Generate Recap' above to create narrated script + camera motion…"
                      rows={2}
                      className="text-xs sm:text-sm border-[#F5D27A]/25"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {panel.directorPlan && (
                          <>
                            <span className="px-2 py-0.5 rounded bg-[#F5D27A]/15 text-[#F5D27A] font-mono text-[10px]">
                              🎥 {panel.directorPlan.cameraMove}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono text-[10px]">
                              ⚡ {panel.directorPlan.emotionTag}
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPanels((prev) => ({ ...prev, [panel.id]: !prev[panel.id] }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        OCR &amp; Vision Tools
                        {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-border/60 space-y-3">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => runPanelVision(panel.id)}
                            disabled={busyKey !== null}
                            className="text-xs h-8"
                          >
                            {isVisionBusy ? (
                              <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                            ) : (
                              <Eye className="h-3 w-3 mr-1.5 text-sky-400" />
                            )}
                            Vision + OCR (Cloud)
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => runPanelDirector(panel.id)}
                            disabled={busyKey !== null}
                            className="text-xs h-8 border-[#F5D27A]/35 text-[#F5D27A]"
                          >
                            {isDirBusy ? (
                              <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                            ) : (
                              <Clapperboard className="h-3 w-3 mr-1.5" />
                            )}
                            Re-Direct Camera (Schema JSON)
                          </Button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[10px] font-mono uppercase text-muted-foreground">
                              Raw OCR Input
                            </label>
                            <Textarea
                              value={panel.rawOcr}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPanels((prev) =>
                                  prev.map((p) => (p.id === panel.id ? { ...p, rawOcr: val } : p))
                                );
                              }}
                              rows={2}
                              className="text-xs font-mono"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-mono uppercase text-emerald-400">
                              Cleaned Dialogue
                            </label>
                            <Textarea
                              value={panel.cleanedOcr}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPanels((prev) =>
                                  prev.map((p) => (p.id === panel.id ? { ...p, cleanedOcr: val } : p))
                                );
                              }}
                              rows={2}
                              className="text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: HEAD-TO-HEAD NANO 4 vs CLOUD BENCHMARK ARENA                   */}
      {/* ===================================================================== */}
      {activeTab === "benchmark" && (
        <div className="rounded-2xl border border-[#F5D27A]/35 bg-card/95 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground">
                On-Device Nano 4 vs. Cloud Gemini Benchmark
              </h2>
              <p className="text-xs text-muted-foreground">
                Compare <code className="text-emerald-400">ONLY_ON_DEVICE</code> vs{" "}
                <code className="text-sky-400">ONLY_IN_CLOUD</code> speed, throughput, and cost side-by-side.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={benchPanelIdx}
                onChange={(e) => setBenchPanelIdx(Number(e.target.value))}
                className="h-9 rounded-lg border border-border bg-background px-3 text-xs"
              >
                {panels.map((p, idx) => (
                  <option key={p.id} value={idx}>
                    Panel #{idx + 1}: {p.title}
                  </option>
                ))}
              </select>
              <Button
                onClick={handleRunBenchmark}
                disabled={busyKey !== null}
                className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-xs cursor-pointer"
              >
                {busyKey === "benchmark" ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Gauge className="h-4 w-4 mr-1.5" />
                )}
                Run Benchmark
              </Button>
            </div>
          </div>

          {!benchResult ? (
            <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
              Click <strong>Run Benchmark</strong> to compare local Gemini Nano 4 vs Cloud Gemini live.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/15 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-emerald-300 font-semibold">
                    ⚡ On-Device Nano 4
                  </span>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-mono text-[10px]">
                    $0.000000
                  </Badge>
                </div>
                {benchResult.onDevice.supported ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-lg bg-black/35 p-2">
                        <div className="text-[10px] text-muted-foreground">TTFT</div>
                        <div className="font-bold text-emerald-300">{benchResult.onDevice.ttftMs}ms</div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2">
                        <div className="text-[10px] text-muted-foreground">TOTAL</div>
                        <div className="font-bold">{benchResult.onDevice.latencyMs}ms</div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2">
                        <div className="text-[10px] text-muted-foreground">SPEED</div>
                        <div className="font-bold text-[#F5D27A]">{benchResult.onDevice.tokensPerSec} t/s</div>
                      </div>
                    </div>
                    <p className="text-xs text-white/90 bg-black/30 rounded-xl p-3">
                      {benchResult.onDevice.text}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-amber-300 bg-black/30 rounded-xl p-3">
                    {benchResult.onDevice.error}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-sky-500/40 bg-sky-950/15 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-sky-300 font-semibold">
                    ☁ Cloud Gemini ({rules.cloudFallbackModel})
                  </span>
                  <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/40 font-mono text-[10px]">
                    ${benchResult.inCloud.costUsd.toFixed(6)}
                  </Badge>
                </div>
                {benchResult.inCloud.supported ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-lg bg-black/35 p-2">
                        <div className="text-[10px] text-muted-foreground">TTFT</div>
                        <div className="font-bold text-sky-300">{benchResult.inCloud.ttftMs}ms</div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2">
                        <div className="text-[10px] text-muted-foreground">TOTAL</div>
                        <div className="font-bold">{benchResult.inCloud.latencyMs}ms</div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2">
                        <div className="text-[10px] text-muted-foreground">SPEED</div>
                        <div className="font-bold text-[#F5D27A]">{benchResult.inCloud.tokensPerSec} t/s</div>
                      </div>
                    </div>
                    <p className="text-xs text-white/90 bg-black/30 rounded-xl p-3">
                      {benchResult.inCloud.text}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-amber-300 bg-black/30 rounded-xl p-3">
                    {formatFriendlyError(benchResult.inCloud.error)}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: CO-DIRECTOR CHAT & REMOTE CONFIG LAB                           */}
      {/* ===================================================================== */}
      {activeTab === "director" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-[#F5D27A]/35 bg-card/95 p-5 flex flex-col space-y-4">
            <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[#F5D27A]" />
              Story Co-Director Chat
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_DIRECTOR_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendChat(q)}
                  disabled={busyKey !== null}
                  className="text-[11px] px-2.5 py-1 rounded-full border border-[#F5D27A]/30 bg-[#1B0912] text-[#FFF8F5]/85 hover:border-[#F5D27A] cursor-pointer"
                >
                  ✨ {q.slice(0, 48)}…
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-[240px] max-h-[340px] overflow-y-auto rounded-xl border border-border bg-black/30 p-3 space-y-2.5">
              {chatHistory.length === 0 && !streamingChatReply ? (
                <p className="text-xs text-muted-foreground text-center py-12">
                  Pick a prompt above or ask anything about your comic script.
                </p>
              ) : (
                chatHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-3 text-xs whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-[#E11D48]/20 border border-[#E11D48]/40 ml-8 text-white"
                        : "bg-card border border-white/10 mr-6 text-[#FFF8F5]"
                    }`}
                  >
                    {m.role === "model" && m.source && (
                      <div className="text-[10px] font-mono text-[#F5D27A] mb-1">
                        {m.source === "in_cloud" ? "☁ CLOUD" : "⚡ NANO 4"} · {m.latencyMs}ms
                      </div>
                    )}
                    {m.text}
                  </div>
                ))
              )}
              {streamingChatReply && (
                <div className="rounded-xl p-3 text-xs whitespace-pre-wrap bg-card border border-[#F5D27A]/40 mr-6">
                  {streamingChatReply}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <Input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendChat();
                  }
                }}
                placeholder="Ask Co-Director anything about this strip…"
                className="text-xs"
              />
              <Button
                onClick={() => handleSendChat()}
                disabled={busyKey !== null || !chatInput.trim()}
                size="sm"
                className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shrink-0"
              >
                {busyKey === "chat" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-border bg-card/95 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
                <Sliders className="h-5 w-5 text-purple-400" />
                Remote Config Lab
              </h2>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const fresh = await loadRemoteHybridRules();
                  setRules(fresh);
                  toast({ title: "Remote Config Synced" });
                }}
                className="text-xs h-8"
              >
                <RefreshCw className="h-3 w-3 mr-1" /> Fetch
              </Button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-mono text-[11px] text-muted-foreground">cloud_fallback_model</label>
                <select
                  value={rules.cloudFallbackModel}
                  onChange={(e) =>
                    setRules((prev) => ({ ...prev, cloudFallbackModel: e.target.value }))
                  }
                  className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs font-mono"
                >
                  <option value="gemini-3.8-flash-lite">gemini-3.8-flash-lite (Fastest · High Quota)</option>
                  <option value="gemini-3.8-flash">gemini-3.8-flash (Balanced)</option>
                  <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (Fallback)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-mono text-[11px] text-muted-foreground">
                  max_words_per_panel ({rules.maxWordsPerPanel}w)
                </label>
                <input
                  type="range"
                  min={18}
                  max={75}
                  value={rules.maxWordsPerPanel}
                  onChange={(e) =>
                    setRules((prev) => ({ ...prev, maxWordsPerPanel: Number(e.target.value) }))
                  }
                  className="w-full accent-[#E11D48]"
                />
              </div>
              <label className="flex items-center justify-between rounded-lg border border-border p-2.5 cursor-pointer">
                <span className="font-mono text-[11px]">enable_sfx_stripper</span>
                <input
                  type="checkbox"
                  checked={rules.enableSfxStripper}
                  onChange={(e) =>
                    setRules((prev) => ({ ...prev, enableSfxStripper: e.target.checked }))
                  }
                />
              </label>
              <div className="space-y-1">
                <label className="font-mono text-[11px] text-muted-foreground">narration_system_prompt</label>
                <Textarea
                  value={rules.narrationSystemPrompt}
                  onChange={(e) =>
                    setRules((prev) => ({ ...prev, narrationSystemPrompt: e.target.value }))
                  }
                  rows={3}
                  className="text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: SAVED FIRESTORE PROJECTS & LIVE TRACE                          */}
      {/* ===================================================================== */}
      {activeTab === "saved" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#F5D27A]/35 bg-card/95 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold">Saved Cloud Firestore Projects</h2>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => setSavedProjects(await listSavedProjects())}
                className="text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
              </Button>
            </div>
            {savedProjects.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
                No saved projects yet. Click &quot;Save to Firestore&quot; in the Studio tab!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {savedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-black/25 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{proj.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {proj.panels.length} panels · {proj.narrationStyle}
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
                        setTab("studio");
                      }}
                    >
                      Restore
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card/95 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Live Execution Trace (`response.inferenceSource`)</h3>
              {traces.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setTraces([])} className="text-xs">
                  Clear
                </Button>
              )}
            </div>
            {traces.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6 border border-dashed border-border rounded-xl">
                No inference calls yet. Click <strong>Generate Recap</strong> in the Studio tab!
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-1.5">
                {traces.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/25 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                          t.actualSource === "in_cloud"
                            ? "bg-sky-500/20 text-sky-300"
                            : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {t.actualSource === "in_cloud" ? "☁ IN_CLOUD" : "⚡ ON_DEVICE"}
                      </span>
                      <span className="font-medium shrink-0">{t.task}</span>
                      <span className="text-muted-foreground truncate max-w-sm">“{t.preview}”</span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {t.latencyMs}ms · {t.tokensPerSec}t/s
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Firebase Config Modal */}
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#F5D27A]" />
              Firebase AI Logic &amp; App Check Setup
            </DialogTitle>
            <DialogDescription>
              Pre-configured via environment variables, or paste your own Firebase config below.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="flex gap-2">
              <Textarea
                value={rawJsonPaste}
                onChange={(e) => setRawJsonPaste(e.target.value)}
                placeholder='const firebaseConfig = { apiKey: "...", projectId: "...", appId: "..." };'
                rows={2}
                className="text-xs font-mono"
              />
              <Button type="button" variant="outline" size="sm" onClick={handleApplyPastedJson} className="self-end">
                Parse
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input value={cfgApiKey} onChange={(e) => setCfgApiKey(e.target.value)} placeholder="apiKey" className="h-8 text-xs font-mono" />
              <Input value={cfgProjectId} onChange={(e) => setCfgProjectId(e.target.value)} placeholder="projectId" className="h-8 text-xs font-mono" />
              <Input value={cfgAuthDomain} onChange={(e) => setCfgAuthDomain(e.target.value)} placeholder="authDomain" className="h-8 text-xs font-mono" />
              <Input value={cfgAppId} onChange={(e) => setCfgAppId(e.target.value)} placeholder="appId" className="h-8 text-xs font-mono" />
            </div>
            <div className="rounded-xl border border-border p-3 space-y-2 bg-muted/30">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={cfgUseDebug} onChange={(e) => setCfgUseDebug(e.target.checked)} />
                Use App Check Debug Token
              </label>
              <Input
                value={cfgDebugToken}
                onChange={(e) => setCfgDebugToken(e.target.value)}
                placeholder="Registered App Check Debug Token UUID"
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="flex justify-between pt-2">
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
                Reset to Defaults
              </Button>
              <Button type="button" size="sm" onClick={handleSaveConfig}>
                <CheckCircle2 className="h-4 w-4 mr-1.5" /> Save &amp; Connect
              </Button>
            </div>
          </div>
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
