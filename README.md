# Manhwa Recap Hybrid AI Studio

> **Live Demo:** https://manhwa-hybrid-ai-2026.web.app  
> **Built for `#BuildHybridAI 2026` — Web (Chrome) Track**  
> **On-Device Chrome Gemini Nano 4 + Cloud Gemini (`gemini-3.8-flash`) via Firebase AI Logic (`firebase/ai`), Firebase App Check, Remote Config, Cloud Firestore & Authentication**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase-AI%20Logic%20%28Hybrid%29-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/docs/ai-logic/hybrid-on-device-inference)
[![Chrome Gemini Nano](https://img.shields.io/badge/Chrome-Gemini%20Nano%204-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/ai/built-in)
[![Built with Antigravity](https://img.shields.io/badge/Built%20with-Google%20Antigravity-34A853)](https://idx.dev)

**Manhwa Recap Hybrid AI Studio** transforms vertical-scroll webcomics and manhwa chapters into **voice-ready video narration scripts** and **audio-described accessibility tracks for visually impaired readers** using a true **hybrid on-device + cloud AI architecture** powered by **Firebase AI Logic (`firebase/ai`)**.

---

## Why Hybrid AI Matters Here (Value Proposition)

A single webcomic or manhwa episode contains **80 to 250+ individual panels**, and full-arc recaps span **thousands of panels**.

- **Pure Cloud LLM pipelines** suffer from network round-trip latency on every panel edit, costly per-token bills across hundreds of OCR cleanup calls, and privacy concerns when independent creators upload unpublished comic manuscripts.
- **Pure On-Device models** excel at fast, private, zero-cost text transformation, but cannot always run heavy multimodal panel-art visual analysis or cross-episode synthesis when a user opens the app on an unsupported browser/GPU.

**Manhwa Recap Hybrid AI Studio solves both problems with Firebase AI Logic (`InferenceMode.PREFER_ON_DEVICE`):**
1. **Zero-Cost, Private, High-Frequency Tasks Run Locally on Chrome Gemini Nano 4 (`ON_DEVICE`):**
   - **OCR Garble & SFX De-Noising:** Strips vertical-slice OCR artifacts (`KRAAAK`, `FWOOOSH`, broken punctuation) across dozens of panels locally in milliseconds at `$0.00` token cost.
   - **Interactive Narration & Accessibility Rewriting:** Instant rewrites across 4 styles (*Cinematic Narrator*, *Dramatic Recap*, *Dry Humor*, and *Accessibility Audio-Description* for blind/low-vision comic fans) without unpublished creator manuscripts ever leaving the browser.
2. **Complex Multimodal & Cross-Arc Tasks Route Seamlessly to Cloud Gemini (`IN_CLOUD`):**
   - **Multimodal Panel Vision + OCR (`gemini-3.8-flash` + `Schema.object`):** Rasterizes comic pages (`InlineDataPart` PNG) to extract bubble dialogue, facial expressions, choreography, and lighting cues.
   - **Structured JSON AI Cinema Director & 16:9 Ken Burns Player:** Uses `Schema.object` / `Schema.enumString` to output deterministic camera moves (`ken-burns-zoom-in`, `pan-top-to-bottom`, `dramatic-shake`, `slow-pull-back`), emotion tags, BGM mood, and voice pace — playable immediately in-browser with WebAudio synth BGM and synchronized TTS!
   - **Token-by-Token Streaming, Head-to-Head Benchmark Arena & Multi-Turn Co-Director (`model.startChat`):** Measures live TTFT (`ms`), total latency, and throughput (`tok/s`) across `ONLY_ON_DEVICE` vs `ONLY_IN_CLOUD` in 6 languages (`English`, `Spanish`, `Japanese`, `Korean`, `French`, `Urdu`).
   - **Automatic Cloud Fallback:** If a viewer opens the studio on a device without Gemini Nano hardware support (or while Nano is still downloading), Firebase AI Logic transparently falls back to Cloud Gemini with zero broken UX — while recording exact `InferenceSource` (`on_device` vs `in_cloud`) latency and token-savings telemetry per call.

---

## Architecture & Firebase Stack

```mermaid
flowchart LR
    subgraph Browser["Chrome Web App (Next.js 16 + React 19)"]
        UI["Hybrid AI Studio UI\n& Panel Review Workbench"]
        SDK["Firebase AI Logic SDK\n(firebase/ai · getGenerativeModel)"]
        Nano["Chrome Built-in AI\nGemini Nano 4 (ON_DEVICE)"]
    end

    subgraph Firebase["Google Firebase Platform"]
        AppCheck["Firebase App Check\n(reCAPTCHA Enterprise + Debug Token)"]
        RC["Firebase Remote Config\n(Dynamic Mode, Model & Prompt Flags)"]
        Auth["Firebase Authentication\n(Anonymous + Google Sign-In)"]
        DB["Cloud Firestore\n(hybrid_recap_projects Sync)"]
        CloudAI["Google AI Backend\nCloud Gemini 2.5 Flash (IN_CLOUD)"]
    end

    subgraph Media["Local Media Render Engine"]
        TTS["TTS Synthesis + FFmpeg\nKen Burns 1080p60 MP4"]
    end

    UI --> Auth
    UI --> RC
    UI --> SDK
    AppCheck -. "Attests Runtime Calls" .-> SDK
    SDK -- "PREFER_ON_DEVICE\n(OCR Cleanup, Panel Rewrite,\nArc Summary)" --> Nano
    SDK -- "Automatic Cloud Fallback &\nMultimodal Panel Vision" --> CloudAI
    UI <--> DB
    UI --> TTS
```

### Runtime Firebase Products Used (Imported & Executed in Code)

| Firebase Product | Source File | How It Is Used at Runtime |
| :--- | :--- | :--- |
| **Firebase AI Logic (`firebase/ai`)** | [`src/lib/firebase/services.ts`](./src/lib/firebase/services.ts), [`src/lib/firebase/hybrid-engine.ts`](./src/lib/firebase/hybrid-engine.ts) | Initializes `getAI(app, { backend: new GoogleAIBackend() })` and calls `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, onDeviceParams, inCloudParams })`. Reads `result.response.inferenceSource` (`InferenceSource.ON_DEVICE` vs `InferenceSource.IN_CLOUD`) on every generation. |
| **Firebase App Check (`firebase/app-check`)** | [`src/lib/firebase/services.ts`](./src/lib/firebase/services.ts) | Protects Firebase AI Logic endpoints via `initializeAppCheck` with `ReCaptchaEnterpriseProvider` in production and `self.FIREBASE_APPCHECK_DEBUG_TOKEN` support for local judge testing. |
| **Firebase Remote Config (`firebase/remote-config`)** | [`src/lib/firebase/services.ts`](./src/lib/firebase/services.ts) | Dynamically controls `default_inference_mode` (`prefer_on_device` / `only_on_device` / `prefer_in_cloud` / `only_in_cloud`), `cloud_fallback_model`, `max_words_per_panel`, `enable_sfx_stripper`, and `narration_system_prompt` via `fetchAndActivate`. |
| **Cloud Firestore (`firebase/firestore`)** | [`src/lib/firebase/services.ts`](./src/lib/firebase/services.ts) | Persists and reloads user recap scripts, panel-level `inferenceSource` badges, and hybrid telemetry snapshots in the `hybrid_recap_projects` collection (`setDoc`, `getDocs`, `query`). |
| **Firebase Authentication (`firebase/auth`)** | [`src/lib/firebase/services.ts`](./src/lib/firebase/services.ts) | Supports zero-friction `signInAnonymously` for instant judge testing and `signInWithPopup(auth, new GoogleAuthProvider())` for persistent cross-device workspaces. |

---

## Pre-Existing Application Disclosure (`#BuildHybridAI 2026` Rule 6)

In accordance with the **Existing Apps** requirements of `#BuildHybridAI 2026`, here is the transparent breakdown of the pre-existing foundation versus what was newly architected and built during the hackathon submission period:

### Pre-Existing Foundation (`manhwa-recap-studio-v3`)
- **Core Value Provided to This Project:** Provided the local Node/Python comic-to-video backend pipeline (vertical comic strip smart slicing, PaddleOCR raw text extraction, Edge/Kokoro TTS voice synthesis, and FFmpeg 1080p60 Ken Burns video rendering) plus the base editorial dark-mode shell. Prior to this hackathon, all script cleaning and narration ran strictly on server-side/local Python heuristics or cloud-only API calls with zero Firebase integration and zero on-device browser AI.

### Built New During the `#BuildHybridAI 2026` Submission Period
1. **End-to-End Firebase AI Logic Hybrid Engine ([`src/lib/firebase/hybrid-engine.ts`](./src/lib/firebase/hybrid-engine.ts)):**
   - Implemented `executeHybridPrompt()` using `firebase/ai` (`getAI`, `GoogleAIBackend`, `getGenerativeModel`, `InferenceMode.PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `PREFER_IN_CLOUD`, `ONLY_IN_CLOUD`).
   - Built Chrome Gemini Nano 4 hardware/model availability probing (`detectChromeNanoStatus()`).
   - Built four hybrid AI workflows: **Batch/Per-Panel OCR Garble Cleaner**, **4-Tone Narration & Accessibility Audio-Description Rewriter**, **Multimodal Cloud Gemini Vision Panel Analyzer** (`inlineData` PNG rasterization), and **Episode Arc & YouTube Hook Synthesizer**.
   - Added real-time per-request `InferenceSource` (`ON_DEVICE` vs `IN_CLOUD`) latency tracking and cloud-token savings telemetry.
2. **Full Firebase Platform Integration ([`src/lib/firebase/config.ts`](./src/lib/firebase/config.ts), [`src/lib/firebase/services.ts`](./src/lib/firebase/services.ts)):**
   - Integrated **Firebase App Check** (reCAPTCHA Enterprise + debug token workflow for judges), **Firebase Remote Config** (live hybrid routing flags), **Firebase Authentication** (Anonymous + Google Sign-In), and **Cloud Firestore** (`hybrid_recap_projects` persistence).
   - Added an in-browser **Firebase Runtime Config Modal** so judges can paste their own Firebase project config or test immediately without rebuilding.
3. **Interactive Hybrid AI Studio & Pipeline Integration ([`src/components/hybrid/hybrid-ai-studio.tsx`](./src/components/hybrid/hybrid-ai-studio.tsx), [`src/components/pipeline/panel-review.tsx`](./src/components/pipeline/panel-review.tsx)):**
   - Built the dedicated **Hybrid AI Studio** view featuring live `ON_DEVICE` vs `IN_CLOUD` execution badges, telemetry counters, Remote Config inspector, Firestore cloud sync, and **TTS / Web Speech Preview**.
   - Integrated **"Hybrid AI Polish OCR (Gemini Nano 4)"** directly into the existing **Pipeline Panel Review** stage so real uploaded comic chapters can clean all panel OCR text on-device before video rendering.
4. **100% Original Open-Source Demo Comic Strips ([`src/lib/demo-comics.ts`](./src/lib/demo-comics.ts)):**
   - Created two original Apache-2.0 vector webcomic episodes (*Iron Meridian — Ep. 1* and *Glass Harbor 2099 — Ep. 4*) with intentional noisy OCR & SFX artifacts so judges can test every hybrid AI feature in 1 click with zero external downloads or copyright issues.

---

## Quick Start for Judges & Developers

### 1. Enable Chrome Built-in Gemini Nano 4 (Recommended for On-Device Execution)
Open **Google Chrome (v138+ Desktop)** and configure:
1. `chrome://flags/#optimization-guide-on-device-model` → Set to **Enabled BypassPerfRequirement**
2. `chrome://flags/#prompt-api-for-gemini-nano` → Set to **Enabled** (and `#prompt-api-for-gemini-nano-multimodal-input` if available)
3. Relaunch Chrome and check `chrome://components` → **Optimization Guide On Device Model** → click **Check for update** if version shows `0.0.0.0`.
*(Note: Even if Gemini Nano is unavailable on your machine, `InferenceMode.PREFER_ON_DEVICE` automatically falls back to Cloud Gemini via Firebase AI Logic!)*

### 2. Configure a Firebase Project
1. In the [Firebase Console](https://console.firebase.google.com/), create or select a project.
2. Open **AI Logic** in the left sidebar and enable the **Gemini Developer API (GoogleAIBackend)**.
3. Enable **App Check** (register reCAPTCHA Enterprise, or use the automatic local debug token printed in the browser DevTools console when `NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG=true` and register that debug token under **App Check → Apps → Manage debug tokens**).
4. *(Optional)* Enable **Authentication** (Anonymous + Google), **Cloud Firestore** (test or authenticated rules for `hybrid_recap_projects`), and **Remote Config**.

### 3. Install & Run Locally
```bash
git clone https://github.com/zainrana558/manhwa-recap-hybrid-ai.git
cd manhwa-recap-hybrid-ai

# Copy environment template and fill in your NEXT_PUBLIC_FIREBASE_* values
# (Or leave blank and paste your Firebase config right inside the web UI's "Firebase Config" modal!)
cp .env.example .env.local

# Install dependencies (Bun or npm)
bun install   # or: npm install

# Start the web studio on http://localhost:3000
bun run dev   # or: npm run dev
```

Open **`http://localhost:3000`** in Chrome and click **Hybrid AI** in the top navigation bar (or click **Launch Hybrid AI Studio** on the home screen):
1. Click **Batch Hybrid Run (All 4 Panels)** to watch Chrome Gemini Nano 4 clean noisy OCR and write studio narration locally (`ON_DEVICE`), or switch the mode selector to `PREFER_IN_CLOUD` / `ONLY_IN_CLOUD` to compare cloud latency side-by-side.
2. Click **Vision (Cloud)** on any comic panel to rasterize the SVG artwork and run multimodal visual composition analysis on Cloud Gemini (`IN_CLOUD`).
3. Click **Synthesize Episode Arc & YouTube Hook** to generate a title, 3-act recap summary, and cliffhanger outro.
4. Click **Save Project to Firestore** to persist your script and hybrid telemetry snapshot.

---

## License & Attribution

Licensed under the **Apache License, Version 2.0** — see [`LICENSE`](./LICENSE) for full details.
- **Bundled Full-Color Demo Webcomics (`public/demo-webtoons/`):** *Pepper&Carrot* Episodes 1 & 3 by **David Revoy** ([www.peppercarrot.com](https://www.peppercarrot.com)), licensed under **Creative Commons Attribution 4.0 International (CC-BY 4.0)**.
- **Original Procedural SVG Demo Strips (`src/lib/demo-comics.ts`):** *Iron Meridian*, *Glass Harbor 2099*, and *Aether Blade Academy* are 100% original procedural SVG artworks released under Apache-2.0.
