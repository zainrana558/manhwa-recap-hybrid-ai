# `#BuildHybridAI 2026` — Ready-to-Paste Devpost Submission Guide

Use the sections below directly when filling out the `#BuildHybridAI 2026` submission form.

---

## 1. Selected Platform
- **Web (Chrome): Gemini Nano 4 via Firebase AI Logic**

## 2. Public Code Repository & Live Hosted URL
- **GitHub Repo:** `https://github.com/zainrana558/manhwa-recap-hybrid-ai`
- **Live Hosted App (Firebase Hosting):** `https://manhwa-hybrid-ai-2026.web.app`
- **License:** Apache License 2.0 (`LICENSE` visible at repository root & GitHub About section) + CC-BY 4.0 attribution for *Pepper&Carrot* demo pages by David Revoy (`www.peppercarrot.com`)

## 3. Project Summary, Features & Value Proposition
**Manhwa Recap Hybrid AI Studio** is a Chrome web application built with **Google Antigravity** and **Firebase AI Logic (`firebase/ai`)** that converts vertical-scroll webcomics and manhwa chapters into **studio-quality video narration scripts** and **accessibility audio-descriptions for blind and low-vision comic readers**.

A single webcomic chapter contains 80–250+ panels filled with noisy OCR text and sound-effect clutter (`KRAAAK`, `FWOOOSH`). Sending hundreds of iterative panel cleanup and tone-rewriting requests to the cloud introduces network latency, recurring token costs, and privacy concerns for indie creators working with unpublished comic art.

Using **Firebase AI Logic's `InferenceMode.PREFER_ON_DEVICE`**, our studio routes high-frequency text tasks — **OCR Garble & SFX De-Noising**, **4-Tone Narration Rewriting** (*Cinematic*, *Dramatic Recap*, *Dry Humor*, *Accessibility Audio-Description*), and **Episode Arc Synthesis** — directly to **Chrome's built-in Gemini Nano 4 (`ON_DEVICE`)** at zero token cost and full local privacy. Whenever a user requests **Multimodal Panel Artwork Vision Analysis** (`inlineData` PNG) or opens the studio on hardware without Gemini Nano ready, Firebase AI Logic transparently routes/falls back to **Cloud Gemini (`gemini-2.5-flash`, `IN_CLOUD`)** while logging exact per-panel `result.response.inferenceSource` badges, latency (`ms`), and estimated cloud tokens saved.

## 4. How We Used Firebase AI Logic & Supported Firebase Products
- **Firebase AI Logic (`firebase/ai`):** Imported and executed at runtime in `src/lib/firebase/services.ts` and `src/lib/firebase/hybrid-engine.ts` via `getAI(app, { backend: new GoogleAIBackend() })` and `getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })`. Every generation inspects `result.response.inferenceSource` (`InferenceSource.ON_DEVICE` vs `InferenceSource.IN_CLOUD`).
- **Firebase App Check (`firebase/app-check`):** Enforces endpoint attestation via `initializeAppCheck` with `ReCaptchaEnterpriseProvider` plus `FIREBASE_APPCHECK_DEBUG_TOKEN` support for instant local testing.
- **Firebase Remote Config (`firebase/remote-config`):** Dynamically configures `default_inference_mode`, `cloud_fallback_model`, `max_words_per_panel`, `enable_sfx_stripper`, and `narration_system_prompt` at runtime.
- **Cloud Firestore (`firebase/firestore`):** Saves and reloads multi-panel recap projects, per-panel `inferenceSource` provenance, and hybrid telemetry metrics in `hybrid_recap_projects`.
- **Firebase Authentication (`firebase/auth`):** Provides instant Anonymous Sign-In and Google Sign-In (`signInWithPopup`) scoped to each creator's Firestore projects.

## 5. Existing App Disclosure (Mandatory Form Field)
- **What existed before the submission period:** An earlier local comic-to-video pipeline (`manhwa-recap-studio-v3`) existed for slicing local comic strips, running raw OCR, synthesizing TTS audio, and rendering FFmpeg Ken Burns MP4 videos. It contained **zero Firebase SDKs, zero Firebase AI Logic, and zero Chrome Gemini Nano on-device inference**.
- **Core value the existing app provides to the new project:** Provides the downstream comic panel review workbench and FFmpeg/TTS video assembly pipeline so hybrid-generated scripts can go all the way to rendered narrated video.
- **What was built during the `#BuildHybridAI 2026` submission period:**
  1. Built the complete **Firebase AI Logic hybrid inference engine** (`src/lib/firebase/hybrid-engine.ts`) supporting `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `PREFER_IN_CLOUD`, and `ONLY_IN_CLOUD` with Chrome Gemini Nano 4 readiness detection and live `InferenceSource` telemetry.
  2. Integrated **Firebase App Check**, **Firebase Remote Config**, **Firebase Authentication**, and **Cloud Firestore** (`src/lib/firebase/services.ts`, `src/lib/firebase/config.ts`).
  3. Built the interactive **Hybrid AI Studio** (`src/components/hybrid/hybrid-ai-studio.tsx`) with 4 narration/accessibility tones, multimodal cloud panel vision analysis, episode arc & YouTube hook synthesis, browser TTS preview, and runtime Firebase config modal.
  4. Integrated **on-device Gemini Nano 4 OCR polishing** into the pipeline's `PanelReview` component (`src/components/pipeline/panel-review.tsx`) and authored two 100% original Apache-2.0 SVG demo comics (`src/lib/demo-comics.ts`).

---

## 6. 3-Minute YouTube Demo Video Script (Under 3:00 Limit!)

- **0:00 – 0:25 | Hook & Problem:** Show a noisy webcomic strip full of broken vertical-slice OCR (`K-KRAAAK!! // TH-THE SEAL...`). Explain why creators & visually impaired comic fans need instant, private, zero-cost panel cleanup + rich visual narration.
- **0:25 – 0:55 | Firebase Stack & Chrome Gemini Nano 4 Status:** Open **Hybrid AI Studio** in Chrome. Highlight the green **Chrome Gemini Nano 4 Ready**, **App Check Active**, **Remote Config**, and **Firebase Auth** status pills at the top. Briefly show `src/lib/firebase/hybrid-engine.ts` calling `getGenerativeModel` with `InferenceMode.PREFER_ON_DEVICE`.
- **0:55 – 1:45 | Live On-Device Gemini Nano 4 Execution (`ON_DEVICE`):** Select *Iron Meridian — Ep. 1*, pick **Cinematic Narrator** (then toggle **Accessibility Audio-Desc**), and click **Batch Hybrid Run (All 4 Panels)**. Point out the emerald **`ON_DEVICE · Gemini Nano 4`** badges, sub-second local latency, and rising **Est. Cloud Tokens Saved** counter. Click **Listen** to preview the spoken narration.
- **1:45 – 2:20 | Seamless Cloud Gemini Multimodal Vision & Fallback (`IN_CLOUD`):** Click **Vision (Cloud)** on Panel 2 to rasterize the comic artwork and extract visual choreography via `gemini-2.5-flash` (`IN_CLOUD` badge), then click **Synthesize Episode Arc & YouTube Hook**. Show how switching mode or running without Nano seamlessly falls back via Firebase AI Logic.
- **2:20 – 2:50 | Firestore Sync + Pipeline Panel Review Integration:** Click **Save Project to Firestore**, reload/open the saved snapshot list, and briefly show the **Hybrid AI Polish OCR** button inside the full video pipeline's Panel Review step. End under `2:55`!
