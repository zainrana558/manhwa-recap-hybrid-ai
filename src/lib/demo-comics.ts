export interface DemoPanelItem {
  id: string;
  title: string;
  visualCue: string;
  rawOcr: string;
  cleanedOcr: string;
  recapLine: string;
  visionNote?: string;
  holdSeconds: number;
  imageUrl: string;
  lastSource?: "on_device" | "in_cloud" | "chrome_nano_direct";
  lastLatencyMs?: number;
}

export interface DemoComicStrip {
  id: string;
  title: string;
  subtitle: string;
  licenseNote: string;
  panels: DemoPanelItem[];
}

function makePanelSvgDataUrl(opts: {
  panelNum: number;
  bgA: string;
  bgB: string;
  accent: string;
  caption: string;
  bubble: string;
  sfx?: string;
}): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${opts.bgA}"/>
      <stop offset="100%" stop-color="${opts.bgB}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="48%">
      <stop offset="0%" stop-color="${opts.accent}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="${opts.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="800" fill="url(#bg)"/>
  <circle cx="300" cy="340" r="260" fill="url(#glow)"/>
  <g stroke="${opts.accent}" stroke-opacity="0.22" stroke-width="1.5">
    <line x1="0" y1="120" x2="600" y2="260"/>
    <line x1="0" y1="640" x2="600" y2="510"/>
    <line x1="90" y1="0" x2="210" y2="800"/>
    <line x1="510" y1="0" x2="390" y2="800"/>
  </g>
  <polygon points="300,190 410,360 300,530 190,360" fill="none" stroke="${opts.accent}" stroke-width="3.5" opacity="0.85"/>
  <polygon points="300,235 372,360 300,485 228,360" fill="${opts.accent}" fill-opacity="0.16" stroke="#FFF8F5" stroke-width="1.5"/>
  <rect x="24" y="24" width="136" height="34" rx="17" fill="#0D060B" fill-opacity="0.82" stroke="${opts.accent}" stroke-width="1.2"/>
  <text x="92" y="46" text-anchor="middle" fill="#F5D27A" font-family="monospace" font-size="13" font-weight="bold">PANEL 0${opts.panelNum}</text>
  ${
    opts.sfx
      ? `<text x="455" y="165" text-anchor="middle" fill="${opts.accent}" font-family="Impact, sans-serif" font-size="34" transform="rotate(-11 455 165)" opacity="0.92">${opts.sfx}</text>`
      : ""
  }
  <rect x="44" y="560" width="512" height="145" rx="22" fill="#FFFDF9" stroke="#160810" stroke-width="4"/>
  <text x="300" y="618" text-anchor="middle" fill="#160810" font-family="sans-serif" font-size="19" font-weight="700">${opts.bubble.slice(0, 42)}</text>
  <text x="300" y="650" text-anchor="middle" fill="#3B1526" font-family="sans-serif" font-size="16" font-weight="600">${opts.bubble.slice(42, 88)}</text>
  <text x="300" y="762" text-anchor="middle" fill="#F5D27A" font-family="serif" font-size="15" opacity="0.85">${opts.caption}</text>
</svg>`;
  if (typeof window !== "undefined" && typeof window.btoa === "function") {
    return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEMO_COMIC_STRIPS: DemoComicStrip[] = [
  {
    id: "iron-meridian-ch1",
    title: "Iron Meridian — Ch. 1: The Fractured Core",
    subtitle: "Original Studio Demo Strip · 5 Panels (Noisy OCR + SFX)",
    licenseNote: "100% Original Apache-2.0 Demo Asset created for #BuildHybridAI 2026",
    panels: [
      {
        id: "im-p1",
        title: "Subterranean Forge Awakening",
        visualCue: "Kael kneels beside a cracked obsidian reactor pulsing crimson light.",
        rawOcr: "KRAAAK-THOOM!! TH3 MER1DIAN C0RE IS FR4CTURING... IF IT RUPTUR3S NOW, TH3 ENTIRE LOWER WARD BURN5!! [scan-watermark.org]",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.6,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 1,
          bgA: "#1A0711",
          bgB: "#090408",
          accent: "#E11D48",
          sfx: "KRAAK-THOOM!!",
          bubble: "THE MERIDIAN CORE IS FRACTURING... IF IT RUPTURES NOW, THE LOWER WARD BURNS!",
          caption: "Iron Meridian · Original Demo Panel 1",
        }),
      },
      {
        id: "im-p2",
        title: "Master Veyra's Warning",
        visualCue: "An elder engineer shouts across the catwalk as golden sparks rain down.",
        rawOcr: "BZZZT!! D0N'T TOUCH TH3 CONDUIT, KAEL!! N0 MORTAL NERVOUS SYST3M HAS SURV1VED DIRECT RES0NANCE!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.4,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 2,
          bgA: "#240B17",
          bgB: "#0E060C",
          accent: "#F5D27A",
          sfx: "BZZZT!!",
          bubble: "DON'T TOUCH THE CONDUIT, KAEL! NO MORTAL NERVOUS SYSTEM HAS SURVIVED IT!",
          caption: "Iron Meridian · Original Demo Panel 2",
        }),
      },
      {
        id: "im-p3",
        title: "Silent Resolve",
        visualCue: "Extreme close-up on Kael's scarred hand gripping the glowing silver relay.",
        rawOcr: "WHOOOOSH!! SHING!! ... [SFX ONLY]",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 2.4,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 3,
          bgA: "#120818",
          bgB: "#2A0A16",
          accent: "#FB7185",
          sfx: "WHOOOSH!!",
          bubble: "[Silent Action Beat — Kael locks his grip onto the relay]",
          caption: "Iron Meridian · Original Demo Panel 3",
        }),
      },
      {
        id: "im-p4",
        title: "Synchronization Surge",
        visualCue: "Blue-gold geometric rings expand around Kael as the reactor stabilizes.",
        rawOcr: "SYNC R4TE: 99.4%...!! WAIT—THE C0RE ISN'T REJECT1NG HIM... IT'S REWRITING HIS PULSE!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.8,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 4,
          bgA: "#0B1324",
          bgB: "#1E0916",
          accent: "#38BDF8",
          sfx: "HUMMMMM!",
          bubble: "SYNC RATE 99.4%! THE CORE ISN'T REJECTING HIM — IT'S REWRITING HIS PULSE!",
          caption: "Iron Meridian · Original Demo Panel 4",
        }),
      },
      {
        id: "im-p5",
        title: "The Spire Watches",
        visualCue: "High above the city, a shadowed council monitor flashes red alert.",
        rawOcr: "BEEP-BEEP!! AN UNREGISTERED RES0NATOR JUST WOKE UP IN SECT0R NINE. DISPATCH TH3 HOUNDS.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.5,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 5,
          bgA: "#19060E",
          bgB: "#070306",
          accent: "#F43F5E",
          sfx: "ALERT!!",
          bubble: "AN UNREGISTERED RESONATOR WOKE UP IN SECTOR NINE. DISPATCH THE HOUNDS.",
          caption: "Iron Meridian · Original Demo Panel 5",
        }),
      },
    ],
  },
  {
    id: "glass-harbor-ep4",
    title: "Glass Harbor 2099 — Ep. 4: Ghost Signal",
    subtitle: "Original Cyberpunk Mystery Strip · 4 Panels",
    licenseNote: "100% Original Apache-2.0 Demo Asset created for #BuildHybridAI 2026",
    panels: [
      {
        id: "gh-p1",
        title: "Rain Over Pier 14",
        visualCue: "Detective Sora stands under neon rain holding a holographic tape.",
        rawOcr: "SPLASH... KRRK!! TH1S VOICEPRINT WAS RECORD3D TEN MINUTES AGO... FROM A SHIP THAT SANK IN 2084.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.5,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 1,
          bgA: "#091521",
          bgB: "#170816",
          accent: "#2DD4BF",
          sfx: "KRRK!!",
          bubble: "THIS VOICEPRINT WAS RECORDED TEN MINUTES AGO... FROM A SHIP THAT SANK IN 2084.",
          caption: "Glass Harbor 2099 · Original Demo Panel 1",
        }),
      },
      {
        id: "gh-p2",
        title: "Encrypted Coordinates",
        visualCue: "Green sonar glyphs project across Sora's visor.",
        rawOcr: "PING!! LAT 35.61 // DEPTH 400M. SOME0NE IS BROADCASTING AN SOS USING MY OWN BADGE KEY.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.2,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 2,
          bgA: "#0B1B1A",
          bgB: "#140814",
          accent: "#F5D27A",
          sfx: "PING!!",
          bubble: "DEPTH 400M. SOMEONE IS BROADCASTING AN SOS USING MY OWN BADGE KEY.",
          caption: "Glass Harbor 2099 · Original Demo Panel 2",
        }),
      },
      {
        id: "gh-p3",
        title: "Submersible Descent",
        visualCue: "A sleek crimson mini-sub dives past bioluminescent cables.",
        rawOcr: "WHOOOOM!! HULL PRESSURE RIS1NG... HOLD TOGETHER JUST A LITTLE LONGER...",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.0,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 3,
          bgA: "#070E1F",
          bgB: "#240814",
          accent: "#E11D48",
          sfx: "WHOOOM!!",
          bubble: "HULL PRESSURE RISING... HOLD TOGETHER JUST A LITTLE LONGER...",
          caption: "Glass Harbor 2099 · Original Demo Panel 3",
        }),
      },
      {
        id: "gh-p4",
        title: "Lights Below the Trench",
        visualCue: "Every porthole of the sunken freighter suddenly blazes golden-white.",
        rawOcr: "FLASH!! WELCOME ABOARD, INSPECT0R SORA. WE'VE BEEN WAITING FIFTEEN YEARS.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.8,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 4,
          bgA: "#1F1208",
          bgB: "#120610",
          accent: "#FBBF24",
          sfx: "FLASH!!",
          bubble: "WELCOME ABOARD, INSPECTOR SORA. WE'VE BEEN WAITING FIFTEEN YEARS.",
          caption: "Glass Harbor 2099 · Original Demo Panel 4",
        }),
      },
    ],
  },
];

/**
 * Converts an SVG data URL (or arbitrary image URL) into a PNG base64 data URL
 * on an offscreen canvas so Cloud Gemini multimodal `inlineData` accepts it cleanly.
 */
export async function rasterizeToPngDataUrl(imageUrl: string): Promise<string> {
  if (imageUrl.startsWith("data:image/png;base64,") || imageUrl.startsWith("data:image/jpeg;base64,") || imageUrl.startsWith("data:image/webp;base64,")) {
    return imageUrl;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 600;
      canvas.height = img.naturalHeight || 800;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D context unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Failed to rasterize panel image"));
    img.src = imageUrl;
  });
}
