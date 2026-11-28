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
  FolderOpen,
  LogOut,
  Play,
  Square,
  Film,
  Gauge,
  MessageSquare,
  Globe,
  Clapperboard,
  Zap,
  Copy,
  Send,
  RefreshCw,
  Scissors,
  Video,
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
  autoSliceImageToPanels,
  type DemoPanelItem,
} from "@/lib/demo-comics";
import { renderStoryboardVideoWebm } from "@/lib/video-exporter";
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
  {
    key: "prefer_on_device",
    label: "Prefer On-Device",
    sub: "Gemini Nano 4 first → Cloud Gemini fallback",
  },
  {
    key: "only_on_device",
    label: "Only On-Device",
    sub: "100% local Chrome Nano 4 ($0/token, private)",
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
  { key: "dramatic", label: "Dramatic Cinema" },
  { key: "concise", label: "Fast Beat Recap" },
  { key: "first_person", label: "1st-Person Inner" },
  { key: "accessibility", label: "Audio-Desc (A11y)" },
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
  "Generate 5 high-CTR YouTube recap titles & chapter timestamps for this strip.",
  "Audit narrative tension & suggest punchier hooks for Panels 1 and 3.",
  "Check blind/low-vision Audio-Description clarity across all panels.",
  "Rewrite the climax as a dramatic movie trailer voiceover.",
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

  // Hybrid AI Controls
  const [mode, setMode] = useState<HybridModeKey>("prefer_on_device");
  const [tone, setTone] = useState<NarrationTone>("dramatic");
  const [language, setLanguage] = useState<TargetLanguage>("English");
  const [streamingEnabled, setStreamingEnabled] = useState<boolean>(true);
  const [rules, setRules] = useState<RemoteHybridRules>(DEFAULT_REMOTE_RULES);
  const [nanoStatus, setNanoStatus] = useState<{
    status: ChromeNanoAvailability;
    detail: string;
  }>({ status: "unavailable", detail: "Probing Chrome Gemini Nano 4…" });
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
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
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

  // WebAudio Ambient Synth Pad for Cinema Storyboard Player
  const playAmbientPad = useCallback(
    (mood: string) => {
      if (!bgmEnabled || typeof window === "undefined") return;
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      setSeriesTitle(`Custom Webtoon Strip (${allSlices.length} Panels)`);
      setPanels(allSlices);
      setArcSummary("");
      setCinemaIndex(0);
      toast({
        title: "Smart Strip Slicer Ready",
        description: `Prepared ${allSlices.length} comic panel(s) locally in browser Canvas.`,
      });
    } catch {
      toast({
        title: "Upload failed",
        description: "Could not decode one or more comic image files.",
        variant: "destructive",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleWarmupNano = async () => {
    setWarmupPct(1);
    const res = await warmupOnDeviceModel((pct) => setWarmupPct(pct));
    const status = await detectChromeNanoStatus();
    setNanoStatus(status);
    setTimeout(() => setWarmupPct(null), 1500);
    toast({
      title: res.ok ? "Gemini Nano 4 Ready" : "On-Device Warmup Note",
      description: res.detail,
      variant: res.ok ? "default" : "destructive",
    });
  };

  const handleSliceActivePage = async () => {
    const target = panels[cinemaIndex] || panels[0];
    if (!target) return;
    stopCinemaPlayer();
    setBusyKey("slicing");
    try {
      const sliced = await autoSliceImageToPanels(target.imageUrl, target.title, 8);
      if (sliced.length <= 1) {
        toast({
          title: "Already a single panel",
          description: "No internal white/black comic gutters found on this image.",
        });
      } else {
        setPanels(sliced);
        setCinemaIndex(0);
        toast({
          title: `Cut into ${sliced.length} Individual Panels`,
          description: "Now click 'Run Full Hybrid Pipeline' to OCR, narrate, and render video!",
        });
      }
    } catch (err) {
      toast({
        title: "Panel Slice Failed",
        description: err instanceof Error ? err.message : "Could not slice page",
        variant: "destructive",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportVideo = async () => {
    if (!panels.length) return;
    stopCinemaPlayer();
    setVideoProgress(1);
    setBusyKey("export-video");
    try {
      const blob = await renderStoryboardVideoWebm({
        panels,
        seriesTitle,
        onProgress: (pct) => setVideoProgress(pct),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${seriesTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-hybrid-recap.webm`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: "720p Recap Video Exported!",
        description: `Downloaded ${(blob.size / (1024 * 1024)).toFixed(1)} MB .webm video with Ken Burns motion & subtitles.`,
      });
    } catch (err) {
      toast({
        title: "Video Export Error",
        description: err instanceof Error ? err.message : "Could not render video",
        variant: "destructive",
      });
    } finally {
      setVideoProgress(null);
      setBusyKey(null);
    }
  };

  const runSinglePanelHybrid = async (panelId: string) => {
    const target = panels.find((p) => p.id === panelId);
    if (!target) return;

    setBusyKey(`panel-${panelId}`);
    try {
      let rawText = target.rawOcr;
      let visualCue = target.visualCue;

      // If this is a freshly sliced panel with no OCR yet, extract real dialogue + art via Cloud Vision first!
      if (!rawText.trim() || rawText.startsWith("CLICK 'VISION")) {
        const pngDataUrl = await rasterizeToPngDataUrl(target.imageUrl);
        const visRes = await analyzePanelVisionCloud({
          panelTitle: target.title,
          imageDataUrl: pngDataUrl,
          rules,
        });
        recordTrace(visRes.trace);
        rawText = visRes.extractedDialogue || "[Silent Action Beat]";
        visualCue = visRes.sceneDescription || visualCue;
      }

      const unified = await processPanelUnifiedHybrid({
        panelTitle: target.title,
        rawOcr: rawText,
        visualCue,
        tone,
        language,
        mode,
        rules,
      });
      recordTrace(unified.trace);

      const words = unified.narrationLine.split(/\s+/).filter(Boolean).length;
      const computedHold = Math.max(2.4, Number((words / 2.6 + 0.6).toFixed(1)));

      setPanels((prev) =>
        prev.map((p) =>
          p.id === panelId
            ? {
                ...p,
                rawOcr: rawText,
                visualCue,
                cleanedOcr: unified.cleanedDialogue,
                recapLine: unified.narrationLine,
                directorPlan: unified.directorPlan,
                holdSeconds: computedHold,
                lastSource: unified.trace.actualSource,
                lastLatencyMs: unified.trace.latencyMs,
                lastTtftMs: unified.trace.ttftMs,
                lastTokensPerSec: unified.trace.tokensPerSec,
              }
            : p
        )
      );
    } catch (err) {
      toast({
        title: "Hybrid AI Notice",
        description: err instanceof Error ? err.message : "Inference failed",
        variant: "destructive",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const runPanelDirector = async (panelId: string) => {
    const target = panels.find((p) => p.id === panelId);
    if (!target) return;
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
        prev.map((p) =>
          p.id === panelId ? { ...p, directorPlan: res.plan } : p
        )
      );
      toast({
        title: "AI Cinema Director (Schema JSON)",
        description: `Camera: ${res.plan.cameraMove} · Mood: ${res.plan.emotionTag} · BGM: ${res.plan.bgmMood}`,
      });
    } catch (err) {
      toast({
        title: "AI Director requires setup",
        description: err instanceof Error ? err.message : "Failed",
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
        title: "Multimodal Cloud Vision + OCR Complete",
        description: "Extracted scene composition & speech-bubble text via Firebase AI Logic.",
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
        let rawText = panel.rawOcr;
        let visualCue = panel.visualCue;

        if (!rawText.trim() || rawText.startsWith("CLICK 'VISION")) {
          const pngDataUrl = await rasterizeToPngDataUrl(panel.imageUrl);
          const visRes = await analyzePanelVisionCloud({
            panelTitle: panel.title,
            imageDataUrl: pngDataUrl,
            rules,
          });
          recordTrace(visRes.trace);
          rawText = visRes.extractedDialogue || "[Silent Action Beat]";
          visualCue = visRes.sceneDescription || visualCue;
        }

        const unified = await processPanelUnifiedHybrid({
          panelTitle: panel.title,
          rawOcr: rawText,
          visualCue,
          tone,
          language,
          mode,
          rules,
        });
        recordTrace(unified.trace);

        const words = unified.narrationLine.split(/\s+/).filter(Boolean).length;
        const computedHold = Math.max(2.4, Number((words / 2.6 + 0.6).toFixed(1)));

        const nextPanel: DemoPanelItem = {
          ...panel,
          rawOcr: rawText,
          visualCue,
          cleanedOcr: unified.cleanedDialogue,
          recapLine: unified.narrationLine,
          directorPlan: unified.directorPlan,
          holdSeconds: computedHold,
          lastSource: unified.trace.actualSource,
          lastLatencyMs: unified.trace.latencyMs,
          lastTtftMs: unified.trace.ttftMs,
          lastTokensPerSec: unified.trace.tokensPerSec,
        };
        updatedPanels.push(nextPanel);
        setPanels((prev) => prev.map((p) => (p.id === panel.id ? nextPanel : p)));
      }

      const arcRes = await synthesizeEpisodeArcHybrid({
        seriesTitle,
        panelRecaps: updatedPanels.map((p) => p.recapLine || p.cleanedOcr || p.visualCue),
        language,
        mode,
        rules,
        onStreamChunk: (partial) => setArcSummary(partial),
      });
      recordTrace(arcRes.trace);
      setArcSummary(arcRes.text);

      toast({
        title: "Hybrid Pipeline Complete!",
        description: `Narrated & directed ${updatedPanels.length} panels. Press 'Play Storyboard Movie' or 'Export Video (.webm)'!`,
      });
    } catch (err) {
      toast({
        title: "Hybrid batch paused",
        description: err instanceof Error ? err.message : "Inference error",
        variant: "destructive",
      });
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
    const nextHist: CoDirectorMessage[] = [...chatHistory, { role: "user", text: msg }];
    setChatHistory(nextHist);
    setStreamingChatReply("");
    setBusyKey("chat");

    try {
      const panelContext = panels
        .map(
          (p, i) =>
            `Panel ${i + 1} (${p.title}): Raw="${p.rawOcr}" | Narration="${
              p.recapLine || "(not yet generated)"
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
      toast({
        title: "Co-Director Chat Needs Setup",
        description: err instanceof Error ? err.message : "Failed",
        variant: "destructive",
      });
      if (!fbConfigured) setConfigOpen(true);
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
            : "Saved to Local Snapshot (Connect Firebase for Cloud Firestore)",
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

  const activeCinemaPanel = panels[cinemaIndex] || panels[0];
  const activeCameraMove = activeCinemaPanel?.directorPlan?.cameraMove || "ken-burns-zoom-in";

  return (
    <div className="max-w-6xl mx-auto space-y-7">
      {/* Top Hero Banner + 5-Pillar Live Firebase Status Strip */}
      <div className="rounded-2xl border border-[#F5D27A]/40 bg-gradient-to-br from-[#190710]/95 via-[#13060C]/95 to-[#220915]/95 p-5 sm:p-7 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white border border-[#F5D27A]/40 text-[10px] font-mono uppercase tracking-widest">
                #BuildHybridAI 2026
              </Badge>
              <Badge variant="outline" className="border-emerald-400/50 bg-emerald-500/10 text-emerald-300 text-[10px] font-mono">
                Chrome Gemini Nano 4 (On-Device)
              </Badge>
              <Badge variant="outline" className="border-sky-400/50 bg-sky-500/10 text-sky-300 text-[10px] font-mono">
                Firebase AI Logic + Cloud Gemini
              </Badge>
            </div>
            <h1 className="font-serif text-2xl sm:text-4xl font-semibold text-[#FFF8F5] tracking-tight">
              Hybrid AI Webtoon Cinema &amp; <span className="italic gold-foil-live">Accessibility Atelier</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#FFF8F5]/75 leading-relaxed">
              Streams per-panel OCR de-noising, 6-language dramatic narration, and blind/low-vision Audio-Descriptions{" "}
              <strong className="text-[#F5D27A]">locally in Chrome via Gemini Nano 4 (`PREFER_ON_DEVICE`)</strong> at $0 token cost — seamlessly routing multimodal vision, `Schema` camera direction, and fallback to{" "}
              <strong className="text-[#F5D27A]">Cloud Gemini via Firebase AI Logic</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleWarmupNano}
              className="border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/10 text-xs"
            >
              <Zap className="h-3.5 w-3.5 mr-1.5" />
              {warmupPct !== null ? `Warming Nano (${warmupPct}%)` : "Warmup Nano 4"}
            </Button>
            <Button
              size="sm"
              onClick={() => setConfigOpen(true)}
              className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] border border-[#F5D27A]/50 text-white text-xs shadow-lg"
            >
              <Settings2 className="h-3.5 w-3.5 mr-1.5 text-[#F5D27A]" />
              {fbConfigured ? "Firebase Connected" : "Connect Firebase"}
            </Button>
          </div>
        </div>

        {/* 5-Pillar Live Diagnostic Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-white/10">
          <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1">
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
                    : "text-sky-300"
                }
              >
                {nanoStatus.status === "available"
                  ? "ON-DEVICE READY"
                  : nanoStatus.status === "downloadable"
                  ? "DOWNLOADABLE"
                  : "CLOUD FALLBACK"}
              </span>
            </div>
            <p className="text-[11px] text-white/65 line-clamp-2" title={nanoStatus.detail}>
              {nanoStatus.detail}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-sky-400" /> App Check
              </span>
              <span className={fbConfigured ? "text-emerald-400" : "text-amber-300"}>
                {fbConfigured ? appCheckMode.toUpperCase() : "DEBUG READY"}
              </span>
            </div>
            <p className="text-[11px] text-white/65 line-clamp-2">
              {fbConfigured
                ? "Attesting Firebase AI Logic calls (reCAPTCHA + debug token)."
                : "Supports debug tokens & reCAPTCHA Enterprise out of the box."}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-purple-400" /> Remote Config
              </span>
              <button
                type="button"
                onClick={() => setTab("director")}
                className="text-emerald-400 hover:underline cursor-pointer"
              >
                {rules.source.toUpperCase()} ✎
              </button>
            </div>
            <p className="text-[11px] text-white/65 line-clamp-2">
              Fallback: <code className="text-white/90">{rules.cloudFallbackModel}</code> ·{" "}
              {rules.maxWordsPerPanel}w/panel
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-amber-300" /> Firebase Auth
              </span>
              {authUser ? (
                <button
                  type="button"
                  onClick={() => signOutFirebase()}
                  className="text-[10px] text-rose-300 hover:underline flex items-center gap-0.5 cursor-pointer"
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
                  className="text-[10px] px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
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
                  className="text-[10px] px-2 py-0.5 rounded bg-[#F5D27A]/20 hover:bg-[#F5D27A]/30 text-[#F5D27A] cursor-pointer"
                >
                  Google
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#F5D27A]/35 bg-[#240B17]/80 p-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#F5D27A]">
              <span className="flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-[#F5D27A]" /> Live Telemetry
              </span>
              <span>TTFT {telemetry.avgTtftMs}ms</span>
            </div>
            <p className="text-[11px] text-white/90 font-mono">
              <span className="text-emerald-400">{telemetry.onDeviceCalls} Nano</span> ·{" "}
              <span className="text-sky-300">{telemetry.inCloudCalls} Cloud</span> ·{" "}
              <span className="text-[#F5D27A]">{telemetry.tokensSaved} tok saved</span>
            </p>
          </div>
        </div>

        {/* Sub-Navigation Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "studio" as const, label: "1. Studio & Cinema Player", icon: Film },
                { id: "benchmark" as const, label: "2. Nano vs Cloud Benchmark", icon: Gauge },
                { id: "director" as const, label: "3. Co-Director Chat & Remote Config", icon: MessageSquare },
                { id: "saved" as const, label: `4. Firestore Arcs & Trace (${traces.length})`, icon: FolderOpen },
              ]
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shadow-md border border-[#F5D27A]/50"
                      : "bg-black/30 text-white/70 hover:text-white border border-white/10"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {nanoStatus.status !== "available" && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText("chrome://flags/#prompt-api-for-gemini-nano");
                toast({
                  title: "Copied Chrome Flag URI",
                  description: "Paste chrome://flags/#prompt-api-for-gemini-nano in Chrome's address bar to enable local Nano 4!",
                });
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#F5D27A] hover:underline cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              Copy chrome://flags for Local Nano 4
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: STUDIO WORKBENCH & INTERACTIVE KEN BURNS CINEMA PLAYER         */}
      {/* ===================================================================== */}
      {activeTab === "studio" && (
        <div className="space-y-6">
          {/* Interactive 16:9 Cinema Storyboard Screening Stage */}
          <div className="rounded-2xl border border-[#F5D27A]/35 bg-[#0E050A] overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-5 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-[#160810]">
              <div className="flex items-center gap-2.5">
                <Clapperboard className="h-4 w-4 text-[#F5D27A]" />
                <span className="text-xs font-mono uppercase tracking-[0.18em] text-[#FFF8F5]">
                  Live Hybrid Cinema Screening Stage
                </span>
                {activeCinemaPanel?.directorPlan && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F5D27A]/15 border border-[#F5D27A]/40 text-[10px] font-mono text-[#F5D27A]">
                    🎥 {activeCinemaPanel.directorPlan.cameraMove} · ⚡ {activeCinemaPanel.directorPlan.emotionTag} · 🎵{" "}
                    {activeCinemaPanel.directorPlan.bgmMood}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-white/75 cursor-pointer mr-2">
                  <input
                    type="checkbox"
                    checked={bgmEnabled}
                    onChange={(e) => setBgmEnabled(e.target.checked)}
                  />
                  Synth BGM
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSliceActivePage}
                  disabled={busyKey !== null}
                  className="border-[#F5D27A]/40 text-[#F5D27A] hover:bg-[#F5D27A]/10 text-xs h-8 cursor-pointer"
                  title="Auto-cut this comic page into individual panels along gutters"
                >
                  {busyKey === "slicing" ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Scissors className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Slice Page → Panels
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportVideo}
                  disabled={busyKey !== null}
                  className="border-emerald-400/45 text-emerald-300 hover:bg-emerald-500/10 text-xs h-8 cursor-pointer"
                  title="Render and download real 720p Ken Burns video (.webm)"
                >
                  {videoProgress !== null ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Rendering {videoProgress}%
                    </>
                  ) : (
                    <>
                      <Video className="h-3.5 w-3.5 mr-1.5" /> Export Video (.webm)
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  onClick={toggleCinemaPlay}
                  className={
                    cinemaPlaying
                      ? "bg-rose-600 hover:bg-rose-700 text-white text-xs h-8"
                      : "bg-gradient-to-r from-[#F5D27A] to-[#C49334] text-[#14060C] font-semibold hover:brightness-105 text-xs h-8"
                  }
                >
                  {cinemaPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 mr-1.5" /> Stop Screening
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 mr-1.5" /> Play Storyboard Movie
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="relative aspect-[16/9] max-h-[430px] w-full bg-black overflow-hidden flex items-center justify-center">
              {/* Blurred atmospheric backdrop */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeCinemaPanel?.imageUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-30 blur-2xl scale-110"
              />

              {/* AI-Directed Ken Burns Animated Panel */}
              <motion.img
                key={`${activeCinemaPanel?.id}-${cinemaPlaying ? "play" : "idle"}-${activeCameraMove}`}
                src={activeCinemaPanel?.imageUrl}
                alt={activeCinemaPanel?.title}
                initial={
                  activeCameraMove === "pan-top-to-bottom"
                    ? { scale: 1.16, y: -28 }
                    : activeCameraMove === "slow-pull-back"
                    ? { scale: 1.2, y: 0 }
                    : activeCameraMove === "dramatic-shake"
                    ? { scale: 1.08, x: -5 }
                    : { scale: 1.0, y: 8 }
                }
                animate={
                  cinemaPlaying
                    ? activeCameraMove === "pan-top-to-bottom"
                      ? { scale: 1.16, y: 28 }
                      : activeCameraMove === "slow-pull-back"
                      ? { scale: 1.0, y: 0 }
                      : activeCameraMove === "dramatic-shake"
                      ? { scale: 1.14, x: [0, -6, 6, -4, 4, 0] }
                      : { scale: 1.14, y: -10 }
                    : { scale: 1.02, y: 0 }
                }
                transition={{ duration: activeCinemaPanel?.holdSeconds || 3.5, ease: "easeInOut" }}
                className="relative z-10 h-full max-h-[410px] w-auto object-contain shadow-[0_0_50px_rgba(0,0,0,0.95)]"
              />

              {/* Cinema Subtitle Overlay */}
              <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-6 pt-10 pb-4 text-center space-y-2">
                <p className="max-w-3xl mx-auto text-sm sm:text-base font-medium text-[#FFF8F5] drop-shadow">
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
                      aria-label={`Jump to panel ${i + 1}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Controls Toolbar */}
          <div className="rounded-2xl border border-white/10 bg-card/90 p-5 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    1. Legal CC-BY 4.0 Webcomics or Upload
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
                    className="flex-1 h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  >
                    {DEMO_COMIC_STRIPS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                    {selectedStripId === "custom" && (
                      <option value="custom">Custom Auto-Sliced Strip ({panels.length} Panels)</option>
                    )}
                  </select>
                  <label className="inline-flex items-center justify-center h-9 px-3 rounded-lg border border-[#F5D27A]/40 bg-[#1B0912] text-xs text-[#F5D27A] hover:bg-[#2A0E1C] cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5 mr-1.5" />
                    Upload / Slice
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

              <div className="lg:col-span-3 space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                  2. Firebase AI Logic Mode
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMode(m.key)}
                      title={m.sub}
                      className={`px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                        mode === m.key
                          ? "border-[#E11D48] bg-[#E11D48]/15 text-foreground"
                          : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight truncate">{m.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                  3. Narration / Accessibility Tone
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {TONE_OPTIONS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setTone(t.key)}
                      className={`px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                        tone === t.key
                          ? "border-[#F5D27A] bg-[#F5D27A]/15 text-foreground"
                          : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight truncate">{t.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-2 space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Globe className="h-3 w-3 text-[#F5D27A]" /> 4. Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as TargetLanguage)}
                  className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span>
                  SDK:{" "}
                  <code className="text-[#F5D27A] font-mono">
                    {streamingEnabled ? "model.generateContentStream()" : "model.generateContent()"}
                  </code>
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-foreground/85">
                  <input
                    type="checkbox"
                    checked={streamingEnabled}
                    onChange={(e) => setStreamingEnabled(e.target.checked)}
                  />
                  Live Token Streaming
                </label>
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
                  Run Full Hybrid Pipeline ({panels.length} Panels)
                </Button>
              </div>
            </div>
          </div>

          {/* Episode Arc Summary Output */}
          {arcSummary && (
            <div className="rounded-2xl border border-[#F5D27A]/40 bg-[#1B0912]/90 p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-widest text-[#F5D27A]">
                  Episode Hook, 3-Act Summary &amp; YouTube Packaging ({language})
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
              const isDirBusy = busyKey === `dir-${panel.id}`;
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
                          className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase font-semibold ${
                            panel.lastSource === "in_cloud"
                              ? "bg-sky-500/95 text-black"
                              : "bg-emerald-400/95 text-black"
                          }`}
                        >
                          {panel.lastSource === "in_cloud"
                            ? `CLOUD · ${panel.lastLatencyMs}ms`
                            : `NANO 4 · TTFT ${panel.lastTtftMs ?? panel.lastLatencyMs}ms · ${
                                panel.lastTokensPerSec ?? ""
                              }t/s`}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => runPanelVision(panel.id)}
                        disabled={busyKey !== null}
                        className="text-[10.5px] h-8 px-2"
                        title="Multimodal Cloud Gemini Vision + OCR"
                      >
                        {isVisionBusy ? (
                          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        ) : (
                          <Eye className="h-3 w-3 mr-1 text-sky-400" />
                        )}
                        Vision+OCR
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => runPanelDirector(panel.id)}
                        disabled={busyKey !== null}
                        className="text-[10.5px] h-8 px-2 border-[#F5D27A]/35 text-[#F5D27A]"
                        title="Firebase AI Logic Schema JSON Camera Director"
                      >
                        {isDirBusy ? (
                          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        ) : (
                          <Clapperboard className="h-3 w-3 mr-1" />
                        )}
                        AI Director
                      </Button>
                    </div>
                  </div>

                  <div className="md:col-span-9 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-foreground">{panel.title}</h3>
                        <p className="text-xs text-muted-foreground">{panel.visualCue}</p>
                        {panel.directorPlan && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="px-2 py-0.5 rounded bg-[#F5D27A]/15 text-[#F5D27A] font-mono text-[10px]">
                              🎥 {panel.directorPlan.cameraMove}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono text-[10px]">
                              ⚡ {panel.directorPlan.emotionTag}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 font-mono text-[10px]">
                              🎵 {panel.directorPlan.bgmMood} ({panel.directorPlan.voicePace}x)
                            </span>
                          </div>
                        )}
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
                            <Volume2 className="h-3.5 w-3.5 mr-1" /> Voice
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
                          Stream Clean + Narrate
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
                          placeholder="Streams live via Gemini Nano 4 / Firebase AI Logic…"
                          rows={3}
                          className="text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-mono uppercase text-[#F5D27A]">
                        Final Recap / Accessibility Narration ({tone} · {language})
                      </label>
                      <Textarea
                        value={panel.recapLine}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPanels((prev) =>
                            prev.map((p) => (p.id === panel.id ? { ...p, recapLine: val } : p))
                          );
                        }}
                        placeholder="Streamed narration line appears here…"
                        rows={2}
                        className="text-xs sm:text-sm border-[#F5D27A]/30"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: HEAD-TO-HEAD ON-DEVICE NANO 4 vs CLOUD GEMINI BENCHMARK ARENA  */}
      {/* ===================================================================== */}
      {activeTab === "benchmark" && (
        <div className="rounded-2xl border border-[#F5D27A]/35 bg-card/95 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-foreground">
                On-Device Gemini Nano 4 vs. Cloud Gemini Benchmark Arena
              </h2>
              <p className="text-xs text-muted-foreground">
                Executes the identical comic panel narration prompt through{" "}
                <code className="text-emerald-400">InferenceMode.ONLY_ON_DEVICE</code> and{" "}
                <code className="text-sky-400">InferenceMode.ONLY_IN_CLOUD</code> to compare latency, TTFT, cost, and privacy.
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
                className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-xs"
              >
                {busyKey === "benchmark" ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Gauge className="h-4 w-4 mr-1.5" />
                )}
                Run Head-to-Head Benchmark
              </Button>
            </div>
          </div>

          {!benchResult ? (
            <div className="rounded-xl border border-dashed border-border py-12 text-center space-y-2">
              <Gauge className="h-8 w-8 mx-auto text-[#F5D27A]/70" />
              <p className="text-sm font-medium">Ready to Benchmark Hybrid Execution</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Click <strong>Run Head-to-Head Benchmark</strong> above to measure live Time-To-First-Token, total latency, tokens/sec, and API spend side-by-side.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* On-Device Card */}
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/15 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-emerald-300 font-semibold">
                    <Cpu className="h-4 w-4" /> Chrome Gemini Nano 4 (`ONLY_ON_DEVICE`)
                  </span>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-mono text-[10px]">
                    $0.000000 / call
                  </Badge>
                </div>
                {benchResult.onDevice.supported ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-black/35 p-2.5">
                        <div className="text-[10px] font-mono text-muted-foreground">TTFT</div>
                        <div className="text-base font-bold text-emerald-300">
                          {benchResult.onDevice.ttftMs}ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2.5">
                        <div className="text-[10px] font-mono text-muted-foreground">TOTAL</div>
                        <div className="text-base font-bold text-white">
                          {benchResult.onDevice.latencyMs}ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2.5">
                        <div className="text-[10px] font-mono text-muted-foreground">SPEED</div>
                        <div className="text-base font-bold text-[#F5D27A]">
                          {benchResult.onDevice.tokensPerSec} t/s
                        </div>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-white/90 bg-black/30 rounded-xl p-3.5 leading-relaxed">
                      {benchResult.onDevice.text}
                    </p>
                    <p className="text-[11px] text-emerald-300/80 font-mono">
                      ✓ 100% Private Browser Memory · Works Offline · Zero Cloud Quota Used
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-amber-300 bg-black/30 rounded-xl p-4">
                    {benchResult.onDevice.error}
                  </p>
                )}
              </div>

              {/* Cloud Card */}
              <div className="rounded-2xl border border-sky-500/40 bg-sky-950/15 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-sky-300 font-semibold">
                    <Cloud className="h-4 w-4" /> Cloud Gemini (`ONLY_IN_CLOUD`)
                  </span>
                  <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/40 font-mono text-[10px]">
                    ${benchResult.inCloud.costUsd.toFixed(6)} est.
                  </Badge>
                </div>
                {benchResult.inCloud.supported ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-black/35 p-2.5">
                        <div className="text-[10px] font-mono text-muted-foreground">TTFT</div>
                        <div className="text-base font-bold text-sky-300">
                          {benchResult.inCloud.ttftMs}ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2.5">
                        <div className="text-[10px] font-mono text-muted-foreground">TOTAL</div>
                        <div className="text-base font-bold text-white">
                          {benchResult.inCloud.latencyMs}ms
                        </div>
                      </div>
                      <div className="rounded-lg bg-black/35 p-2.5">
                        <div className="text-[10px] font-mono text-muted-foreground">SPEED</div>
                        <div className="text-base font-bold text-[#F5D27A]">
                          {benchResult.inCloud.tokensPerSec} t/s
                        </div>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-white/90 bg-black/30 rounded-xl p-3.5 leading-relaxed">
                      {benchResult.inCloud.text}
                    </p>
                    <p className="text-[11px] text-sky-300/80 font-mono">
                      ✓ Attested by Firebase App Check · Supports Multimodal Images &amp; Long Context
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-amber-300 bg-black/30 rounded-xl p-4">
                    {benchResult.inCloud.error}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: MULTI-TURN CO-DIRECTOR CHAT (`startChat`) & REMOTE CONFIG LAB  */}
      {/* ===================================================================== */}
      {activeTab === "director" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Multi-Turn Story Co-Director Chat */}
          <div className="lg:col-span-7 rounded-2xl border border-[#F5D27A]/35 bg-card/95 p-5 flex flex-col space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-foreground flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-[#F5D27A]" />
                Hybrid Story Co-Director (`model.startChat`)
              </h2>
              <p className="text-xs text-muted-foreground">
                Multi-turn conversational assistant with full awareness of your active strip&apos;s panels, routed via{" "}
                <code className="text-[#F5D27A]">{mode}</code>.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_DIRECTOR_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendChat(q)}
                  disabled={busyKey !== null}
                  className="text-[11px] px-2.5 py-1 rounded-full border border-[#F5D27A]/30 bg-[#1B0912] text-[#FFF8F5]/85 hover:border-[#F5D27A] cursor-pointer text-left"
                >
                  ✨ {q.slice(0, 52)}…
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-[260px] max-h-[380px] overflow-y-auto rounded-xl border border-border bg-black/30 p-3.5 space-y-3">
              {chatHistory.length === 0 && !streamingChatReply ? (
                <p className="text-xs text-muted-foreground text-center py-14">
                  Click one of the prompt chips above or ask anything about pacing, YouTube titles, dialogue polish, or accessibility!
                </p>
              ) : (
                chatHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-3 text-xs sm:text-sm whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-[#E11D48]/20 border border-[#E11D48]/40 ml-8 text-white"
                        : "bg-card border border-white/10 mr-6 text-[#FFF8F5]"
                    }`}
                  >
                    {m.role === "model" && m.source && (
                      <div className="text-[10px] font-mono uppercase text-[#F5D27A] mb-1">
                        {m.source === "in_cloud" ? "☁ IN_CLOUD" : "⚡ ON_DEVICE (NANO 4)"} ·{" "}
                        {m.latencyMs}ms
                      </div>
                    )}
                    {m.text}
                  </div>
                ))
              )}
              {streamingChatReply && (
                <div className="rounded-xl p-3 text-xs sm:text-sm whitespace-pre-wrap bg-card border border-[#F5D27A]/40 mr-6 text-[#FFF8F5]">
                  <div className="text-[10px] font-mono uppercase text-emerald-300 mb-1">
                    Streaming live…
                  </div>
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
                placeholder="Ask Co-Director to punch up tension, write YouTube chapters, or check continuity…"
                className="text-xs"
              />
              <Button
                onClick={() => handleSendChat()}
                disabled={busyKey !== null || !chatInput.trim()}
                size="sm"
                className="bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white shrink-0"
              >
                {busyKey === "chat" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Right: Live Firebase Remote Config Lab */}
          <div className="lg:col-span-5 rounded-2xl border border-border bg-card/95 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-semibold text-foreground flex items-center gap-2">
                  <Sliders className="h-5 w-5 text-purple-400" />
                  Remote Config Live Lab
                </h2>
                <p className="text-xs text-muted-foreground">
                  Inspect or live-tune the parameters fetched via <code className="text-xs">firebase/remote-config</code>.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const fresh = await loadRemoteHybridRules();
                  setRules(fresh);
                  toast({
                    title: "Remote Config Synced",
                    description: `Active source: ${fresh.source}`,
                  });
                }}
                className="text-xs h-8"
              >
                <RefreshCw className="h-3 w-3 mr-1" /> Fetch
              </Button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-mono text-[11px] text-muted-foreground">
                  cloud_fallback_model
                </label>
                <select
                  value={rules.cloudFallbackModel}
                  onChange={(e) =>
                    setRules((prev) => ({ ...prev, cloudFallbackModel: e.target.value }))
                  }
                  className="w-full h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-mono"
                >
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fastest · High Quota)</option>
                  <option value="gemini-3.8-flash">gemini-3.8-flash (Balanced)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-mono text-[11px] text-muted-foreground">
                  max_words_per_panel ({rules.maxWordsPerPanel} words)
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
                <label className="font-mono text-[11px] text-muted-foreground">
                  narration_system_prompt
                </label>
                <Textarea
                  value={rules.narrationSystemPrompt}
                  onChange={(e) =>
                    setRules((prev) => ({ ...prev, narrationSystemPrompt: e.target.value }))
                  }
                  rows={4}
                  className="text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: SAVED FIRESTORE ARCS & LIVE EXECUTION TRACE LOG                */}
      {/* ===================================================================== */}
      {activeTab === "saved" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#F5D27A]/35 bg-card/95 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-semibold text-foreground">
                  Saved Cloud Firestore Projects (`hybrid_recap_projects`)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Reload any saved multi-panel recap script &amp; telemetry snapshot back into the studio.
                </p>
              </div>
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
              <p className="text-xs text-muted-foreground py-8 text-center border border-dashed border-border rounded-xl">
                No saved projects yet. Run a strip in the Studio tab and click &quot;Save to Firestore&quot;!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {savedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-black/25 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate text-foreground">{proj.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {proj.panels.length} panels · {proj.narrationStyle} ·{" "}
                        <span className="text-emerald-400">{proj.telemetry.onDeviceCalls} Nano</span> /{" "}
                        <span className="text-sky-300">{proj.telemetry.inCloudCalls} Cloud</span>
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

          {/* Live Execution Trace Log */}
          <div className="rounded-2xl border border-border bg-card/95 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Live Firebase AI Logic Execution Trace (`response.inferenceSource`)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Verifies whether each prompt executed locally on Chrome Gemini Nano 4 (`on_device`) or on Cloud Gemini (`in_cloud`), with TTFT and throughput.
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
                No inference calls recorded yet. Run any panel in the Studio tab to watch live routing!
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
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
                        {t.actualSource === "in_cloud" ? "☁ IN_CLOUD" : "⚡ ON_DEVICE (NANO 4)"}
                      </span>
                      <span className="font-medium text-foreground shrink-0">{t.task}</span>
                      <span className="text-muted-foreground truncate max-w-md">
                        “{t.preview}”
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground shrink-0">
                      TTFT {t.ttftMs}ms · Total {t.latencyMs}ms · {t.tokensPerSec}t/s · {t.timestamp}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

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
