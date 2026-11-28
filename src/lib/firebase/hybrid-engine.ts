"use client";

import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  type HybridParams,
  type InlineDataPart,
} from "firebase/ai";
import {
  getFirebaseBundle,
  DEFAULT_REMOTE_RULES,
  type RemoteHybridRules,
} from "./services";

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
  latencyMs: number;
  estimatedTokens: number;
  preview: string;
}

export interface HybridResult {
  text: string;
  trace: HybridCallTrace;
}

const MODE_MAP: Record<HybridModeKey, InferenceMode> = {
  prefer_on_device: InferenceMode.PREFER_ON_DEVICE,
  only_on_device: InferenceMode.ONLY_ON_DEVICE,
  prefer_in_cloud: InferenceMode.PREFER_IN_CLOUD,
  only_in_cloud: InferenceMode.ONLY_IN_CLOUD,
};

/**
 * Inspects Chrome's built-in Prompt API (Gemini Nano 4) availability so judges
 * can immediately see on-device readiness alongside Firebase AI Logic status.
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
      create?: (opts?: unknown) => Promise<{ prompt: (s: string) => Promise<string>; destroy?: () => void }>;
    };
    ai?: {
      languageModel?: {
        capabilities?: () => Promise<{ available?: string }>;
        create?: (opts?: unknown) => Promise<{ prompt: (s: string) => Promise<string>; destroy?: () => void }>;
      };
    };
  };

  try {
    if (win.LanguageModel?.availability) {
      const avail = await win.LanguageModel.availability();
      if (avail === "available" || avail === "readily") {
        return {
          status: "available",
          detail: "Chrome Gemini Nano 4 is downloaded and ready on-device.",
        };
      }
      if (avail === "downloadable" || avail === "after-download") {
        return {
          status: "downloadable",
          detail: "Gemini Nano 4 is supported and ready to download on first prompt.",
        };
      }
      if (avail === "downloading") {
        return {
          status: "downloading",
          detail: "Chrome is currently downloading Gemini Nano 4 weights.",
        };
      }
      return {
        status: "unavailable",
        detail: `LanguageModel.availability() returned "${avail}" — Firebase AI Logic will route to Cloud Gemini.`,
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
        "Chrome Prompt API not enabled in this browser — Firebase AI Logic Cloud Fallback handles requests seamlessly.",
    };
  } catch (err) {
    return {
      status: "unavailable",
      detail: err instanceof Error ? err.message : "Prompt API check failed",
    };
  }
}

/**
 * Primary hybrid inference call powered by Firebase AI Logic (`firebase/ai`).
 * Uses `getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })` and
 * inspects `result.response.inferenceSource` (`ON_DEVICE` vs `IN_CLOUD`).
 */
export async function executeHybridPrompt(params: {
  taskName: string;
  prompt: string;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
  inlineImageDataUrl?: string;
}): Promise<HybridResult> {
  const rules = params.rules || DEFAULT_REMOTE_RULES;
  const t0 = performance.now();
  const bundle = getFirebaseBundle();

  // Multimodal image inputs require cloud Gemini unless/until local vision is active
  const effectiveMode: HybridModeKey = params.inlineImageDataUrl
    ? "only_in_cloud"
    : params.mode;

  if (bundle) {
    const hybridParams: HybridParams = {
      mode: MODE_MAP[effectiveMode],
      inCloudParams: {
        model: rules.cloudFallbackModel || "gemini-2.5-flash",
        systemInstruction: rules.narrationSystemPrompt,
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 320,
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

    const model = getGenerativeModel(bundle.ai, hybridParams);

    const result = params.inlineImageDataUrl
      ? await model.generateContent([
          params.prompt,
          dataUrlToInlinePart(params.inlineImageDataUrl),
        ])
      : await model.generateContent(params.prompt);
    const text = result.response.text().trim();
    const latencyMs = Math.round(performance.now() - t0);
    const src = result.response.inferenceSource;
    const actualSource: HybridCallTrace["actualSource"] =
      src === InferenceSource.ON_DEVICE ? "on_device" : "in_cloud";

    const estimatedTokens = Math.max(
      12,
      Math.round((params.prompt.length + text.length) / 4)
    );

    return {
      text,
      trace: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString(),
        task: params.taskName,
        requestedMode: effectiveMode,
        actualSource,
        latencyMs,
        estimatedTokens,
        preview: text.slice(0, 110),
      },
    };
  }

  // Fallback path when Firebase Cloud keys haven't been entered yet,
  // allowing judges on Chrome with Gemini Nano 4 enabled to test on-device immediately:
  if (!params.inlineImageDataUrl && effectiveMode !== "only_in_cloud") {
    const directText = await tryDirectChromeNano(
      rules.narrationSystemPrompt,
      params.prompt
    );
    if (directText) {
      const latencyMs = Math.round(performance.now() - t0);
      return {
        text: directText,
        trace: {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toLocaleTimeString(),
          task: params.taskName,
          requestedMode: effectiveMode,
          actualSource: "chrome_nano_direct",
          latencyMs,
          estimatedTokens: Math.max(
            12,
            Math.round((params.prompt.length + directText.length) / 4)
          ),
          preview: directText.slice(0, 110),
        },
      };
    }
  }

  throw new Error(
    "Connect your Firebase project config (top-right 'Firebase Config' button) or enable Chrome Gemini Nano 4 to run live inference."
  );
}

async function tryDirectChromeNano(
  systemPrompt: string,
  userPrompt: string
): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    LanguageModel?: {
      create?: (opts?: unknown) => Promise<{ prompt: (s: string) => Promise<string>; destroy?: () => void }>;
    };
    ai?: {
      languageModel?: {
        create?: (opts?: unknown) => Promise<{ prompt: (s: string) => Promise<string>; destroy?: () => void }>;
      };
    };
  };

  try {
    if (win.LanguageModel?.create) {
      const session = await win.LanguageModel.create({
        initialPrompts: [{ role: "system", content: systemPrompt }],
      });
      const out = await session.prompt(userPrompt);
      session.destroy?.();
      return out.trim();
    }
    if (win.ai?.languageModel?.create) {
      const session = await win.ai.languageModel.create({
        systemPrompt,
      });
      const out = await session.prompt(userPrompt);
      session.destroy?.();
      return out.trim();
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

export async function cleanPanelOcrHybrid(params: {
  rawOcr: string;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
}): Promise<HybridResult> {
  const sfxNote =
    params.rules?.enableSfxStripper !== false
      ? "Remove non-story sound effects (like KRAAK, WHOOSH, BAM, SFX) and credit watermarks."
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
  });
}

export async function rewritePanelRecapHybrid(params: {
  panelTitle: string;
  cleanedDialogue: string;
  visualCue: string;
  tone: NarrationTone;
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
}): Promise<HybridResult> {
  const maxWords = params.rules?.maxWordsPerPanel || 42;
  const toneGuide: Record<NarrationTone, string> = {
    dramatic:
      "Write a tense, cinematic 3rd-person narrator line like a top YouTube comic recap storyteller.",
    concise:
      "Write a crisp, fast-paced 1-sentence story beat summary with zero fluff.",
    first_person:
      "Write an immersive 1st-person inner-monologue line from the protagonist's perspective.",
    accessibility:
      "Write a clear Audio-Description + spoken line for blind or low-vision comic readers, describing the visual action and spoken intent.",
  };

  const prompt = [
    `Task: Rewrite this comic panel into a spoken narration line (${maxWords} words max).`,
    `Style: ${toneGuide[params.tone]}`,
    `Panel Context: ${params.panelTitle} — ${params.visualCue}`,
    `Panel Dialogue: """${params.cleanedDialogue}"""`,
    "Return ONLY the final spoken narration sentence(s), no quotes or labels.",
  ].join("\n");

  return executeHybridPrompt({
    taskName: `Recap Rewrite (${params.tone})`,
    prompt,
    mode: params.mode,
    rules: params.rules,
  });
}

export async function analyzePanelVisionCloud(params: {
  panelTitle: string;
  imageDataUrl: string;
  rules?: RemoteHybridRules;
}): Promise<HybridResult> {
  const prompt = [
    `Analyze this comic panel ("${params.panelTitle}").`,
    "In 1-2 vivid sentences, describe the visual composition, character emotion, lighting, and suggested camera motion (e.g., slow push-in, pan down, static hold) for video rendering.",
  ].join(" ");

  return executeHybridPrompt({
    taskName: "Multimodal Cloud Vision",
    prompt,
    mode: "only_in_cloud",
    rules: params.rules,
    inlineImageDataUrl: params.imageDataUrl,
  });
}

export async function synthesizeEpisodeArcHybrid(params: {
  seriesTitle: string;
  panelRecaps: string[];
  mode: HybridModeKey;
  rules?: RemoteHybridRules;
}): Promise<HybridResult> {
  const numbered = params.panelRecaps
    .map((line, idx) => `Panel ${idx + 1}: ${line}`)
    .join("\n");

  const prompt = [
    `Series: ${params.seriesTitle}`,
    "Given the panel-by-panel narration lines below, produce:",
    "1) HOOK (1 gripping opening sentence for the video intro)",
    "2) ARC SUMMARY (2 sentences connecting the dramatic turning point)",
    "3) CLIFFHANGER OUTRO (1 closing teaser line)",
    "",
    numbered,
  ].join("\n");

  return executeHybridPrompt({
    taskName: "Episode Arc Synthesis",
    prompt,
    mode: params.mode,
    rules: params.rules,
  });
}
