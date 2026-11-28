"use client";

import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  Schema,
  type HybridParams,
  type InlineDataPart,
  type Content,
} from "firebase/ai";
import {
  getFirebaseBundle,
  DEFAULT_REMOTE_RULES,
  type RemoteHybridRules,
} from "./services";
import type { PanelDirectorPlan } from "@/lib/demo-comics";

export type HybridModeKey =
  | "prefer_on_device"
  | "only_on_device"
  | "prefer_in_cloud"
  | "only_in_cloud";

export type NarrationTone =
  | "dramatic"
  | "concise"
  | "first_person"
  | "accessibility";

export type TargetLanguage =
  | "English"
  | "Spanish"
  | "Japanese"
  | "Korean"
  | "French"
  | "Urdu";

export type ChromeNanoAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "unsupported_browser";

export interface HybridCallTrace {
  id: string;
  timestamp: string;
  task: string;
  requestedMode: HybridModeKey;
  actualSource: "on_device" | "in_cloud" | "chrome_nano_direct";
  ttftMs: number;
  latencyMs: number;
  tokensPerSec: number;
  estimatedTokens: number;
  preview: string;
}

export interface HybridResult {
  text: string;
  trace: HybridCallTrace;
}

export interface HeadToHeadBenchmarkResult {
  promptPreview: string;
  onDevice: {
    supported: boolean;
    text: string;
    ttftMs: number;
    latencyMs: number;
    tokensPerSec: number;
    costUsd: number;
    error?: string;
  };
  inCloud: {
    supported: boolean;
    text: string;
    ttftMs: number;
    latencyMs: number;
    tokensPerSec: number;
    costUsd: number;
    error?: string;
  };
}

export interface CoDirectorMessage {
  role: "user" | "model";
  text: string;
  source?: "on_device" | "in_cloud" | "chrome_nano_direct";
  latencyMs?: number;
}

const MODE_MAP: Record<HybridModeKey, InferenceMode> = {
  prefer_on_device: InferenceMode.PREFER_ON_DEVICE,
  only_on_device: InferenceMode.ONLY_ON_DEVICE,
  prefer_in_cloud: InferenceMode.PREFER_IN_CLOUD,
  only_in_cloud: InferenceMode.ONLY_IN_CLOUD,
};

/**
 * Inspects Chrome's built-in Prompt API (Gemini Nano 4) availability so users
 * and judges can immediately verify local hardware readiness alongside Firebase AI Logic.
 */
export async function detectChromeNanoStatus(): Promise<{
  status: ChromeNanoAvailability;
  detail: string;
}> {
  if (typeof window === "undefined") {
    return { status: "unsupported_browser", detail: "Server render" };
  }

  const win = window as unknown as {
    LanguageModel?: {
      availability?: () => Promise<string>;
      create?: (opts?: unknown) => Promise<{
        prompt: (s: string) => Promise<string>;
        promptStreaming?: (s: string) => AsyncIterable<string>;
        destroy?: () => void;
      }>;
    };
    ai?: {
      languageModel?: {
        capabilities?: () => Promise<{ available?: string }>;
        create?: (opts?: unknown) => Promise<{
          prompt: (s: string) => Promise<string>;
          promptStreaming?: (s: string) => AsyncIterable<string>;
          destroy?: () => void;
        }>;
      };
    };
  };

  try {
    if (win.LanguageModel?.availability) {
      const avail = await win.LanguageModel.availability();
      if (avail === "available" || avail === "readily") {
        return {
          status: "available",
          detail: "Chrome Gemini Nano 4 is downloaded and ready on-device ($0/token).",
        };
      }
      if (avail === "downloadable" || avail === "after-download") {
        return {
          status: "downloadable",
          detail: "Gemini Nano 4 is supported — click 'Warmup Nano 4' to initialize weights.",
        };
      }
      if (avail === "downloading") {
        return {
          status: "downloading",
          detail: "Chrome is actively downloading Gemini Nano 4 weights.",
        };
      }
      return {
        status: "unavailable",
        detail: `LanguageModel.availability()="${avail}" — Firebase AI Logic Cloud Fallback active.`,
      };
    }

    if (win.ai?.languageModel?.capabilities) {
      const caps = await win.ai.languageModel.capabilities();
      if (caps?.available === "readily") {
        return {
          status: "available",
          detail: "window.ai Gemini Nano model is ready on-device.",
        };
      }
      if (caps?.available === "after-download") {
        return {
          status: "downloadable",
          detail: "window.ai Gemini Nano is downloadable.",
        };
      }
    }

    return {
      status: "unavailable",
      detail:
        "Chrome Prompt API flags not enabled yet — Firebase AI Logic seamlessly routes to Cloud Gemini.",
    };
  } catch (err) {
    return {
      status: "unavailable",
      detail: err instanceof Error ? err.message : "Prompt API check failed",
    };
  }
}

/**
 * Uses Firebase AI Logic's official `model.initializeDeviceModel(onProgress)` API
 * (or Chrome's `LanguageModel.create({ monitor })`) to warm up / download Gemini Nano 4
 * with live percentage progress!
 */
export async function warmupOnDeviceModel(
  onProgress?: (pct: number) => void
): Promise<{ ok: boolean; detail: string }> {
  const bundle = getFirebaseBundle();
  if (bundle) {
    try {
      const model = getGenerativeModel(bundle.ai, {
        mode: InferenceMode.PREFER_ON_DEVICE,
      });
      await model.initializeDeviceModel((val) => {
        const pct = val <= 1 ? Math.round(val * 100) : Math.round(val);
        onProgress?.(Math.min(100, Math.max(0, pct)));
      });
      onProgress?.(100);
      return {
        ok: true,
        detail: "Gemini Nano 4 initialized via Firebase AI Logic initializeDeviceModel().",
      };
    } catch (e) {
      return {
        ok: false,
        detail: e instanceof Error ? e.message : "initializeDeviceModel failed",
      };
    }
  }

  // Direct Chrome Prompt API monitor fallback when Firebase cloud config isn't entered yet
  if (typeof window !== "undefined") {
    const win = window as unknown as {
      LanguageModel?: {
        create?: (opts?: unknown) => Promise<{ destroy?: () => void }>;
      };
    };
    if (win.LanguageModel?.create) {
      try {
        const session = await win.LanguageModel.create({
          monitor(m: { addEventListener: (ev: string, cb: (e: { loaded?: number }) => void) => void }) {
            m.addEventListener("downloadprogress", (e) => {
              const pct = Math.round((e.loaded ?? 0) * 100);
              onProgress?.(pct);
            });
          },
        });
        session.destroy?.();
        onProgress?.(100);
        return { ok: true, detail: "Chrome Gemini Nano 4 session warmed up locally." };
      } catch (e) {
        return {
          ok: false,
          detail: e instanceof Error ? e.message : "Enable chrome://flags/#prompt-api-for-gemini-nano first.",
        };
      }
    }
  }

  return {
    ok: false,
    detail: "Enable Chrome Gemini Nano 4 flags or connect Firebase AI Logic first.",
  };
}

const CLOUD_MODEL_CASCADE = [
  "gemini-3.8-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash-lite",
];

function getModelCascade(preferred?: string): string[] {
  const first = preferred || "gemini-3.8-flash-lite";
  return [first, ...CLOUD_MODEL_CASCADE.filter((m) => m !== first)];
}

function buildHybridParams(
  effectiveMode: HybridModeKey,
  rules: RemoteHybridRules,
  extraGenerationConfig?: Record<string, unknown>,
  overrideCloudModel?: string
): HybridParams {
  return {
    mode: MODE_MAP[effectiveMode],
    inCloudParams: {
      model: overrideCloudModel || rules.cloudFallbackModel || "gemini-3.8-flash-lite",
      systemInstruction: rules.narrationSystemPrompt,
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 420,
        // Disable hidden thinking tokens so comic panel cleanup & narration stream in ~1-2s
        thinkingConfig: {
          thinkingBudget: 0,
        },
        ...extraGenerationConfig,
      },
    },
    onDeviceParams: {
      createOptions: {
        initialPrompts: [
          {
            role: "system",
            content: [
              {
                type: "text",
                value: rules.narrationSystemPrompt,
              },
            ],
          },
        ],
      },
    },
  };
}

function isFailoverError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("[500") ||
    msg.includes("[503") ||
    msg.includes("[429") ||
    msg.includes("[404") ||
    msg.includes("high demand") ||
    msg.includes("quota") ||
    msg.includes("no longer available") ||
    msg.includes("timeout")
  );
}

async function withModelCascade<T>(
  preferredModel: string | undefined,
  fn: (cloudModel: string) => Promise<T>
): Promise<T> {
  const models = getModelCascade(preferredModel);
  let lastErr: unknown;
  for (let i = 0; i < models.length; i++) {
    try {
      return await fn(models[i]);
    } catch (err) {
      lastErr = err;
      if (!isFailoverError(err) || i === models.length - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 450));
    }
  }
  throw lastErr;
}

/**
 * Primary Hybrid AI Inference call with live Token-by-Token Streaming (`generateContentStream`)
 * + non-streaming fallback, measuring TTFT (`ttftMs`), Total Latency (`latencyMs`),
 * Throughput (`tokensPerSec`), and exact `response.inferenceSource` (`ON_DEVICE` vs `IN_CLOUD`).
 */
export async function executeHybridPrompt(params: {
  taskName: string;
  prompt: string;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
  inlineImageDataUrl?: string;
  stream?: boolean;
  onStreamChunk?: (partialText: string) => void;
  extraGenerationConfig?: Record<string, unknown>;
}): Promise<HybridResult> {
  const rules = params.rules || DEFAULT_REMOTE_RULES;
  const t0 = performance.now();
  let ttftMs = 0;
  const bundle = getFirebaseBundle();

  const effectiveMode: HybridModeKey = params.inlineImageDataUrl
    ? "only_in_cloud"
    : params.mode;

  if (bundle) {
    const useStreaming = params.stream !== false && !params.extraGenerationConfig?.responseSchema;

    if (useStreaming) {
      const { text, finalResp } = await withModelCascade(
        rules.cloudFallbackModel,
        async (cloudModel) => {
          const hybridParams = buildHybridParams(
            effectiveMode,
            rules,
            params.extraGenerationConfig,
            cloudModel
          );
          const model = getGenerativeModel(bundle.ai, hybridParams);
          const streamRes = params.inlineImageDataUrl
            ? await model.generateContentStream([
                params.prompt,
                dataUrlToInlinePart(params.inlineImageDataUrl),
              ])
            : await model.generateContentStream(params.prompt);

          let accumulated = "";
          for await (const chunk of streamRes.stream) {
            const piece = chunk.text();
            if (piece) {
              if (!ttftMs) ttftMs = Math.round(performance.now() - t0);
              accumulated += piece;
              params.onStreamChunk?.(accumulated);
            }
          }
          const resp = await streamRes.response;
          return { text: (accumulated || resp.text()).trim(), finalResp: resp };
        }
      );
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      if (!ttftMs) ttftMs = latencyMs;

      const src = finalResp.inferenceSource;
      const actualSource: HybridCallTrace["actualSource"] =
        src === InferenceSource.ON_DEVICE ? "on_device" : "in_cloud";

      const estimatedTokens = Math.max(
        10,
        Math.round((params.prompt.length + text.length) / 4)
      );
      const outTokens = Math.max(4, Math.round(text.length / 4));
      const tokensPerSec = Number(((outTokens / latencyMs) * 1000).toFixed(1));

      return {
        text,
        trace: {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toLocaleTimeString(),
          task: params.taskName,
          requestedMode: effectiveMode,
          actualSource,
          ttftMs,
          latencyMs,
          tokensPerSec,
          estimatedTokens,
          preview: text.slice(0, 110),
        },
      };
    }

    // Non-streaming path (used for Schema JSON structured output or when stream=false)
    const result = await withModelCascade(
      rules.cloudFallbackModel,
      async (cloudModel) => {
        const hybridParams = buildHybridParams(
          effectiveMode,
          rules,
          params.extraGenerationConfig,
          cloudModel
        );
        const model = getGenerativeModel(bundle.ai, hybridParams);
        return params.inlineImageDataUrl
          ? model.generateContent([
              params.prompt,
              dataUrlToInlinePart(params.inlineImageDataUrl),
            ])
          : model.generateContent(params.prompt);
      }
    );

    const text = result.response.text().trim();
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    const src = result.response.inferenceSource;
    const actualSource: HybridCallTrace["actualSource"] =
      src === InferenceSource.ON_DEVICE ? "on_device" : "in_cloud";
    const estimatedTokens = Math.max(
      10,
      Math.round((params.prompt.length + text.length) / 4)
    );
    const outTokens = Math.max(4, Math.round(text.length / 4));
    const tokensPerSec = Number(((outTokens / latencyMs) * 1000).toFixed(1));

    return {
      text,
      trace: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString(),
        task: params.taskName,
        requestedMode: effectiveMode,
        actualSource,
        ttftMs: latencyMs,
        latencyMs,
        tokensPerSec,
        estimatedTokens,
        preview: text.slice(0, 110),
      },
    };
  }

  // Zero-config local Chrome Gemini Nano 4 path (works even before entering Firebase Cloud keys!)
  if (!params.inlineImageDataUrl && effectiveMode !== "only_in_cloud") {
    const directRes = await tryDirectChromeNano(
      rules.narrationSystemPrompt,
      params.prompt,
      params.onStreamChunk
    );
    if (directRes) {
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      const outTokens = Math.max(4, Math.round(directRes.text.length / 4));
      return {
        text: directRes.text,
        trace: {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toLocaleTimeString(),
          task: params.taskName,
          requestedMode: effectiveMode,
          actualSource: "chrome_nano_direct",
          ttftMs: directRes.ttftMs || latencyMs,
          latencyMs,
          tokensPerSec: Number(((outTokens / latencyMs) * 1000).toFixed(1)),
          estimatedTokens: Math.max(
            10,
            Math.round((params.prompt.length + directRes.text.length) / 4)
          ),
          preview: directRes.text.slice(0, 110),
        },
      };
    }
  }

  throw new Error(
    "Click 'Connect Firebase' (top-right) to enable Firebase AI Logic Cloud + Hybrid routing, or enable Chrome Gemini Nano 4 flags for 100% local execution."
  );
}

async function tryDirectChromeNano(
  systemPrompt: string,
  userPrompt: string,
  onStreamChunk?: (partial: string) => void
): Promise<{ text: string; ttftMs: number } | null> {
  if (typeof window === "undefined") return null;
  const t0 = performance.now();
  const win = window as unknown as {
    LanguageModel?: {
      create?: (opts?: unknown) => Promise<{
        prompt: (s: string) => Promise<string>;
        promptStreaming?: (s: string) => AsyncIterable<string>;
        destroy?: () => void;
      }>;
    };
    ai?: {
      languageModel?: {
        create?: (opts?: unknown) => Promise<{
          prompt: (s: string) => Promise<string>;
          promptStreaming?: (s: string) => AsyncIterable<string>;
          destroy?: () => void;
        }>;
      };
    };
  };

  try {
    if (win.LanguageModel?.create) {
      const session = await win.LanguageModel.create({
        initialPrompts: [{ role: "system", content: systemPrompt }],
      });
      if (session.promptStreaming && onStreamChunk) {
        let acc = "";
        let ttft = 0;
        for await (const chunk of session.promptStreaming(userPrompt)) {
          if (!ttft) ttft = Math.round(performance.now() - t0);
          // Chrome promptStreaming may emit deltas or cumulative strings depending on build
          acc = chunk.startsWith(acc) ? chunk : acc + chunk;
          onStreamChunk(acc);
        }
        session.destroy?.();
        return { text: acc.trim(), ttftMs: ttft };
      }
      const out = await session.prompt(userPrompt);
      const ttft = Math.round(performance.now() - t0);
      session.destroy?.();
      return { text: out.trim(), ttftMs: ttft };
    }
    if (win.ai?.languageModel?.create) {
      const session = await win.ai.languageModel.create({ systemPrompt });
      const out = await session.prompt(userPrompt);
      const ttft = Math.round(performance.now() - t0);
      session.destroy?.();
      return { text: out.trim(), ttftMs: ttft };
    }
  } catch {
    return null;
  }
  return null;
}

function dataUrlToInlinePart(dataUrl: string): InlineDataPart {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Panel image must be a base64 data URL for multimodal cloud inference.");
  }
  return {
    type: "inlineData",
    inlineData: {
      mimeType: match[1],
      data: match[2],
    },
  };
}

export async function processPanelUnifiedHybrid(params: {
  panelTitle: string;
  rawOcr: string;
  visualCue: string;
  tone: NarrationTone;
  language?: TargetLanguage;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
}): Promise<{
  cleanedDialogue: string;
  narrationLine: string;
  directorPlan: PanelDirectorPlan;
  trace: HybridCallTrace;
}> {
  const maxWords = params.rules?.maxWordsPerPanel || 42;
  const targetLang = params.language || "English";
  const toneGuide: Record<NarrationTone, string> = {
    dramatic: "tense, cinematic 3rd-person comic recap narrator",
    concise: "crisp 1-sentence story beat summary",
    first_person: "immersive 1st-person protagonist inner monologue",
    accessibility: "rich Audio-Description for blind/low-vision comic readers",
  };

  const unifiedSchema = Schema.object({
    properties: {
      cleanedDialogue: Schema.string({
        description: "Clean English dialogue with SFX/watermarks removed and OCR typos fixed.",
      }),
      narrationLine: Schema.string({
        description: `Spoken narration line (${maxWords} words max) in ${targetLang}.`,
      }),
      cameraMove: Schema.enumString({
        enum: [
          "ken-burns-zoom-in",
          "pan-top-to-bottom",
          "dramatic-shake",
          "slow-pull-back",
          "static-focus",
        ],
      }),
      emotionTag: Schema.enumString({
        enum: ["tension", "shock", "triumph", "mystery", "sorrow", "calm"],
      }),
      bgmMood: Schema.enumString({
        enum: ["orchestral-pulse", "cyber-synth", "dark-ambient", "heroic-strings"],
      }),
      voicePace: Schema.number({
        description: "Speech rate between 0.88 and 1.16",
      }),
      sfxCue: Schema.string({
        description: "2-4 word sound cue",
      }),
    },
  });

  const prompt = [
    `Process this comic panel in ONE JSON object:`,
    `1) cleanedDialogue: strip SFX (KRAAK, WHOOSH, watermarks) and repair OCR typos (0->O, 1->I, 3->E, 4->A, 5->S).`,
    `2) narrationLine: write a ${toneGuide[params.tone]} line (${maxWords} words max) in ${targetLang}.`,
    `3) cameraMove, emotionTag, bgmMood, voicePace (0.88-1.16), sfxCue for cinema playback.`,
    `Panel: ${params.panelTitle} — ${params.visualCue}`,
    `Raw OCR: """${params.rawOcr}"""`,
  ].join("\n");

  const res = await executeHybridPrompt({
    taskName: `Unified Panel AI (${params.tone} · ${targetLang})`,
    prompt,
    mode: params.mode,
    rules: params.rules,
    stream: false,
    extraGenerationConfig: {
      responseMimeType: "application/json",
      responseSchema: unifiedSchema,
    },
  });

  const plan = safeParseDirectorJson(res.text);
  let cleanedDialogue = params.rawOcr;
  let narrationLine = res.text;
  try {
    const cleaned = res.text.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    const obj = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned);
    if (typeof obj.cleanedDialogue === "string" && obj.cleanedDialogue.trim()) {
      cleanedDialogue = obj.cleanedDialogue.trim();
    }
    if (typeof obj.narrationLine === "string" && obj.narrationLine.trim()) {
      narrationLine = obj.narrationLine.trim();
    }
  } catch {
    // If local Nano returned plain text instead of JSON, use it gracefully as narration
    narrationLine = res.text;
  }

  return {
    cleanedDialogue,
    narrationLine,
    directorPlan: plan,
    trace: res.trace,
  };
}

export async function cleanPanelOcrHybrid(params: {
  rawOcr: string;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
  stream?: boolean;
  onStreamChunk?: (partial: string) => void;
}): Promise<HybridResult> {
  const sfxNote =
    params.rules?.enableSfxStripper !== false
      ? "Remove non-story sound effects (like KRAAK, WHOOSH, BAM, SFX) and scan watermarks."
      : "Keep sound effects only if meaningful.";

  const prompt = [
    "Task: Repair noisy comic/webtoon OCR text into clean, natural English dialogue.",
    sfxNote,
    "Fix leetspeak/digit substitutions (0->O, 1->I/L, 3->E, 4->A, 5->S), broken hyphenations, and ALL-CAPS shouting into readable casing.",
    "Return ONLY the cleaned dialogue text (or '[Silent Action Beat]' if no spoken words remain), with zero commentary.",
    "",
    `Raw OCR: """${params.rawOcr}"""`,
  ].join("\n");

  return executeHybridPrompt({
    taskName: "OCR Garble Repair",
    prompt,
    mode: params.mode,
    rules: params.rules,
    stream: params.stream,
    onStreamChunk: params.onStreamChunk,
  });
}

export async function rewritePanelRecapHybrid(params: {
  panelTitle: string;
  cleanedDialogue: string;
  visualCue: string;
  tone: NarrationTone;
  language?: TargetLanguage;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
  stream?: boolean;
  onStreamChunk?: (partial: string) => void;
}): Promise<HybridResult> {
  const maxWords = params.rules?.maxWordsPerPanel || 42;
  const targetLang = params.language || "English";
  const toneGuide: Record<NarrationTone, string> = {
    dramatic:
      "Write a tense, cinematic 3rd-person narrator line like a top comic recap storyteller.",
    concise:
      "Write a crisp, fast-paced 1-sentence story beat summary with zero fluff.",
    first_person:
      "Write an immersive 1st-person inner-monologue line from the protagonist's perspective.",
    accessibility:
      "Write a rich Audio-Description + spoken line for blind or low-vision comic readers, clearly describing visual action, expression, and dialogue.",
  };

  const prompt = [
    `Task: Rewrite this comic panel into a spoken narration line (${maxWords} words max) in ${targetLang}.`,
    `Style: ${toneGuide[params.tone]}`,
    `Panel Context: ${params.panelTitle} — ${params.visualCue}`,
    `Panel Dialogue: """${params.cleanedDialogue}"""`,
    `Output Language: ${targetLang} ONLY. Return ONLY the final spoken narration sentence(s), no quotes or labels.`,
  ].join("\n");

  return executeHybridPrompt({
    taskName: `Recap (${params.tone} · ${targetLang})`,
    prompt,
    mode: params.mode,
    rules: params.rules,
    stream: params.stream,
    onStreamChunk: params.onStreamChunk,
  });
}

/**
 * Uses Firebase AI Logic Structured Output (`Schema.object` + `responseMimeType: "application/json"`)
 * to generate deterministic AI Cinema Director camera motion, emotion tags, BGM mood, and voice pacing!
 */
export async function directPanelStructuredHybrid(params: {
  panelTitle: string;
  visualCue: string;
  dialogue: string;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
}): Promise<{ plan: PanelDirectorPlan; trace: HybridCallTrace }> {
  const directorSchema = Schema.object({
    properties: {
      cameraMove: Schema.enumString({
        enum: [
          "ken-burns-zoom-in",
          "pan-top-to-bottom",
          "dramatic-shake",
          "slow-pull-back",
          "static-focus",
        ],
      }),
      emotionTag: Schema.enumString({
        enum: ["tension", "shock", "triumph", "mystery", "sorrow", "calm"],
      }),
      bgmMood: Schema.enumString({
        enum: ["orchestral-pulse", "cyber-synth", "dark-ambient", "heroic-strings"],
      }),
      voicePace: Schema.number({
        description: "Speech rate multiplier between 0.85 and 1.18",
      }),
      sfxCue: Schema.string({
        description: "Short 2-4 word Foley cue",
      }),
    },
  });

  const prompt = [
    "Return a JSON object directing the camera, emotion, BGM mood, voicePace (0.88-1.16), and sfxCue for this comic panel.",
    'Allowed cameraMove: "ken-burns-zoom-in" | "pan-top-to-bottom" | "dramatic-shake" | "slow-pull-back" | "static-focus".',
    'Allowed emotionTag: "tension" | "shock" | "triumph" | "mystery" | "sorrow" | "calm".',
    'Allowed bgmMood: "orchestral-pulse" | "cyber-synth" | "dark-ambient" | "heroic-strings".',
    `Panel: ${params.panelTitle} — ${params.visualCue}`,
    `Dialogue: ${params.dialogue}`,
  ].join("\n");

  const res = await executeHybridPrompt({
    taskName: "AI Cinema Director (Schema JSON)",
    prompt,
    mode: params.mode,
    rules: params.rules,
    stream: false,
    extraGenerationConfig: {
      responseMimeType: "application/json",
      responseSchema: directorSchema,
    },
  });

  const parsed = safeParseDirectorJson(res.text);
  return { plan: parsed, trace: res.trace };
}

function safeParseDirectorJson(raw: string): PanelDirectorPlan {
  try {
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    const obj = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned);
    const validMoves = [
      "ken-burns-zoom-in",
      "pan-top-to-bottom",
      "dramatic-shake",
      "slow-pull-back",
      "static-focus",
    ] as const;
    const validEmotions = ["tension", "shock", "triumph", "mystery", "sorrow", "calm"] as const;
    const validBgm = ["orchestral-pulse", "cyber-synth", "dark-ambient", "heroic-strings"] as const;

    return {
      cameraMove: validMoves.includes(obj.cameraMove) ? obj.cameraMove : "ken-burns-zoom-in",
      emotionTag: validEmotions.includes(obj.emotionTag) ? obj.emotionTag : "tension",
      bgmMood: validBgm.includes(obj.bgmMood) ? obj.bgmMood : "orchestral-pulse",
      voicePace: Math.min(1.2, Math.max(0.85, Number(obj.voicePace) || 1.02)),
      sfxCue: typeof obj.sfxCue === "string" && obj.sfxCue ? obj.sfxCue.slice(0, 36) : "Sub-bass swell",
    };
  } catch {
    return {
      cameraMove: "ken-burns-zoom-in",
      emotionTag: "tension",
      bgmMood: "orchestral-pulse",
      voicePace: 1.03,
      sfxCue: "Atmospheric pulse",
    };
  }
}

/**
 * Multimodal Cloud Gemini Vision + OCR extraction: extracts both spoken bubble text
 * AND visual scene composition in one multimodal call!
 */
export async function analyzePanelVisionCloud(params: {
  panelTitle: string;
  imageDataUrl: string;
  rules?: RemoteHybridRules;
}): Promise<{ sceneDescription: string; extractedDialogue: string; trace: HybridCallTrace }> {
  const visionSchema = Schema.object({
    properties: {
      extractedDialogue: Schema.string({
        description: "Exact dialogue text inside speech bubbles, or [Silent Action Beat] if none.",
      }),
      sceneDescription: Schema.string({
        description: "1-2 vivid sentences describing character action, expression, lighting, and framing.",
      }),
    },
  });

  const prompt = [
    `Inspect this comic panel ("${params.panelTitle}").`,
    "Extract any speech-bubble dialogue into extractedDialogue, and describe the visual action, emotion, and lighting in sceneDescription.",
  ].join(" ");

  const res = await executeHybridPrompt({
    taskName: "Multimodal Vision + OCR (Cloud)",
    prompt,
    mode: "only_in_cloud",
    rules: params.rules,
    inlineImageDataUrl: params.imageDataUrl,
    stream: false,
    extraGenerationConfig: {
      responseMimeType: "application/json",
      responseSchema: visionSchema,
    },
  });

  try {
    const obj = JSON.parse(res.text);
    return {
      sceneDescription: obj.sceneDescription || res.text,
      extractedDialogue: obj.extractedDialogue || "",
      trace: res.trace,
    };
  } catch {
    return {
      sceneDescription: res.text,
      extractedDialogue: "",
      trace: res.trace,
    };
  }
}

export async function synthesizeEpisodeArcHybrid(params: {
  seriesTitle: string;
  panelRecaps: string[];
  language?: TargetLanguage;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
  onStreamChunk?: (partial: string) => void;
}): Promise<HybridResult> {
  const numbered = params.panelRecaps
    .map((line, idx) => `Panel ${idx + 1}: ${line}`)
    .join("\n");
  const lang = params.language || "English";

  const prompt = [
    `Series: ${params.seriesTitle} (Output language: ${lang})`,
    "Given the panel-by-panel narration lines below, produce:",
    "1) VIRAL HOOK (1 gripping opening sentence for the video intro)",
    "2) ARC SUMMARY (2 sentences connecting the dramatic turning point)",
    "3) CLIFFHANGER OUTRO (1 closing teaser line)",
    "4) YOUTUBE TITLE IDEAS (2 punchy titles)",
    "",
    numbered,
  ].join("\n");

  return executeHybridPrompt({
    taskName: "Episode Arc & Hook Synthesis",
    prompt,
    mode: params.mode,
    rules: params.rules,
    stream: true,
    onStreamChunk: params.onStreamChunk,
  });
}

/**
 * Head-to-Head Benchmark Arena: runs the exact same panel rewrite prompt on
 * `ONLY_ON_DEVICE` (Chrome Gemini Nano 4) vs `ONLY_IN_CLOUD` (Cloud Gemini)
 * to measure latency, TTFT, throughput, privacy, and token cost!
 */
export async function runHeadToHeadBenchmark(params: {
  panelTitle: string;
  rawOcr: string;
  visualCue: string;
  rules?: RemoteHybridRules;
}): Promise<HeadToHeadBenchmarkResult> {
  const prompt = [
    "Clean any OCR noise/SFX and write one dramatic 25-35 word comic recap narration line.",
    `Scene: ${params.panelTitle} — ${params.visualCue}`,
    `Raw Bubble Text: """${params.rawOcr}"""`,
    "Return ONLY the final narration sentence.",
  ].join("\n");

  let onDevice: HeadToHeadBenchmarkResult["onDevice"] = {
    supported: false,
    text: "",
    ttftMs: 0,
    latencyMs: 0,
    tokensPerSec: 0,
    costUsd: 0,
  };

  try {
    const resLocal = await executeHybridPrompt({
      taskName: "Benchmark · ONLY_ON_DEVICE",
      prompt,
      mode: "only_on_device",
      rules: params.rules,
      stream: true,
    });
    onDevice = {
      supported: true,
      text: resLocal.text,
      ttftMs: resLocal.trace.ttftMs,
      latencyMs: resLocal.trace.latencyMs,
      tokensPerSec: resLocal.trace.tokensPerSec,
      costUsd: 0,
    };
  } catch (e) {
    onDevice.error =
      e instanceof Error
        ? e.message
        : "Gemini Nano 4 unavailable on this browser/device.";
  }

  let inCloud: HeadToHeadBenchmarkResult["inCloud"] = {
    supported: false,
    text: "",
    ttftMs: 0,
    latencyMs: 0,
    tokensPerSec: 0,
    costUsd: 0,
  };

  try {
    const resCloud = await executeHybridPrompt({
      taskName: "Benchmark · ONLY_IN_CLOUD",
      prompt,
      mode: "only_in_cloud",
      rules: params.rules,
      stream: true,
    });
    // Approx Gemini Flash blended token cost per 1K tokens for comparison
    const costUsd = Number(((resCloud.trace.estimatedTokens / 1_000_000) * 0.35).toFixed(6));
    inCloud = {
      supported: true,
      text: resCloud.text,
      ttftMs: resCloud.trace.ttftMs,
      latencyMs: resCloud.trace.latencyMs,
      tokensPerSec: resCloud.trace.tokensPerSec,
      costUsd,
    };
  } catch (e) {
    inCloud.error =
      e instanceof Error
        ? e.message
        : "Connect Firebase config to benchmark Cloud Gemini.";
  }

  return {
    promptPreview: prompt,
    onDevice,
    inCloud,
  };
}

/**
 * Multi-Turn Hybrid Story Co-Director Chat powered by `model.startChat({ history })`
 * in Firebase AI Logic (`firebase/ai`).
 */
export async function askStoryCoDirectorHybrid(params: {
  seriesTitle: string;
  panelContext: string;
  history: CoDirectorMessage[];
  userMessage: string;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
  onStreamChunk?: (partial: string) => void;
}): Promise<HybridResult> {
  const rules = params.rules || DEFAULT_REMOTE_RULES;
  const bundle = getFirebaseBundle();
  const t0 = performance.now();

  const contextualPrompt = [
    `Current Comic Strip: "${params.seriesTitle}"`,
    "Panels Snapshot:",
    params.panelContext,
    "",
    `Creator Request: ${params.userMessage}`,
  ].join("\n");

  if (bundle) {
    const hybridParams = buildHybridParams(params.mode, rules);
    const model = getGenerativeModel(bundle.ai, hybridParams);

    const formattedHistory: Content[] = params.history.slice(-6).map((m) => ({
      role: m.role,
      parts: [{ type: "text", text: m.text }],
    }));

    const chat = model.startChat({ history: formattedHistory });
    const streamRes = await chat.sendMessageStream(contextualPrompt);

    let ttftMs = 0;
    let accumulated = "";
    for await (const chunk of streamRes.stream) {
      const piece = chunk.text();
      if (piece) {
        if (!ttftMs) ttftMs = Math.round(performance.now() - t0);
        accumulated += piece;
        params.onStreamChunk?.(accumulated);
      }
    }
    const finalResp = await streamRes.response;
    const text = (accumulated || finalResp.text()).trim();
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    if (!ttftMs) ttftMs = latencyMs;
    const actualSource: HybridCallTrace["actualSource"] =
      finalResp.inferenceSource === InferenceSource.ON_DEVICE ? "on_device" : "in_cloud";
    const outTokens = Math.max(4, Math.round(text.length / 4));

    return {
      text,
      trace: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString(),
        task: "Co-Director Chat (startChat)",
        requestedMode: params.mode,
        actualSource,
        ttftMs,
        latencyMs,
        tokensPerSec: Number(((outTokens / latencyMs) * 1000).toFixed(1)),
        estimatedTokens: Math.round((contextualPrompt.length + text.length) / 4),
        preview: text.slice(0, 110),
      },
    };
  }

  return executeHybridPrompt({
    taskName: "Co-Director Chat",
    prompt: contextualPrompt,
    mode: params.mode,
    rules,
    stream: true,
    onStreamChunk: params.onStreamChunk,
  });
}
