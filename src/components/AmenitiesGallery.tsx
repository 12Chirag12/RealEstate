"use client";

import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";

interface AmenityPanel {
  id: string;
  index: string;
  tag: string;
  title: string;
  metric: string;
  description: string;
  theme: string;
  accent: string;
  illustration: "pool" | "garden" | "pergola" | "foyer";
}

const AMENITIES: readonly AmenityPanel[] = [
  {
    id: "pool",
    index: "01",
    tag: "Podium East",
    title: "20.8m Horizon Lap Pool",
    metric: "Temperature Balanced · Burma Teak Deck",
    description:
      "An Olympic-proportioned lap pool framed by travertine coping, submerged loungers, and shaded coastal cabanas.",
    theme: "from-[#0a152b] via-[#0e2247] to-[#081020]",
    accent: "#38bdf8",
    illustration: "pool",
  },
  {
    id: "garden",
    index: "02",
    tag: "68% Open Site",
    title: "Botanical Podium Gardens",
    metric: "Vehicle-Free Walkways · Native Palms",
    description:
      "Lush coastal groves, reflexology stone trails, and quiet morning reading alcoves wrapping the entire podium.",
    theme: "from-[#091821] via-[#0f2b36] to-[#071118]",
    accent: "#2dd4bf",
    illustration: "garden",
  },
  {
    id: "pergola",
    index: "03",
    tag: "Elevation +41.9m",
    title: "Rooftop Sky Pergola",
    metric: "Floor 13 Terrace · Open-Air Lounge",
    description:
      "A sculpted timber pergola crowning Tower A for sunset gatherings, stargazing, and unobstructed Arabian Sea breeze.",
    theme: "from-[#11152c] via-[#1c254d] to-[#090d1c]",
    accent: "#818cf8",
    illustration: "pergola",
  },
  {
    id: "foyer",
    index: "04",
    tag: "4 Suites / Level",
    title: "Private Dual-Lift Foyer",
    metric: "Zero Shared Walls · Biometric Entry",
    description:
      "Two high-speed elevators opening onto a quiet landscaped gallery shared by just four independent corner homes.",
    theme: "from-[#0b1222] via-[#172138] to-[#070b14]",
    accent: "#60a5fa",
    illustration: "foyer",
  },
];

function ArchitecturalArtwork({
  kind,
  accent,
}: {
  kind: AmenityPanel["illustration"];
  accent: string;
}) {
  if (kind === "pool") {
    return (
      <svg viewBox="0 0 320 220" className="h-full w-full opacity-55" aria-hidden="true">
        <defs>
          <linearGradient id="pool-fade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.45" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M20 155 L290 155 L310 205 L0 205 Z" fill="url(#pool-fade)" />
        {[165, 178, 192].map((y, i) => (
          <line
            key={y}
            x1={15 - i * 4}
            y1={y}
            x2={295 + i * 4}
            y2={y}
            stroke={accent}
            strokeOpacity={0.35 + i * 0.15}
            strokeWidth="1.2"
            strokeDasharray="10 6"
          />
        ))}
        <circle cx="245" cy="64" r="34" fill="none" stroke={accent} strokeOpacity="0.3" />
        <circle cx="245" cy="64" r="18" fill={accent} fillOpacity="0.16" />
      </svg>
    );
  }

  if (kind === "garden") {
    return (
      <svg viewBox="0 0 320 220" className="h-full w-full opacity-55" aria-hidden="true">
        {[40, 72, 104].map((r, i) => (
          <ellipse
            key={r}
            cx="210"
            cy="155"
            rx={r * 1.4}
            ry={r * 0.45}
            fill="none"
            stroke={accent}
            strokeOpacity={0.45 - i * 0.1}
            strokeWidth="1.2"
          />
        ))}
        <path
          d="M210 155 Q210 92 250 56 M210 155 Q195 96 156 72 M210 155 Q232 110 278 96"
          fill="none"
          stroke={accent}
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  if (kind === "pergola") {
    return (
      <svg viewBox="0 0 320 220" className="h-full w-full opacity-55" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <line
            key={i}
            x1={70 + i * 24}
            y1="52"
            x2={44 + i * 26}
            y2="122"
            stroke={accent}
            strokeOpacity="0.45"
            strokeWidth="1.4"
          />
        ))}
        <line x1="65" y1="52" x2="275" y2="52" stroke={accent} strokeWidth="2" strokeOpacity="0.65" />
        <path
          d="M40 165 A 120 80 0 0 1 280 165"
          fill="none"
          stroke={accent}
          strokeOpacity="0.28"
          strokeDasharray="4 4"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 320 220" className="h-full w-full opacity-55" aria-hidden="true">
      <rect x="85" y="42" width="150" height="136" rx="8" fill="none" stroke={accent} strokeOpacity="0.35" />
      <rect x="130" y="72" width="60" height="76" rx="4" fill={accent} fillOpacity="0.12" stroke={accent} strokeOpacity="0.6" />
      <line x1="160" y1="42" x2="160" y2="178" stroke={accent} strokeOpacity="0.25" strokeDasharray="4 4" />
      <line x1="85" y1="110" x2="235" y2="110" stroke={accent} strokeOpacity="0.25" strokeDasharray="4 4" />
    </svg>
  );
}

export function AmenitiesGallery() {
  const [activeId, setActiveId] = useState<string>("pool");

  return (
    <section id="amenities" className="px-4 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-[1380px]">
        <div className="mb-12 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="font-mono-tech mb-3 flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#2563eb]">
              <span>03</span>
              <span className="h-px w-6 bg-[#2563eb]/40" aria-hidden="true" />
              <span>Curated Lifestyle</span>
            </div>
            <h2 className="max-w-xl text-3xl font-bold tracking-tight text-[#0b1222] sm:text-4xl lg:text-[46px] lg:leading-[1.06]">
              Spaces crafted for{" "}
              <span className="font-serif-display bg-gradient-to-r from-[#2563eb] to-[#06b6d4] bg-clip-text font-normal italic text-transparent">
                unhurried living
              </span>
            </h2>
          </div>

          <a
            href="#spatial-twin"
            className="font-mono-tech inline-flex items-center gap-1.5 self-start text-xs font-semibold uppercase tracking-wider text-[#2563eb] hover:underline lg:self-auto"
          >
            <span>Inspect Podium &amp; Roof in 3D</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Expandable Interactive Architectural Panels */}
        <div className="flex flex-col gap-3.5 lg:h-[430px] lg:flex-row">
          {AMENITIES.map((item) => {
            const isActive = item.id === activeId;
            return (
              <motion.button
                key={item.id}
                type="button"
                layout
                onClick={() => setActiveId(item.id)}
                onMouseEnter={() => setActiveId(item.id)}
                aria-expanded={isActive}
                transition={{ type: "spring", stiffness: 220, damping: 28 }}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br ${item.theme} p-7 text-left text-white shadow-[0_20px_50px_rgba(11,18,34,0.14)] transition-all ${
                  isActive
                    ? "min-h-[300px] lg:flex-[2.4]"
                    : "min-h-[96px] lg:flex-[0.85] lg:hover:flex-[1.05]"
                }`}
              >
                {/* Ambient SVG Artwork */}
                <div
                  className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                    isActive ? "opacity-100" : "opacity-35"
                  }`}
                >
                  <ArchitecturalArtwork kind={item.illustration} accent={item.accent} />
                </div>

                {/* Top Index & Tag */}
                <div className="relative z-10 flex w-full items-center justify-between gap-2">
                  <span
                    className="font-mono-tech text-xs font-bold tracking-widest"
                    style={{ color: item.accent }}
                  >
                    {item.index}
                  </span>
                  {isActive && (
                    <span className="font-mono-tech rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-200 backdrop-blur-md">
                      {item.tag}
                    </span>
                  )}
                </div>

                {/* Bottom Content */}
                <div className="relative z-10 mt-auto w-full">
                  {isActive ? (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28 }}
                    >
                      <span
                        className="font-mono-tech block text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: item.accent }}
                      >
                        {item.metric}
                      </span>
                      <h3 className="font-serif-display mt-1.5 text-3xl leading-tight text-white sm:text-4xl">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-300">
                        {item.description}
                      </p>
                    </motion.div>
                  ) : (
                    <div>
                      <h3 className="text-lg font-semibold text-white/90 lg:text-base">
                        {item.title}
                      </h3>
                      <span className="font-mono-tech mt-1 block text-[10px] uppercase tracking-wider text-slate-400">
                        {item.tag}
                      </span>
                    </div>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
