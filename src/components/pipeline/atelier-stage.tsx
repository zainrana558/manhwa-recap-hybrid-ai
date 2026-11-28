"use client";

import { useEffect, useState, useRef } from "react";

const TYPED_PHRASES = [
  "On-Device Nano 4.",
  "With Zero Token Cost.",
  "With Cloud Fallback.",
  "Into Living Cinema.",
];

export function TypedCinemaTitle() {
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charCount, setCharCount] = useState(TYPED_PHRASES[0].length);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const current = TYPED_PHRASES[phraseIdx];
    let delay = deleting ? 36 : 68;
    if (!deleting && charCount === current.length) delay = 2200;
    else if (deleting && charCount === 0) delay = 360;

    const timer = setTimeout(() => {
      if (!deleting) {
        if (charCount < current.length) setCharCount((c) => c + 1);
        else setDeleting(true);
      } else {
        if (charCount > 0) setCharCount((c) => c - 1);
        else {
          setDeleting(false);
          setPhraseIdx((i) => (i + 1) % TYPED_PHRASES.length);
        }
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [phraseIdx, charCount, deleting]);

  return (
    <span className="inline-flex items-baseline justify-center min-h-[1.12em]">
      <span className="font-serif italic font-medium gold-foil-live">
        {TYPED_PHRASES[phraseIdx].slice(0, charCount)}
      </span>
      <span
        aria-hidden="true"
        className="inline-block w-[3px] h-[0.82em] ml-1.5 align-baseline bg-gradient-to-b from-[#FFF0B8] to-[#E11D48] rounded-full animate-pulse"
      />
    </span>
  );
}

const EMBER_SPECS = [
  { left: "8%", size: 4, dur: 15, delay: 0, gold: true },
  { left: "21%", size: 3, dur: 19, delay: 2.8, gold: false },
  { left: "36%", size: 4, dur: 17, delay: 5.5, gold: true },
  { left: "51%", size: 3, dur: 20, delay: 1.5, gold: false },
  { left: "66%", size: 4, dur: 16, delay: 6.4, gold: true },
  { left: "79%", size: 3, dur: 18, delay: 3.7, gold: false },
  { left: "91%", size: 4, dur: 16, delay: 0.9, gold: true },
  { left: "44%", size: 3, dur: 22, delay: 9.0, gold: true },
];

export function AtelierAmbientParticles() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {EMBER_SPECS.map((p, idx) => (
        <span
          key={idx}
          className="atelier-ember absolute bottom-[-24px] rotate-45 rounded-[1px]"
          style={{
            left: p.left,
            width: `${p.size}px`,
            height: `${p.size}px`,
            background: p.gold ? "#F5D27A" : "#F43F5E",
            boxShadow: p.gold
              ? "0 0 8px 1px rgba(245, 210, 122, 0.45)"
              : "0 0 8px 1px rgba(244, 63, 94, 0.55)",
            animationDuration: `${p.dur}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

export function CursorVelvetGlow() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const onMove = (e: MouseEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--cx", `${e.clientX}px`);
        el.style.setProperty("--cy", `${e.clientY}px`);
        el.style.opacity = "1";
        raf = 0;
      });
    };
    const onLeave = () => {
      el.style.opacity = "0";
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 opacity-0"
      style={{
        mixBlendMode: "screen",
        background:
          "radial-gradient(620px circle at var(--cx, -600px) var(--cy, -600px), rgba(255, 234, 175, 0.28) 0%, rgba(244, 63, 94, 0.30) 28%, rgba(225, 29, 72, 0.12) 52%, transparent 74%)",
      }}
    />
  );
}
