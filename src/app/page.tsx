"use client";

import { useState, useCallback, useEffect, useSyncExternalStore } from "react";
import { Github, Keyboard, Sun, Moon, Palette, Check } from "lucide-react";
import { HybridAiStudio, type StudioTab } from "@/components/hybrid/hybrid-ai-studio";
import { CommandPalette } from "@/components/pipeline/command-palette";
import { useTheme } from "next-themes";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { motion } from "framer-motion";
import { CursorVelvetGlow, AtelierAmbientParticles } from "@/components/pipeline/atelier-stage";

const SHORTCUTS = [
  { key: "1–4", desc: "Switch Studio tabs" },
  { key: "⌘K", desc: "Command palette" },
];

type BgVariant = "curtain" | "marble" | "deco" | "runway" | "ink" | "lattice";

const BG_VARIANTS: Array<{
  id: BgVariant;
  name: string;
  vibe: string;
  swatch: string;
  className: string;
}> = [
  {
    id: "curtain",
    name: "Crimson Silk Curtain",
    vibe: "Opera house velvet folds",
    swatch: "linear-gradient(90deg, #1E0610, #6B0F2E, #16050C, #520C23)",
    className: "bg-variant-curtain",
  },
  {
    id: "marble",
    name: "Imperial Marble & Gold",
    vibe: "Nero obsidian & gold veins",
    swatch: "linear-gradient(135deg, #1A0812 0%, #0B0509 45%, #F5D27A 50%, #150710 56%)",
    className: "bg-variant-marble",
  },
  {
    id: "deco",
    name: "Sunburst Art-Deco Fan",
    vibe: "1920s Gatsby cinema palais",
    swatch: "radial-gradient(circle at 50% 100%, #F5D27A 0%, #881337 45%, #12060B 100%)",
    className: "bg-variant-deco",
  },
  {
    id: "runway",
    name: "Cherry Spotlight Grid",
    vibe: "High-fashion lookbook",
    swatch: "radial-gradient(circle at 50% 40%, #E11D48 0%, #14060D 75%)",
    className: "bg-variant-runway",
  },
  {
    id: "ink",
    name: "Nocturne Ink & Gold Dust",
    vibe: "Sumi wash & maki-e flakes",
    swatch: "linear-gradient(135deg, #2D091B 0%, #0D050A 55%, #C49334 100%)",
    className: "bg-variant-ink",
  },
  {
    id: "lattice",
    name: "Velvet Diamond Lattice",
    vibe: "Original salon diamond weave",
    swatch: "linear-gradient(135deg, #240915 0%, #0E060B 60%, #9F1239 100%)",
    className: "studio-canvas",
  },
];

export default function Home() {
  const [activeTab, setActiveTab] = useState<StudioTab>("studio");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [bgPickerOpen, setBgPickerOpen] = useState(false);
  const [bgVariant, setBgVariant] = useState<BgVariant>("curtain");
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    try {
      const saved = localStorage.getItem("manhwa-bg-variant") as BgVariant | null;
      if (saved && BG_VARIANTS.some((v) => v.id === saved)) {
        setBgVariant(saved);
      }
    } catch {}
  }, []);

  const handleSelectBg = useCallback((id: BgVariant) => {
    setBgVariant(id);
    try {
      localStorage.setItem("manhwa-bg-variant", id);
    } catch {}
  }, []);

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      const isTyping =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target as HTMLElement).isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      if (!isTyping) {
        if (e.key === "1") setActiveTab("studio");
        else if (e.key === "2") setActiveTab("benchmark");
        else if (e.key === "3") setActiveTab("director");
        else if (e.key === "4") setActiveTab("saved");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const handleCommandAction = useCallback(
    (actionId: string) => {
      switch (actionId) {
        case "studio":
          setActiveTab("studio");
          break;
        case "benchmark":
          setActiveTab("benchmark");
          break;
        case "director":
          setActiveTab("director");
          break;
        case "saved":
          setActiveTab("saved");
          break;
        case "theme":
          toggleTheme();
          break;
      }
    },
    [toggleTheme]
  );

  return (
    <div
      className={`min-h-screen flex flex-col ${
        BG_VARIANTS.find((v) => v.id === bgVariant)?.className ?? "studio-canvas"
      } relative overflow-x-clip transition-[background] duration-500`}
    >
      <CursorVelvetGlow />
      <AtelierAmbientParticles />
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="hidden xl:block fixed top-0 bottom-0 left-8 w-px bg-gradient-to-b from-transparent via-[#F5D27A]/20 to-transparent" />
        <div className="hidden xl:block fixed top-0 bottom-0 right-8 w-px bg-gradient-to-b from-transparent via-[#F5D27A]/20 to-transparent" />
      </div>

      {/* Couture Maison Header — Pure Hybrid AI Navigation */}
      <header className="sticky top-0 z-40 bg-[#FFFDF9] dark:bg-[#12070C] border-b border-primary/25 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.9)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Left: Sliding Hybrid AI Navigation */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full bg-secondary/70 border border-border justify-self-start">
            {(
              [
                { id: "studio" as const, label: "Studio" },
                { id: "benchmark" as const, label: "Benchmark" },
                { id: "director" as const, label: "Co-Director" },
                { id: "saved" as const, label: "Firestore" },
              ]
            ).map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative px-3.5 py-1.5 rounded-full text-[10.5px] font-mono uppercase tracking-[0.16em] transition-colors cursor-pointer ${
                    isActive ? "text-[#FFF8F5]" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="maisonNavPill"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-[#E11D48] to-[#BE123C] shadow-[0_6px_18px_-4px_rgba(225,29,72,0.7)]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
          <div className="flex md:hidden items-center justify-self-start" />

          {/* Center: Bespoke Crest + Hybrid AI Wordmark */}
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setActiveTab("studio")}
            className="flex items-center gap-3 group justify-self-center cursor-pointer"
          >
            <div className="relative h-10 w-10 flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 44 44"
                className="h-10 w-10 drop-shadow-[0_6px_18px_rgba(225,29,72,0.55)] transition-transform duration-500 group-hover:rotate-[12deg]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="cherryCrest" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FB7185" />
                    <stop offset="45%" stopColor="#E11D48" />
                    <stop offset="100%" stopColor="#881337" />
                  </linearGradient>
                  <linearGradient id="goldTrim" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFF0B8" />
                    <stop offset="50%" stopColor="#F5D27A" />
                    <stop offset="100%" stopColor="#C49334" />
                  </linearGradient>
                </defs>
                <polygon
                  points="13,3 31,3 41,13 41,31 31,41 13,41 3,31 3,13"
                  fill="url(#cherryCrest)"
                  stroke="url(#goldTrim)"
                  strokeWidth="1.75"
                />
                <polygon
                  points="14.5,6 29.5,6 38,14.5 38,29.5 29.5,38 14.5,38 6,29.5 6,14.5"
                  fill="none"
                  stroke="#FFF0B8"
                  strokeOpacity="0.35"
                  strokeWidth="0.75"
                />
                <path d="M12.5 14.5 L20.5 12.5 L20.5 31.5 L12.5 29.5 Z" fill="#FFF8F5" fillOpacity="0.96" />
                <path d="M23.5 12.5 L31.5 14.5 L31.5 23.5 L23.5 25.5 Z" fill="url(#goldTrim)" />
                <polygon points="24,27.2 31,29.3 24,31.4" fill="#FFF8F5" />
              </svg>
            </div>
            <div className="text-left">
              <span className="block font-serif font-semibold text-lg sm:text-2xl tracking-tight leading-none text-foreground">
                Hybrid <span className="italic gold-foil-live">Recap AI</span>
              </span>
              <span className="hidden sm:block text-[8.5px] font-mono uppercase tracking-[0.28em] text-muted-foreground mt-0.5">
                Gemini Nano 4 · Firebase AI Logic
              </span>
            </div>
          </motion.button>

          {/* Right: Command Palette + Backdrop + Shortcuts + Theme + GitHub */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 justify-self-end">
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#F5D27A]/35 bg-card text-[10px] font-mono uppercase tracking-[0.14em] text-foreground/85 hover:border-primary hover:text-primary transition-colors cursor-pointer"
            >
              <span>Actions</span>
              <kbd className="text-[9px] text-[#F5D27A] font-semibold">⌘K</kbd>
            </motion.button>

            <Popover open={bgPickerOpen} onOpenChange={setBgPickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="h-8 px-2.5 rounded-full border border-[#F5D27A]/40 bg-card flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[#F5D27A] hover:border-primary hover:text-primary transition-colors cursor-pointer"
                  aria-label="Switch background theme"
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Backdrop</span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                side="bottom"
                align="end"
                className="w-72 p-3 space-y-2.5 bg-[#160810] dark:bg-[#14070E] border border-[#F5D27A]/35 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#F5D27A]">
                    Live Backdrop Preview
                  </p>
                  <span className="text-[9px] font-mono text-muted-foreground">6 Styles</span>
                </div>
                <div className="space-y-1.5">
                  {BG_VARIANTS.map((v) => {
                    const active = bgVariant === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectBg(v.id)}
                        className={`w-full flex items-center gap-3 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "bg-[#260B18] border-[#F5D27A]/75 shadow-[0_6px_18px_-6px_rgba(225,29,72,0.55)]"
                            : "bg-card/50 border-white/5 hover:border-primary/40 hover:bg-[#1E0A14]"
                        }`}
                      >
                        <span
                          className="h-8 w-8 rounded-lg border border-[#F5D27A]/40 shrink-0 shadow-inner"
                          style={{ background: v.swatch }}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-[#FFF8F5] truncate">{v.name}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{v.vibe}</p>
                        </div>
                        {active && <Check className="h-3.5 w-3.5 text-[#F5D27A] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            <Popover open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
              <PopoverTrigger asChild>
                <button
                  className="h-8 w-8 rounded-full border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/60 transition-colors cursor-pointer"
                  aria-label="Keyboard shortcuts"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="end" className="w-60 p-3 space-y-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Shortcuts
                </p>
                <div className="space-y-2">
                  {SHORTCUTS.map((s) => (
                    <div key={s.key} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground text-xs">{s.desc}</span>
                      <kbd className="px-1.5 py-0.5 rounded border border-border bg-muted text-foreground/80 font-mono text-[10px]">
                        {s.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            {mounted && (
              <button
                onClick={toggleTheme}
                className="h-8 w-8 rounded-full border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/60 transition-colors cursor-pointer"
                aria-label="Toggle theme"
              >
                <Sun
                  className={`h-3.5 w-3.5 transition-all duration-300 ${
                    theme === "dark" ? "rotate-0 scale-100" : "rotate-90 scale-0 absolute"
                  }`}
                />
                <Moon
                  className={`h-3.5 w-3.5 transition-all duration-300 ${
                    theme === "dark" ? "-rotate-90 scale-0 absolute" : "rotate-0 scale-100"
                  }`}
                />
              </button>
            )}

            <a
              href="https://github.com/zainrana558/manhwa-recap-hybrid-ai"
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 w-8 rounded-full border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/60 transition-colors"
              aria-label="GitHub Repository"
            >
              <Github className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main — Pure Hybrid AI Studio */}
      <main className="relative z-10 flex-1 overflow-x-hidden px-4 py-8 sm:py-10">
        <HybridAiStudio activeTab={activeTab} onTabChange={setActiveTab} />
      </main>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onAction={handleCommandAction}
        isDark={theme === "dark"}
      />

      {/* Clean Apache-2.0 Hackathon Footer */}
      <footer className="relative z-10 mt-auto bg-[#FFF9F6] dark:bg-[#11060B] border-t border-primary/35">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="space-y-1 text-center sm:text-left">
            <p className="font-serif text-base text-foreground font-semibold">
              Manhwa Recap <span className="italic gold-foil-live">Hybrid AI Studio</span>
            </p>
            <p className="text-[11px] font-mono">
              Built for #BuildHybridAI 2026 · Chrome Gemini Nano 4 + Firebase AI Logic, App Check, Remote Config, Firestore &amp; Auth
            </p>
          </div>
          <a
            href="https://github.com/zainrana558/manhwa-recap-hybrid-ai"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-primary/40 bg-card text-[11px] font-mono uppercase tracking-[0.14em] text-foreground hover:border-primary hover:text-primary transition-colors"
          >
            <Github className="h-3.5 w-3.5" />
            Apache-2.0 Repository
          </a>
        </div>
      </footer>
    </div>
  );
}
