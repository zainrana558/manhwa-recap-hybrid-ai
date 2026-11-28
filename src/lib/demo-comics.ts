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

export const DEMO_COMIC_STRIPS: DemoComicStrip[] = [
  {
    id: "pepper-carrot-ep03",
    title: "Pepper&Carrot — Ep. 3: The Secret Ingredients (CC-BY 4.0)",
    genre: "Full-Color Fantasy Webcomic",
    subtitle: "Legal CC-BY 4.0 Webcomic by David Revoy (peppercarrot.com) · 4 Illustrated Pages",
    licenseNote: "Artwork by David Revoy (www.peppercarrot.com) — Licensed under CC-BY 4.0",
    panels: [
      {
        id: "pc3-p1",
        title: "Page 1 — Komona City Market Day",
        visualCue: "Pepper visits the bustling Komona City market to buy eight pumpkinstars for 60 Ko, only to realize her coin purse is nearly empty.",
        rawOcr: "Komona City; Market day. Good morning Sir, I would like eight pumpkinstars, please. Here you are, that's 60 Ko. ...Oh dear.",
        cleanedOcr: "Good morning Sir, I would like eight pumpkinstars, please. Here you are, that's 60 Ko. ...Oh dear.",
        recapLine: "",
        holdSeconds: 4.0,
        imageUrl: "/demo-webtoons/ep03_p01.jpg",
      },
      {
        id: "pc3-p2",
        title: "Page 2 — Rival Witch Saffron",
        visualCue: "Pepper settles for four pumpkinstars as wealthy rival witch Saffron buys two dozen of everything and mentions tomorrow's Potion Challenge.",
        rawOcr: "Uhh sorry, I'll have to take only four... Greetings, good Sir. Please prepare two dozen of everything for me. Hey look, it's Pepper! I guess you're preparing for tomorrow's potion challenge? ...a potion challenge? ...tomorrow?",
        cleanedOcr: "Uhh sorry, I'll have to take only four. Greetings, good Sir—prepare two dozen of everything for me. Hey look, it's Pepper! Preparing for tomorrow's potion challenge? A potion challenge... tomorrow?!",
        recapLine: "",
        holdSeconds: 4.5,
        imageUrl: "/demo-webtoons/ep03_p02.jpg",
      },
      {
        id: "pc3-p3",
        title: "Page 3 — The 50,000 Ko Grand Prize",
        visualCue: "Flying home on her broomstick, Pepper reads the Komona Potion Challenge flyer offering a 50,000 Ko grand prize.",
        rawOcr: "Komona Potion Challenge: 50,000 Ko grand prize for the best potion! Lucky me, I still have a full day to prepare! Let's win this challenge!",
        cleanedOcr: "Komona Potion Challenge: 50,000 Ko grand prize for the best potion! Lucky me, I still have a full day to prepare. Let's win this challenge!",
        recapLine: "",
        holdSeconds: 4.0,
        imageUrl: "/demo-webtoons/ep03_p03.jpg",
      },
      {
        id: "pc3-p4",
        title: "Page 4 — Hunting Secret Ingredients",
        visualCue: "Back at her cottage, Pepper studies her spellbook beside Carrot and gets a brilliant idea to hunt wild ingredients together.",
        rawOcr: "Oh...! I know! ...that's exactly what I need! Carrot! Get ready, we'll hunt the ingredients together!",
        cleanedOcr: "Oh, I know! That's exactly what I need! Carrot, get ready—we'll hunt the ingredients together!",
        recapLine: "",
        holdSeconds: 3.8,
        imageUrl: "/demo-webtoons/ep03_p04.jpg",
      },
    ],
  },
  {
    id: "pepper-carrot-ep01",
    title: "Pepper&Carrot — Ep. 1: The Potion of Flight (CC-BY 4.0)",
    genre: "Full-Color Comedy Webcomic",
    subtitle: "Legal CC-BY 4.0 Webcomic by David Revoy (peppercarrot.com) · 3 Illustrated Pages",
    licenseNote: "Artwork by David Revoy (www.peppercarrot.com) — Licensed under CC-BY 4.0",
    panels: [
      {
        id: "pc1-p1",
        title: "Page 1 — Brewing the Potion of Flight",
        visualCue: "In her cozy candlelit workshop, Pepper sprinkles a pinch into her bubbling cauldron, decides it isn't strong enough, and dumps the whole tin in.",
        rawOcr: "...and the last touch. ...mmm probably not strong enough.",
        cleanedOcr: "And the last touch... hmm, probably not strong enough.",
        recapLine: "",
        holdSeconds: 3.8,
        imageUrl: "/demo-webtoons/ep01_p01.jpg",
      },
      {
        id: "pc1-p2",
        title: "Page 2 — Carrot's Taste Test",
        visualCue: "Pepper offers a tiny spoonful of the glowing potion to her skeptical orange cat Carrot.",
        rawOcr: "Come on Carrot, just a tiny taste to test if it works!",
        cleanedOcr: "Come on Carrot, just a tiny taste to test if it works!",
        recapLine: "",
        holdSeconds: 3.5,
        imageUrl: "/demo-webtoons/ep01_p02.jpg",
      },
      {
        id: "pc1-p3",
        title: "Page 3 — Unexpected Liftoff",
        visualCue: "The potion works a little too well as magical energy lifts Carrot right off the floor.",
        rawOcr: "Whoa! It actually worked! Careful up there, Carrot!",
        cleanedOcr: "Whoa, it actually worked! Careful up there, Carrot!",
        recapLine: "",
        holdSeconds: 3.6,
        imageUrl: "/demo-webtoons/ep01_p03.jpg",
      },
    ],
  },
];

/**
 * Converts any panel image URL into a rasterized PNG data URL for Cloud Gemini Vision.
 */
export async function rasterizeToPngDataUrl(imageUrl: string): Promise<string> {
  if (
    imageUrl.startsWith("data:image/png;base64,") ||
    imageUrl.startsWith("data:image/jpeg;base64,")
  ) {
    return imageUrl;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 800, img.naturalHeight || 800));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round((img.naturalWidth || 600) * scale);
      canvas.height = Math.round((img.naturalHeight || 800) * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = () => reject(new Error("Failed to load panel image"));
    img.src = imageUrl;
  });
}

/**
 * Real Browser-Local 2D Comic Page & Vertical Webtoon Gutter Panel Slicer!
 * Detects clean white/black horizontal row gutters AND vertical column gutters
 * inside each row so a multi-panel comic page (like Pepper&Carrot) is automatically
 * cut into crisp individual panels.
 */
export async function autoSliceImageToPanels(
  imageUrl: string,
  baseTitle: string,
  maxPanels = 8
): Promise<DemoPanelItem[]> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode comic image"));
    el.src = imageUrl;
  });

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h).data;

  // Helper: check if a horizontal row is a uniform gutter (very low pixel variance)
  const isRowGutter = (y: number): boolean => {
    const stepX = Math.max(1, Math.floor(w / 60));
    let sum = 0;
    let sumSq = 0;
    let n = 0;
    for (let x = Math.floor(w * 0.04); x < Math.floor(w * 0.96); x += stepX) {
      const idx = (y * w + x) * 4;
      const lum = imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114;
      sum += lum;
      sumSq += lum * lum;
      n++;
    }
    const mean = sum / n;
    const variance = sumSq / n - mean * mean;
    return variance < 28 && (mean > 235 || mean < 22);
  };

  // 1. Find horizontal panel bands (rows)
  const bands: Array<{ y0: number; y1: number }> = [];
  let inBand = false;
  let bandStart = 0;
  for (let y = 0; y < h; y += 2) {
    const gutter = isRowGutter(y);
    if (!gutter && !inBand) {
      inBand = true;
      bandStart = y;
    } else if (gutter && inBand) {
      if (y - bandStart > Math.max(80, h * 0.1)) {
        bands.push({ y0: bandStart, y1: y });
      }
      inBand = false;
    }
  }
  if (inBand && h - bandStart > Math.max(80, h * 0.1)) {
    bands.push({ y0: bandStart, y1: h });
  }

  // Fallback for tall borderless vertical webtoons without white gutters
  if (bands.length <= 1 && h > w * 1.8) {
    const targetH = Math.round(w * 1.25);
    bands.length = 0;
    for (let y = 0; y < h - 80 && bands.length < maxPanels; y += targetH) {
      bands.push({ y0: y, y1: Math.min(h, y + targetH) });
    }
  }

  if (bands.length === 0) {
    bands.push({ y0: 0, y1: h });
  }

  // 2. Inside each row band, detect vertical gutters to split side-by-side panels!
  const boxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  for (const band of bands) {
    const bh = band.y1 - band.y0;
    const isColGutter = (x: number): boolean => {
      const stepY = Math.max(1, Math.floor(bh / 40));
      let sum = 0;
      let sumSq = 0;
      let n = 0;
      for (let y = band.y0 + 4; y < band.y1 - 4; y += stepY) {
        const idx = (y * w + x) * 4;
        const lum = imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114;
        sum += lum;
        sumSq += lum * lum;
        n++;
      }
      const mean = sum / n;
      const variance = sumSq / n - mean * mean;
      return variance < 28 && (mean > 235 || mean < 22);
    };

    let inCol = false;
    let colStart = 0;
    const cols: Array<{ x0: number; x1: number }> = [];
    for (let x = 0; x < w; x += 2) {
      const gutter = isColGutter(x);
      if (!gutter && !inCol) {
        inCol = true;
        colStart = x;
      } else if (gutter && inCol) {
        if (x - colStart > Math.max(90, w * 0.16)) {
          cols.push({ x0: colStart, x1: x });
        }
        inCol = false;
      }
    }
    if (inCol && w - colStart > Math.max(90, w * 0.16)) {
      cols.push({ x0: colStart, x1: w });
    }

    if (cols.length === 0) {
      boxes.push({ x0: 0, y0: band.y0, x1: w, y1: band.y1 });
    } else {
      for (const c of cols) {
        boxes.push({ x0: c.x0, y0: band.y0, x1: c.x1, y1: band.y1 });
      }
    }
  }

  // 3. Crop each detected panel into its own crisp JPEG data URL
  const panels: DemoPanelItem[] = [];
  for (let i = 0; i < Math.min(boxes.length, maxPanels); i++) {
    const b = boxes[i];
    const pw = Math.max(10, b.x1 - b.x0);
    const ph = Math.max(10, b.y1 - b.y0);
    const pCanvas = document.createElement("canvas");
    pCanvas.width = pw;
    pCanvas.height = ph;
    const pCtx = pCanvas.getContext("2d");
    if (!pCtx) continue;
    pCtx.drawImage(canvas, b.x0, b.y0, pw, ph, 0, 0, pw, ph);
    panels.push({
      id: `panel-${Date.now()}-${i + 1}`,
      title: `${baseTitle} — Panel #${i + 1}`,
      visualCue: `Auto-sliced comic panel (${pw}×${ph}px). Run Vision OCR + Narrate to read real bubbles.`,
      rawOcr: "",
      cleanedOcr: "",
      recapLine: "",
      holdSeconds: 3.4,
      imageUrl: pCanvas.toDataURL("image/jpeg", 0.9),
    });
  }

  return panels;
}

export async function sliceUploadedComicFile(file: File, baseIndex: number): Promise<DemoPanelItem[]> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });
  const baseName = file.name.replace(/\.[^.]+$/, "") || `Page ${baseIndex}`;
  return autoSliceImageToPanels(dataUrl, baseName, 8);
}
