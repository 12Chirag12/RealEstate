"use client";

import { motion } from "framer-motion";
import { Car, Compass, MapPin, Navigation, Train, Waves } from "lucide-react";
import { useState } from "react";

interface Landmark {
  id: string;
  name: string;
  category: "Essentials" | "Transit" | "Coast";
  time: string;
  distance: string;
  summary: string;
  // SVG coordinates inside 500x420 viewBox; Tower A center is (250, 210)
  x: number;
  y: number;
  ring: string;
}

const LANDMARKS: readonly Landmark[] = [
  {
    id: "civic",
    name: "Civic & School Hub",
    category: "Essentials",
    time: "5 min",
    distance: "1.4 km",
    summary: "Leading ICSE/CBSE schools, multi-specialty clinics, and Palghar civic plaza.",
    x: 185,
    y: 142,
    ring: "2 km Zone",
  },
  {
    id: "rail",
    name: "Palghar Railway Station",
    category: "Transit",
    time: "6 min",
    distance: "2.1 km",
    summary: "Direct Western Railway corridor connecting seamlessly into Mumbai suburban & express lines.",
    x: 332,
    y: 158,
    ring: "3 km Zone",
  },
  {
    id: "highway",
    name: "Coastal Highway Access",
    category: "Transit",
    time: "9 min",
    distance: "4.6 km",
    summary: "Fast arterial link to NH-48, Boisar industrial hub, and MMR North business districts.",
    x: 368,
    y: 274,
    ring: "5 km Zone",
  },
  {
    id: "bullet",
    name: "High-Speed Rail Corridor",
    category: "Transit",
    time: "11 min",
    distance: "5.8 km",
    summary: "Mumbai–Ahmedabad High-Speed Rail growth node driving long-term regional appreciation.",
    x: 294,
    y: 86,
    ring: "Growth Zone",
  },
  {
    id: "kelva",
    name: "Kelva Beachfront",
    category: "Coast",
    time: "16 min",
    distance: "9.8 km",
    summary: "Unspoiled Arabian Sea shoreline, casuarina groves, and weekend coastal promenade.",
    x: 92,
    y: 286,
    ring: "10 km Coast",
  },
];

const CATEGORIES = ["All", "Transit", "Essentials", "Coast"] as const;

export function LocationSection() {
  const [activeId, setActiveId] = useState<string>("rail");
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>("All");

  const visibleLandmarks =
    filter === "All"
      ? LANDMARKS
      : LANDMARKS.filter((l) => l.category === filter);

  const activeLandmark =
    LANDMARKS.find((l) => l.id === activeId) ?? visibleLandmarks[0] ?? LANDMARKS[0];

  const routePath = `M 250 210 Q ${(250 + activeLandmark.x) / 2} ${
    Math.min(210, activeLandmark.y) - 24
  } ${activeLandmark.x} ${activeLandmark.y}`;

  return (
    <section id="location" className="px-4 py-24 sm:px-8 sm:py-32">
      <div className="mx-auto max-w-[1360px]">
        {/* Section Header */}
        <div className="mb-12 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.45 }}
              className="font-mono-tech mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#2563eb]"
            >
              <span>02</span>
              <span className="h-px w-10 bg-[#2563eb]/45" aria-hidden="true" />
              <span>Palghar Corridor · MMR North</span>
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-2xl text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-[#0b1222] sm:text-5xl"
            >
              Anchored in calm,{" "}
              <span className="font-serif-display bg-gradient-to-r from-[#2563eb] via-[#0284c7] to-[#06b6d4] bg-clip-text font-normal italic text-transparent">
                minutes from every corridor
              </span>
            </motion.h2>
          </div>

          {/* Category Filter Pills */}
          <div
            role="group"
            aria-label="Filter nearby landmarks"
            className="inline-flex flex-wrap gap-1 self-start rounded-full border border-[#0b1222]/10 bg-white p-1 shadow-xs lg:self-auto"
          >
            {CATEGORIES.map((cat) => {
              const active = filter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setFilter(cat);
                    const first =
                      cat === "All"
                        ? LANDMARKS[0]
                        : LANDMARKS.find((l) => l.category === cat);
                    if (first) setActiveId(first.id);
                  }}
                  className={`relative rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                    active ? "text-white" : "text-[#475569] hover:text-[#0b1222]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="location-filter-pill"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-[#0b1222]"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Tone Spatial Connectivity Shell */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="grid overflow-hidden rounded-[32px] border border-[#0b1222]/12 bg-white shadow-[0_30px_80px_rgba(11,18,34,0.1)] lg:grid-cols-[1.15fr_0.85fr]"
        >
          {/* LEFT: Deep Obsidian Interactive Spatial Map Radar */}
          <div className="relative flex min-h-[400px] flex-col justify-between overflow-hidden bg-[#080d1a] p-6 text-white sm:min-h-[480px] sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-[#2563eb]/20 blur-[100px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-[#06b6d4]/15 blur-[110px]"
            />

            {/* Map Top Coordinates */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono-tech inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3.5 py-1.5 text-[11px] font-semibold text-[#38bdf8]">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>19.6967° N · 72.7654° E</span>
              </div>
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-slate-400">
                Interactive Proximity Map
              </span>
            </div>

            {/* Interactive SVG Spatial Map */}
            <div className="relative z-10 my-2 flex-1">
              <svg
                viewBox="0 0 500 390"
                className="h-full w-full"
                role="img"
                aria-label="Interactive connectivity map centered on Aranya Residences in Palghar"
              >
                <defs>
                  <radialGradient id="map-glow" cx="50%" cy="54%" r="50%">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#080d1a" stopOpacity="0" />
                  </radialGradient>
                </defs>

                <rect width="500" height="390" fill="url(#map-glow)" />

                {/* Coastline subtle contour on west side */}
                <path
                  d="M 28 38 C 52 135, 38 245, 76 372"
                  fill="none"
                  stroke="#06b6d4"
                  strokeOpacity="0.22"
                  strokeWidth="2"
                  strokeDasharray="6 6"
                />
                <text
                  x="38"
                  y="355"
                  fontSize="9"
                  fill="#38bdf8"
                  fillOpacity="0.55"
                  letterSpacing="2"
                >
                  ARABIAN SEA COAST
                </text>

                {/* Rail & Highway Arteries */}
                <path
                  d="M 290 12 L 348 378"
                  fill="none"
                  stroke="#94a3b8"
                  strokeOpacity="0.14"
                  strokeWidth="1.5"
                />
                <path
                  d="M 110 340 Q 260 220 455 130"
                  fill="none"
                  stroke="#94a3b8"
                  strokeOpacity="0.12"
                  strokeWidth="1.2"
                  strokeDasharray="4 5"
                />

                {/* Concentric Distance Rings */}
                {[78, 138, 200].map((r, i) => (
                  <g key={r}>
                    <circle
                      cx="250"
                      cy="210"
                      r={r}
                      fill="none"
                      stroke="#38bdf8"
                      strokeOpacity={0.22 - i * 0.05}
                      strokeWidth="1"
                      strokeDasharray={i === 2 ? "4 6" : undefined}
                    />
                    <text
                      x="250"
                      y={210 - r - 5}
                      textAnchor="middle"
                      fontSize="8.5"
                      fill="#64748b"
                    >
                      {["2 KM", "5 KM", "10 KM"][i]}
                    </text>
                  </g>
                ))}

                {/* Animated Active Route Spline */}
                <motion.path
                  key={activeLandmark.id}
                  d={routePath}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0.4 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, ease: "easeOut" }}
                />

                {/* Center Beacon: Aranya Tower A */}
                <motion.circle
                  cx="250"
                  cy="210"
                  r="18"
                  fill="#2563eb"
                  animate={{ scale: [1, 1.45, 1], opacity: [0.45, 0.1, 0.45] }}
                  transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }}
                />
                <circle
                  cx="250"
                  cy="210"
                  r="7"
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth="3"
                />
                <text
                  x="250"
                  y="236"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#ffffff"
                  letterSpacing="1.4"
                >
                  ARANYA · TOWER A
                </text>

                {/* Landmark Nodes */}
                {LANDMARKS.map((item) => {
                  const isVisible =
                    filter === "All" || item.category === filter;
                  const isActive = item.id === activeLandmark.id;
                  return (
                    <g
                      key={item.id}
                      onClick={() => setActiveId(item.id)}
                      onMouseEnter={() => setActiveId(item.id)}
                      className="cursor-pointer"
                      style={{ opacity: isVisible ? 1 : 0.2 }}
                    >
                      {isActive && (
                        <circle
                          cx={item.x}
                          cy={item.y}
                          r="16"
                          fill="#38bdf8"
                          fillOpacity="0.2"
                        />
                      )}
                      <circle
                        cx={item.x}
                        cy={item.y}
                        r={isActive ? 7 : 5}
                        fill={isActive ? "#38bdf8" : "#2563eb"}
                        stroke="#080d1a"
                        strokeWidth="2"
                      />
                      <text
                        x={item.x}
                        y={item.y - 13}
                        textAnchor="middle"
                        fontSize={isActive ? "10.5" : "9.5"}
                        fontWeight={isActive ? "700" : "500"}
                        fill={isActive ? "#ffffff" : "#cbd5e1"}
                      >
                        {item.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active Landmark Live HUD Strip */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-3 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#2563eb]/25 text-[#38bdf8]">
                  {activeLandmark.category === "Coast" ? (
                    <Waves className="h-4 w-4" aria-hidden="true" />
                  ) : activeLandmark.id === "rail" || activeLandmark.id === "bullet" ? (
                    <Train className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Car className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <strong className="block text-sm font-semibold text-white">
                    {activeLandmark.name}
                  </strong>
                  <span className="text-xs text-slate-400">{activeLandmark.summary}</span>
                </div>
              </div>
              <div className="font-mono-tech text-right">
                <strong className="block text-sm font-bold text-[#38bdf8]">
                  {activeLandmark.time}
                </strong>
                <span className="text-[11px] text-slate-400">{activeLandmark.distance}</span>
              </div>
            </div>
          </div>

          {/* RIGHT: Clean Porcelain Destination Directory */}
          <div className="flex flex-col justify-between gap-6 p-7 sm:p-9">
            <div>
              <div className="mb-5 flex items-center justify-between">
                <span className="font-mono-tech inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2563eb]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Palghar Connectivity
                </span>
                <span className="font-mono-tech text-[11px] text-[#64748b]">
                  DRIVE TIMES
                </span>
              </div>

              <div className="divide-y divide-[#0b1222]/10">
                {visibleLandmarks.map((item) => {
                  const active = item.id === activeLandmark.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      onMouseEnter={() => setActiveId(item.id)}
                      className={`group flex w-full items-center justify-between gap-4 py-4 text-left transition-all ${
                        active ? "pl-2" : "hover:pl-1.5"
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full transition-transform ${
                            active
                              ? "scale-125 bg-[#2563eb] shadow-[0_0_10px_rgba(37,99,235,0.5)]"
                              : "bg-slate-300 group-hover:bg-[#2563eb]"
                          }`}
                        />
                        <div>
                          <strong
                            className={`block text-base font-semibold transition-colors ${
                              active ? "text-[#2563eb]" : "text-[#0b1222]"
                            }`}
                          >
                            {item.name}
                          </strong>
                          <span className="font-mono-tech text-[11px] text-[#64748b]">
                            {item.distance} · {item.ring}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`font-mono-tech flex-none rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? "bg-[#0b1222] text-white"
                            : "bg-[#f4f6fb] text-[#475569] group-hover:bg-[#eff6ff] group-hover:text-[#2563eb]"
                        }`}
                      >
                        {item.time}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#2563eb]/20 bg-[#eff6ff] px-5 py-4">
              <div>
                <span className="font-mono-tech block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#2563eb]">
                  Strategic Growth Belt
                </span>
                <strong className="mt-0.5 block text-sm font-semibold text-[#0b1222]">
                  Mumbai–Ahmedabad High-Speed Rail Corridor
                </strong>
              </div>
              <Navigation className="h-5 w-5 flex-none text-[#2563eb]" aria-hidden="true" />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
