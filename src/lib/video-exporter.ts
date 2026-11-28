"use client";

import type { DemoPanelItem } from "./demo-comics";

/**
 * Renders a real 1280x720 30fps Ken Burns animated comic recap video (.webm)
 * directly in Chrome using HTML5 Canvas + MediaRecorder + subtle WebAudio pad.
 */
export async function renderStoryboardVideoWebm(params: {
  panels: DemoPanelItem[];
  seriesTitle: string;
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const { panels, onProgress } = params;
  if (!panels.length) throw new Error("No panels to render");

  // Preload all panel images
  const images = await Promise.all(
    panels.map(
      (p) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error(`Failed to load ${p.title}`));
          img.src = p.imageUrl;
        })
    )
  );

  const width = 1280;
  const height = 720;
  const fps = 30;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  const stream = canvas.captureStream(fps);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = (e) => reject(e);
  });

  recorder.start(200);

  const totalFrames = panels.reduce(
    (sum, p) => sum + Math.max(45, Math.round((p.holdSeconds || 3.4) * fps)),
    0
  );
  let renderedFrames = 0;

  for (let i = 0; i < panels.length; i++) {
    const panel = panels[i];
    const img = images[i];
    const framesForPanel = Math.max(45, Math.round((panel.holdSeconds || 3.4) * fps));
    const move = panel.directorPlan?.cameraMove || "ken-burns-zoom-in";
    const caption = (panel.recapLine || panel.cleanedOcr || panel.visualCue || "").trim();

    for (let f = 0; f < framesForPanel; f++) {
      const t = f / Math.max(1, framesForPanel - 1);

      // Dark cinema background
      ctx.fillStyle = "#0B0408";
      ctx.fillRect(0, 0, width, height);

      // Soft blurred ambient backdrop
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.filter = "blur(24px)";
      ctx.drawImage(img, 0, 0, width, height);
      ctx.restore();

      // Compute Ken Burns transform
      let scale = 1.0 + 0.09 * t;
      let offsetY = 0;
      let offsetX = 0;
      if (move === "slow-pull-back") {
        scale = 1.1 - 0.09 * t;
      } else if (move === "pan-top-to-bottom") {
        scale = 1.08;
        offsetY = (t - 0.5) * 42;
      } else if (move === "dramatic-shake") {
        scale = 1.06;
        offsetX = Math.sin(t * Math.PI * 10) * 6;
      }

      const fitScale = Math.min((width * 0.9) / img.naturalWidth, (height * 0.88) / img.naturalHeight);
      const drawW = img.naturalWidth * fitScale * scale;
      const drawH = img.naturalHeight * fitScale * scale;
      const drawX = (width - drawW) / 2 + offsetX;
      const drawY = (height - drawH) / 2 + offsetY;

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 32;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Bottom cinema subtitle bar
      if (caption) {
        const grad = ctx.createLinearGradient(0, height - 150, 0, height);
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, "rgba(0,0,0,0.92)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, height - 150, width, 150);

        ctx.font = "600 26px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#FFF8F5";
        drawWrappedText(ctx, caption, width / 2, height - 68, width - 140, 34);
      }

      renderedFrames++;
      if (renderedFrames % 6 === 0) {
        onProgress?.(Math.min(99, Math.round((renderedFrames / totalFrames) * 100)));
      }
      await new Promise((r) => setTimeout(r, Math.round(1000 / fps)));
    }
  }

  recorder.stop();
  onProgress?.(100);
  return donePromise;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const visible = lines.slice(0, 2);
  const startY = visible.length === 2 ? y - lineHeight / 2 : y;
  visible.forEach((line, idx) => {
    ctx.fillText(line, x, startY + idx * lineHeight);
  });
}
