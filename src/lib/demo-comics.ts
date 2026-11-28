export interface PanelDirectorPlan {
  cameraMove:
    | "ken-burns-zoom-in"
    | "pan-top-to-bottom"
    | "dramatic-shake"
    | "slow-pull-back"
    | "static-focus";
  emotionTag: "tension" | "shock" | "triumph" | "mystery" | "sorrow" | "calm";
  bgmMood: "orchestral-pulse" | "cyber-synth" | "dark-ambient" | "heroic-strings";
  voicePace: number;
  sfxCue: string;
}

export interface DemoPanelItem {
  id: string;
  title: string;
  visualCue: string;
  rawOcr: string;
  cleanedOcr: string;
  recapLine: string;
  visionNote?: string;
  directorPlan?: PanelDirectorPlan;
  holdSeconds: number;
  imageUrl: string;
  lastSource?: "on_device" | "in_cloud" | "chrome_nano_direct";
  lastLatencyMs?: number;
  lastTtftMs?: number;
  lastTokensPerSec?: number;
}

export interface DemoComicStrip {
  id: string;
  title: string;
  genre: string;
  subtitle: string;
  licenseNote: string;
  panels: DemoPanelItem[];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function makePanelSvgDataUrl(opts: {
  panelNum: number;
  bgA: string;
  bgB: string;
  accent: string;
  sceneType: "reactor" | "catwalk" | "hand" | "surge" | "council" | "rain" | "sonar" | "duel";
  caption: string;
  bubble: string;
  sfx?: string;
}): string {
  const b1 = escapeXml(opts.bubble.slice(0, 40));
  const b2 = escapeXml(opts.bubble.slice(40, 82));
  const cap = escapeXml(opts.caption);
  const sfxText = opts.sfx ? escapeXml(opts.sfx) : "";

  let motif = "";
  switch (opts.sceneType) {
    case "reactor":
      motif = `
        <circle cx="300" cy="330" r="150" fill="none" stroke="${opts.accent}" stroke-width="5" stroke-dasharray="18 8"/>
        <circle cx="300" cy="330" r="95" fill="${opts.accent}" fill-opacity="0.22" stroke="#FFF8F5" stroke-width="2.5"/>
        <path d="M240 480 L285 355 L325 360 L365 480 Z" fill="#090408" stroke="${opts.accent}" stroke-width="2"/>
        <circle cx="304" cy="328" r="24" fill="#090408" stroke="#FFF8F5" stroke-width="2"/>
        <path d="M300 180 L285 265 L318 280 L295 380" fill="none" stroke="#FFF0B8" stroke-width="3.5"/>
      `;
      break;
    case "catwalk":
      motif = `
        <line x1="40" y1="250" x2="560" y2="330" stroke="#F5D27A" stroke-width="6"/>
        <line x1="40" y1="285" x2="560" y2="365" stroke="${opts.accent}" stroke-width="2"/>
        <circle cx="220" cy="235" r="28" fill="#12060D" stroke="#F5D27A" stroke-width="2.5"/>
        <path d="M185 340 L205 265 L245 268 L265 345 Z" fill="#12060D" stroke="#F5D27A" stroke-width="2"/>
        <g stroke="#FFF0B8" stroke-width="2.5">
          <line x1="380" y1="180" x2="420" y2="240"/><line x1="440" y1="160" x2="465" y2="235"/><line x1="350" y1="220" x2="395" y2="290"/>
        </g>
      `;
      break;
    case "hand":
      motif = `
        <rect x="275" y="150" width="50" height="360" rx="18" fill="${opts.accent}" fill-opacity="0.28" stroke="#FFF8F5" stroke-width="3"/>
        <path d="M170 390 Q260 330 355 345 Q410 355 405 400 Q340 435 190 445 Z" fill="#160810" stroke="#F5D27A" stroke-width="3"/>
        <circle cx="300" cy="330" r="110" fill="none" stroke="#FFF0B8" stroke-width="1.8" stroke-dasharray="6 6"/>
      `;
      break;
    case "surge":
      motif = `
        <ellipse cx="300" cy="340" rx="220" ry="85" fill="none" stroke="${opts.accent}" stroke-width="4"/>
        <ellipse cx="300" cy="340" rx="165" ry="155" fill="none" stroke="#F5D27A" stroke-width="2.5" stroke-dasharray="12 6"/>
        <polygon points="300,205 338,325 300,455 262,325" fill="#FFF8F5" fill-opacity="0.9"/>
      `;
      break;
    case "council":
      motif = `
        <rect x="110" y="175" width="380" height="230" rx="14" fill="#0B0408" stroke="${opts.accent}" stroke-width="3.5"/>
        <line x1="145" y1="290" x2="235" y2="290" stroke="${opts.accent}" stroke-width="3"/>
        <polyline points="235,290 260,230 285,340 315,215 340,310 365,290 455,290" fill="none" stroke="#F43F5E" stroke-width="4"/>
        <circle cx="300" cy="465" r="36" fill="#080306" stroke="#F5D27A" stroke-width="2"/>
      `;
      break;
    case "rain":
      motif = `
        <g stroke="${opts.accent}" stroke-opacity="0.45" stroke-width="2">
          <line x1="110" y1="110" x2="80" y2="490"/><line x1="190" y1="90" x2="160" y2="510"/>
          <line x1="280" y1="100" x2="250" y2="500"/><line x1="390" y1="85" x2="360" y2="495"/>
          <line x1="485" y1="115" x2="455" y2="505"/>
        </g>
        <circle cx="300" cy="275" r="34" fill="#0A101D" stroke="#FFF8F5" stroke-width="2.5"/>
        <path d="M235 495 L265 315 L335 315 L365 495 Z" fill="#0A101D" stroke="${opts.accent}" stroke-width="2.5"/>
        <rect x="330" y="335" width="76" height="48" rx="6" fill="${opts.accent}" fill-opacity="0.3" stroke="#FFF8F5" stroke-width="2"/>
      `;
      break;
    case "sonar":
      motif = `
        <circle cx="300" cy="320" r="165" fill="none" stroke="${opts.accent}" stroke-width="2.5"/>
        <circle cx="300" cy="320" r="110" fill="none" stroke="${opts.accent}" stroke-width="2" stroke-dasharray="8 6"/>
        <circle cx="300" cy="320" r="52" fill="${opts.accent}" fill-opacity="0.22" stroke="#FFF8F5" stroke-width="2"/>
        <line x1="300" y1="320" x2="435" y2="225" stroke="#FFF0B8" stroke-width="3.5"/>
        <circle cx="388" cy="258" r="9" fill="#F43F5E"/>
      `;
      break;
    case "duel":
      motif = `
        <line x1="95" y1="455" x2="515" y2="195" stroke="#FFF8F5" stroke-width="6"/>
        <line x1="115" y1="205" x2="495" y2="450" stroke="${opts.accent}" stroke-width="5"/>
        <circle cx="302" cy="326" r="46" fill="#FFF0B8" fill-opacity="0.35" stroke="#FFF8F5" stroke-width="2.5"/>
      `;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${opts.bgA}"/>
      <stop offset="100%" stop-color="${opts.bgB}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="40%" r="50%">
      <stop offset="0%" stop-color="${opts.accent}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="${opts.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="800" fill="url(#bg)"/>
  <circle cx="300" cy="330" r="270" fill="url(#glow)"/>
  <g stroke="${opts.accent}" stroke-opacity="0.18" stroke-width="1.5">
    <line x1="0" y1="110" x2="600" y2="250"/>
    <line x1="0" y1="650" x2="600" y2="515"/>
    <line x1="85" y1="0" x2="205" y2="800"/>
    <line x1="515" y1="0" x2="395" y2="800"/>
  </g>
  ${motif}
  <rect x="24" y="24" width="144" height="34" rx="17" fill="#0D060B" fill-opacity="0.88" stroke="${opts.accent}" stroke-width="1.4"/>
  <text x="96" y="46" text-anchor="middle" fill="#F5D27A" font-family="monospace" font-size="13" font-weight="bold">PANEL 0${opts.panelNum}</text>
  ${
    sfxText
      ? `<text x="455" y="155" text-anchor="middle" fill="${opts.accent}" font-family="Impact, sans-serif" font-size="34" transform="rotate(-10 455 155)">${sfxText}</text>`
      : ""
  }
  <path d="M64 555 H536 A20 20 0 0 1 556 575 V685 A20 20 0 0 1 536 705 H64 A20 20 0 0 1 44 685 V575 A20 20 0 0 1 64 555 Z" fill="#FFFDF9" stroke="#160810" stroke-width="4"/>
  <polygon points="265,555 295,518 312,555" fill="#FFFDF9" stroke="#160810" stroke-width="3"/>
  <text x="300" y="616" text-anchor="middle" fill="#160810" font-family="sans-serif" font-size="18" font-weight="700">${b1}</text>
  <text x="300" y="648" text-anchor="middle" fill="#3B1526" font-family="sans-serif" font-size="16" font-weight="600">${b2}</text>
  <text x="300" y="764" text-anchor="middle" fill="#F5D27A" font-family="serif" font-size="14" opacity="0.88">${cap}</text>
</svg>`;
  if (typeof window !== "undefined" && typeof window.btoa === "function") {
    return `data:image/svg+xml;base64,${window.btoa(unescape(encodeURIComponent(svg)))}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEMO_COMIC_STRIPS: DemoComicStrip[] = [
  {
    id: "pepper-carrot-ep03",
    title: "Pepper&Carrot — Ep. 3: The Secret Ingredients (CC-BY 4.0)",
    genre: "Full-Color Fantasy Webcomic",
    subtitle: "Real Legal CC-BY 4.0 Webcomic by David Revoy (peppercarrot.com) · 4 Illustrated Pages",
    licenseNote: "Artwork by David Revoy (www.peppercarrot.com) — Licensed under CC-BY 4.0 (Free & Legal Open-Source Webcomic)",
    panels: [
      {
        id: "pc3-p1",
        title: "Market Day in Komona",
        visualCue: "Young witch Pepper and her orange cat Carrot hurry through a bustling sunlit fantasy market.",
        rawOcr: "CLINK-CLANK!! HURRY UP, CARR0T!! TH3 POT1ON CONTEST IS TOM0RROW AND WE ST1LL NEED TH3 RAREST INGREDIENTS IN KOMONA!! [raw-ocr]",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.6,
        imageUrl: "/demo-webtoons/ep03_p01.jpg",
      },
      {
        id: "pc3-p2",
        title: "The Last Star-Berry",
        visualCue: "Pepper spots a rival witch reaching for the exact rare glowing ingredients at the merchant stall.",
        rawOcr: "WHOOOOSH!! HEY!! I SAW TH0SE FIRST!! DON'T YOU DAR3 SNATCH MY STAR-BERR1ES, SAFFRON!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.5,
        imageUrl: "/demo-webtoons/ep03_p02.jpg",
      },
      {
        id: "pc3-p3",
        title: "Into the Haunted Forest",
        visualCue: "With empty coin pouches, Pepper and Carrot venture into misty blue woods searching for wild ingredients.",
        rawOcr: "CRACKLE... BZZZT!! N0 GOLD LEFT... SO WE'LL HARV3ST TH3 WILD THUNDER-CLOUD DEW OURSELVES!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.6,
        imageUrl: "/demo-webtoons/ep03_p03.jpg",
      },
      {
        id: "pc3-p4",
        title: "Midnight Cauldron Triumph",
        visualCue: "Back in her cottage, Pepper brews a dazzling golden-violet potion while Carrot watches wide-eyed.",
        rawOcr: "BUBBLE-P0P!! FZZZT!! IT WORKED!! ONE DROP OF THIS AND EVEN THE GRAND WITCHES WILL BE SPEECHL3SS!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.7,
        imageUrl: "/demo-webtoons/ep03_p04.jpg",
      },
    ],
  },
  {
    id: "pepper-carrot-ep01",
    title: "Pepper&Carrot — Ep. 1: The Potion of Flight (CC-BY 4.0)",
    genre: "Full-Color Comedy Webcomic",
    subtitle: "Real Legal CC-BY 4.0 Webcomic by David Revoy (peppercarrot.com) · 3 Illustrated Pages",
    licenseNote: "Artwork by David Revoy (www.peppercarrot.com) — Licensed under CC-BY 4.0 (Free & Legal Open-Source Webcomic)",
    panels: [
      {
        id: "pc1-p1",
        title: "The First Brew Attempt",
        visualCue: "Pepper carefully mixes a glowing potion in her rustic alchemy workshop as Carrot skeptically watches.",
        rawOcr: "GLUG-GLUG!! PFFFTT!! JUST A PINCH MORE FEATHER-DUST... THIS TIME THE P0TION OF FLIGHT WILL ACTUALLY WORK!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.5,
        imageUrl: "/demo-webtoons/ep01_p01.jpg",
      },
      {
        id: "pc1-p2",
        title: "Cat-Tested, Witch-Approved",
        visualCue: "Carrot reluctantly tastes a tiny spoonful of the glowing concoction while Pepper leans in eagerly.",
        rawOcr: "SLURP... ME0W?! WAIT A SEC0ND—ARE YOUR WHISKERS FLOATING, CARROT?!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.4,
        imageUrl: "/demo-webtoons/ep01_p02.jpg",
      },
      {
        id: "pc1-p3",
        title: "Unexpected Liftoff",
        visualCue: "A burst of magical smoke sends Carrot bouncing weightlessly toward the rafters as Pepper laughs.",
        rawOcr: "BOOOOM-POOF!! WHOA!! COME BACK DOWN HERE, CARR0T—WE HAVEN'T TESTED TH3 LANDING SPELL YET!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.6,
        imageUrl: "/demo-webtoons/ep01_p03.jpg",
      },
    ],
  },
  {
    id: "iron-meridian-ch1",
    title: "Iron Meridian — Ch. 1: The Fractured Core",
    genre: "Dark Fantasy Sci-Fi",
    subtitle: "Original Studio Demo Strip · 5 Panels (Noisy OCR + SFX)",
    licenseNote: "100% Original Apache-2.0 SVG Artwork created for #BuildHybridAI 2026",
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
          sceneType: "reactor",
          sfx: "KRAAK-THOOM!!",
          bubble: "THE MERIDIAN CORE IS FRACTURING... IF IT RUPTURES NOW, THE LOWER WARD BURNS!",
          caption: "Iron Meridian · Original Apache-2.0 Panel 1",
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
          sceneType: "catwalk",
          sfx: "BZZZT!!",
          bubble: "DON'T TOUCH THE CONDUIT, KAEL! NO MORTAL NERVOUS SYSTEM HAS SURVIVED IT!",
          caption: "Iron Meridian · Original Apache-2.0 Panel 2",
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
          sceneType: "hand",
          sfx: "WHOOOSH!!",
          bubble: "[Silent Action Beat — Kael locks his grip onto the relay]",
          caption: "Iron Meridian · Original Apache-2.0 Panel 3",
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
          sceneType: "surge",
          sfx: "HUMMMMM!",
          bubble: "SYNC RATE 99.4%! THE CORE ISN'T REJECTING HIM — IT'S REWRITING HIS PULSE!",
          caption: "Iron Meridian · Original Apache-2.0 Panel 4",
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
          sceneType: "council",
          sfx: "ALERT!!",
          bubble: "AN UNREGISTERED RESONATOR WOKE UP IN SECTOR NINE. DISPATCH THE HOUNDS.",
          caption: "Iron Meridian · Original Apache-2.0 Panel 5",
        }),
      },
    ],
  },
  {
    id: "glass-harbor-ep4",
    title: "Glass Harbor 2099 — Ep. 4: Ghost Signal",
    genre: "Cyberpunk Mystery",
    subtitle: "Original Cyberpunk Mystery Strip · 4 Panels",
    licenseNote: "100% Original Apache-2.0 SVG Artwork created for #BuildHybridAI 2026",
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
          sceneType: "rain",
          sfx: "KRRK!!",
          bubble: "THIS VOICEPRINT WAS RECORDED TEN MINUTES AGO... FROM A SHIP THAT SANK IN 2084.",
          caption: "Glass Harbor 2099 · Original Apache-2.0 Panel 1",
        }),
      },
      {
        id: "gh-p2",
        title: "Encrypted Coordinates",
        visualCue: "Green sonar glyphs project across Sora's visor.",
        rawOcr: "PING!! LAT 35.61 // DEPTH 400M. SOME0NE IS BROADCASTING AN SOS USING MY OWN BADGE KEY.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.4,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 2,
          bgA: "#071A1C",
          bgB: "#0D0818",
          accent: "#34D399",
          sceneType: "sonar",
          sfx: "PING!!",
          bubble: "LAT 35.61, DEPTH 400M. SOMEONE IS BROADCASTING AN SOS WITH MY OWN BADGE KEY.",
          caption: "Glass Harbor 2099 · Original Apache-2.0 Panel 2",
        }),
      },
      {
        id: "gh-p3",
        title: "Submersible Launch",
        visualCue: "A sleek black bathysphere drops into bioluminescent harbor water.",
        rawOcr: "VROOOOM-SPLSH!! HULL PRESSUR3 NOMINAL... DIVING PAST TH3 QUARANTINE NET NOW.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.1,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 3,
          bgA: "#081226",
          bgB: "#04070F",
          accent: "#60A5FA",
          sceneType: "surge",
          sfx: "DIVE!!",
          bubble: "HULL PRESSURE NOMINAL. DIVING PAST THE QUARANTINE NET NOW.",
          caption: "Glass Harbor 2099 · Original Apache-2.0 Panel 3",
        }),
      },
      {
        id: "gh-p4",
        title: "Lights Under the Abyss",
        visualCue: "Every porthole of the sunken flagship illuminates simultaneously on the ocean floor.",
        rawOcr: "TH-THUMP!! ALL DECK LIGHT5 ARE ONLINE... WELCOME ABOARD, INSPECT0R SORA.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.7,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 4,
          bgA: "#16091E",
          bgB: "#050B16",
          accent: "#C084FC",
          sceneType: "council",
          sfx: "THUMP!!",
          bubble: "ALL DECK LIGHTS ARE ONLINE... WELCOME ABOARD, INSPECTOR SORA.",
          caption: "Glass Harbor 2099 · Original Apache-2.0 Panel 4",
        }),
      },
    ],
  },
  {
    id: "aether-blade-ep7",
    title: "Aether Blade Academy — Ep. 7: Zero-Beat Draw",
    genre: "Action Swordsmanship",
    subtitle: "Original Arena Duel Strip · 4 Panels",
    licenseNote: "100% Original Apache-2.0 SVG Artwork created for #BuildHybridAI 2026",
    panels: [
      {
        id: "ab-p1",
        title: "Wooden Blade vs. Star-Steel",
        visualCue: "Ren steps onto the cracked marble ring holding a plain cedar practice sword.",
        rawOcr: "HAHAHA!! CLACK!! A WOOD3N SWORD AGAINST MY THIRD-TIER STAR-ST3EL?! YOU'RE MOCK1NG HOUSE VALEN!! [raw-ocr-v2]",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.5,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 1,
          bgA: "#1F0912",
          bgB: "#0B060D",
          accent: "#F5D27A",
          sceneType: "duel",
          sfx: "CLACK!!",
          bubble: "A WOODEN SWORD AGAINST MY STAR-STEEL?! YOU'RE MOCKING HOUSE VALEN!",
          caption: "Aether Blade Academy · Original Apache-2.0 Panel 1",
        }),
      },
      {
        id: "ab-p2",
        title: "Breath of Stillness",
        visualCue: "Falling cherry petals freeze mid-air as Ren lowers his stance.",
        rawOcr: "FWOOSH... SILENC3... ST3EL ONLY AMPLIFIES A HESITANT HEART. ONE BREATH IS EN0UGH.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.2,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 2,
          bgA: "#160714",
          bgB: "#09040B",
          accent: "#FB7185",
          sceneType: "hand",
          sfx: "SHHHH...",
          bubble: "STEEL ONLY AMPLIFIES A HESITANT HEART. ONE BREATH IS ENOUGH.",
          caption: "Aether Blade Academy · Original Apache-2.0 Panel 2",
        }),
      },
      {
        id: "ab-p3",
        title: "The Zero-Beat Flash",
        visualCue: "Twin arcs of gold and crimson cross the arena faster than eyesight.",
        rawOcr: "SHIIIING-KRAAK!! [SFX] WH-WHAT?! MY BLAD3 SHATTERED BEF0RE I EVEN COMPLETED MY SWING!!",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.6,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 3,
          bgA: "#280816",
          bgB: "#0C050A",
          accent: "#E11D48",
          sceneType: "duel",
          sfx: "SHIIING!!",
          bubble: "WHAT?! MY BLADE SHATTERED BEFORE I EVEN COMPLETED MY SWING!",
          caption: "Aether Blade Academy · Original Apache-2.0 Panel 3",
        }),
      },
      {
        id: "ab-p4",
        title: "Grandmaster's Verdict",
        visualCue: "From the upper balcony, the veiled Grandmaster rises from her throne.",
        rawOcr: "CLAP... CLAP...!! THAT FOOTW0RK... THE SEVENTH HORIZON STYLE WASN'T LOST TWENTY YEARS AGO AFTER ALL.",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.6,
        imageUrl: makePanelSvgDataUrl({
          panelNum: 4,
          bgA: "#1A0B1E",
          bgB: "#08040B",
          accent: "#F5D27A",
          sceneType: "surge",
          sfx: "MURMUR!!",
          bubble: "THE SEVENTH HORIZON STYLE WASN'T LOST TWENTY YEARS AGO AFTER ALL.",
          caption: "Aether Blade Academy · Original Apache-2.0 Panel 4",
        }),
      },
    ],
  },
];

/**
 * Converts any panel image URL (including SVG data URLs) into a rasterized PNG
 * data URL so Cloud Gemini multimodal vision (`inlineData`) can inspect it.
 */
export async function rasterizeToPngDataUrl(imageUrl: string): Promise<string> {
  if (imageUrl.startsWith("data:image/png;base64,") || imageUrl.startsWith("data:image/jpeg;base64,")) {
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
        reject(new Error("Canvas 2D unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Failed to load panel image for rasterization"));
    img.src = imageUrl;
  });
}

/**
 * Browser-local Smart Vertical Webtoon Slicer:
 * Automatically detects tall vertical webtoon strips (`height > width * 1.9`)
 * and slices them along low-variance horizontal gutters right inside HTML5 Canvas
 * with 100% client-side privacy.
 */
export async function sliceUploadedComicFile(file: File, baseIndex: number): Promise<DemoPanelItem[]> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Image decode failed"));
    el.src = dataUrl;
  });

  const baseName = file.name.replace(/\.[^.]+$/, "");

  // Normal single panel aspect ratio -> keep as 1 panel
  if (img.naturalHeight <= img.naturalWidth * 1.95) {
    return [
      {
        id: `upload-${Date.now()}-${baseIndex}`,
        title: `${baseName}`,
        visualCue: "Uploaded comic panel (use Cloud Vision to auto-extract scene & OCR).",
        rawOcr: "CLICK 'VISION + OCR' OR TYPE PANEL DIALOGUE HERE...",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.3,
        imageUrl: dataUrl,
      },
    ];
  }

  // Tall vertical webtoon strip -> auto-slice into ~4:5 / 3:4 segments along clean gutters!
  const targetSliceH = Math.round(img.naturalWidth * 1.28);
  const fullCanvas = document.createElement("canvas");
  fullCanvas.width = img.naturalWidth;
  fullCanvas.height = img.naturalHeight;
  const fullCtx = fullCanvas.getContext("2d");
  if (!fullCtx) {
    return [
      {
        id: `upload-${Date.now()}-${baseIndex}`,
        title: baseName,
        visualCue: "Uploaded strip.",
        rawOcr: "",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.3,
        imageUrl: dataUrl,
      },
    ];
  }
  fullCtx.drawImage(img, 0, 0);

  const slices: DemoPanelItem[] = [];
  let y = 0;
  let part = 1;
  while (y < img.naturalHeight - 120 && slices.length < 10) {
    let nextY = Math.min(img.naturalHeight, y + targetSliceH);
    // Search +-90px around nextY for lowest horizontal pixel variance (comic gutter)
    if (nextY < img.naturalHeight - 120) {
      let bestRow = nextY;
      let bestVariance = Infinity;
      const scanStart = Math.max(y + Math.round(targetSliceH * 0.65), nextY - 90);
      const scanEnd = Math.min(img.naturalHeight - 80, nextY + 90);
      const band = fullCtx.getImageData(0, scanStart, img.naturalWidth, scanEnd - scanStart).data;
      const stepX = Math.max(1, Math.floor(img.naturalWidth / 48));

      for (let row = 0; row < scanEnd - scanStart; row += 3) {
        let sum = 0;
        let sumSq = 0;
        let count = 0;
        for (let x = 0; x < img.naturalWidth; x += stepX) {
          const idx = (row * img.naturalWidth + x) * 4;
          const lum = band[idx] * 0.299 + band[idx + 1] * 0.587 + band[idx + 2] * 0.114;
          sum += lum;
          sumSq += lum * lum;
          count++;
        }
        const mean = sum / count;
        const variance = sumSq / count - mean * mean;
        if (variance < bestVariance) {
          bestVariance = variance;
          bestRow = scanStart + row;
        }
      }
      nextY = bestRow;
    } else {
      nextY = img.naturalHeight;
    }

    const sliceH = nextY - y;
    const partCanvas = document.createElement("canvas");
    partCanvas.width = img.naturalWidth;
    partCanvas.height = sliceH;
    const partCtx = partCanvas.getContext("2d");
    if (partCtx) {
      partCtx.drawImage(fullCanvas, 0, y, img.naturalWidth, sliceH, 0, 0, img.naturalWidth, sliceH);
      slices.push({
        id: `sliced-${Date.now()}-${baseIndex}-${part}`,
        title: `${baseName} · Slice #${part}`,
        visualCue: `Auto-sliced vertical webtoon panel (${img.naturalWidth}×${sliceH}px).`,
        rawOcr: "CLICK 'VISION + OCR' TO EXTRACT DIALOGUE OR EDIT HERE...",
        cleanedOcr: "",
        recapLine: "",
        holdSeconds: 3.4,
        imageUrl: partCanvas.toDataURL("image/jpeg", 0.9),
      });
    }
    y = nextY;
    part++;
  }

  return slices;
}
