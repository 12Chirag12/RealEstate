"use client";

import { motion } from "framer-motion";
import { Compass, MapPin, Trees } from "lucide-react";
import type { SolarPresetKey } from "@/data/residences";
import { SUN_PRESETS } from "@/lib/aranyaEngine";
import { Tilt3DCard } from "@/components/Tilt3DCard";

interface TelemetryBentoProps {
  sunPreset: SolarPresetKey;
  onSunPresetChange: (preset: SolarPresetKey) => void;
}

const SUN_ARC_T: Record<SolarPresetKey, number> = {
  morning: 0.18,
  noon: 0.48,
  golden: 0.78,
  dusk: 0.91,
};

const MASTERPLAN_BARS = [
  { label: "Open Landscaped Podium", value: "68%", pct: 68 },
  { label: "Olympic-Tone Lap Pool", value: "20.8 m", pct: 82 },
  { label: "Floor-to-Floor Clear Height", value: "3.14 m", pct: 76 },
  { label: "Corner Cross-Ventilation", value: "100%", pct: 100 },
];

const TRANSIT_NODES = [
  { place: "Civic & School Hub", time: "5 min", dist: "1.4 km" },
  { place: "Palghar Railway Station", time: "6 min", dist: "2.1 km" },
  { place: "Coastal Highway Access", time: "9 min", dist: "4.6 km" },
  { place: "Kelva Beachfront", time: "16 min", dist: "9.8 km" },
];

export function TelemetryBento({ sunPreset, onSunPresetChange }: TelemetryBentoProps) {
  const preset = SUN_PRESETS[sunPreset];
  const t = SUN_ARC_T[sunPreset];
  const angle = Math.PI * (1 - t);
  const cx = 140 + Math.cos(angle) * 100;
  const cy = 122 - Math.sin(angle) * 86;
  const azDeg = Math.round((preset.a * 180) / Math.PI);
  const elDeg = Math.round((preset.e * 180) / Math.PI);

  return (
    <section
      id="telemetry"
      className="relative overflow-hidden bg-[#090e1c] px-4 py-20 text-white sm:px-8 sm:py-28"
    >
      {/* Subtle 3D Spatial Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-0 h-[420px] w-[420px] rounded-full bg-[#2563eb]/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 bottom-0 h-[420px] w-[420px] rounded-full bg-[#06b6d4]/15 blur-[130px]"
      />

      <div className="relative z-10 mx-auto max-w-[1380px]">
        <div className="mb-12 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="font-mono-tech mb-3 flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#38bdf8]">
              <span>02</span>
              <span className="h-px w-6 bg-[#38bdf8]/40" aria-hidden="true" />
              <span>Spatial &amp; Microclimate Telemetry</span>
            </div>
            <h2 className="max-w-xl text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[46px] lg:leading-[1.06]">
              Biophilic geometry calibrated for{" "}
              <span className="font-serif-display bg-gradient-to-r from-[#38bdf8] to-[#818cf8] bg-clip-text font-normal italic text-transparent">
                coastal daylight
              </span>
            </h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-slate-300">
            Every floor plate pivots around a central dual-lift core with four independent corner suites—maximizing breeze vectors and natural light.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          {/* Interactive Solar Dial Card */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <Tilt3DCard
              glowColor="rgba(56, 189, 248, 0.2)"
              className="spatial-card-dark group flex h-full flex-col gap-4 rounded-[28px] border border-white/10 p-7"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
                  Live Solar Dial
                </span>
                <span className="font-mono-tech text-[#38bdf8]">{preset.label}</span>
              </div>

              <svg
                viewBox="0 0 280 142"
                className="max-h-[155px] w-full"
                role="img"
                aria-label={`Solar path arc showing ${preset.label}`}
              >
                <line
                  x1="24"
                  y1="122"
                  x2="256"
                  y2="122"
                  stroke="#94a3b8"
                  strokeOpacity="0.24"
                  strokeDasharray="4 4"
                />
                <motion.path
                  d="M 40 122 A 100 86 0 0 1 240 122"
                  stroke="#38bdf8"
                  strokeWidth="2"
                  strokeOpacity="0.6"
                  fill="none"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.1, ease: "easeOut" }}
                />
                <motion.circle
                  animate={{ cx, cy, scale: [1, 1.4, 1], opacity: [0.4, 0.14, 0.4] }}
                  transition={{
                    cx: { type: "spring", stiffness: 180, damping: 24 },
                    cy: { type: "spring", stiffness: 180, damping: 24 },
                    scale: { repeat: Infinity, duration: 2.8, ease: "easeInOut" },
                    opacity: { repeat: Infinity, duration: 2.8, ease: "easeInOut" },
                  }}
                  r="17"
                  fill="#38bdf8"
                />
                <motion.circle
                  animate={{ cx, cy }}
                  transition={{ type: "spring", stiffness: 180, damping: 24 }}
                  r="9"
                  fill="#38bdf8"
                  stroke="#090e1c"
                  strokeWidth="2.5"
                />
                <text x="32" y="137" fontSize="10" fill="#94a3b8">
                  EAST
                </text>
                <text x="140" y="137" fontSize="10" fill="#94a3b8" textAnchor="middle">
                  TOWER A
                </text>
                <text x="248" y="137" fontSize="10" fill="#94a3b8" textAnchor="end">
                  WEST
                </text>
              </svg>

              <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-1">
                {(Object.keys(SUN_PRESETS) as SolarPresetKey[]).map((key) => {
                  const active = sunPreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onSunPresetChange(key)}
                      className={`rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? "bg-[#2563eb] text-white shadow-xs"
                          : "text-slate-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {SUN_PRESETS[key].shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="mt-auto grid grid-cols-2 gap-3 border-t border-white/10 pt-3.5 text-sm">
                <div>
                  <span className="block text-xs text-slate-400">Azimuth Angle</span>
                  <strong className="font-mono-tech text-[#38bdf8]">{azDeg}°</strong>
                </div>
                <div>
                  <span className="block text-xs text-slate-400">Solar Elevation</span>
                  <strong className="font-mono-tech text-[#38bdf8]">{elDeg}°</strong>
                </div>
              </div>
            </Tilt3DCard>
          </motion.div>

          {/* Animated Masterplan Spatial Ratios */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            <Tilt3DCard
              glowColor="rgba(99, 102, 241, 0.2)"
              className="spatial-card-dark group flex h-full flex-col gap-5 rounded-[28px] border border-white/10 p-7"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Trees className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
                  Masterplan Metrics
                </span>
                <span className="font-mono-tech text-[#38bdf8]">Site A-01</span>
              </div>

              <div className="grid gap-4">
                {MASTERPLAN_BARS.map((bar, i) => (
                  <div key={bar.label}>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="text-slate-300">{bar.label}</span>
                      <strong className="font-mono-tech text-[#38bdf8]">{bar.value}</strong>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={{ width: 0 }}
                        whileInView={{ width: `${bar.pct}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.75, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full bg-gradient-to-r from-[#2563eb] to-[#06b6d4]"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="font-mono-tech mt-auto rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs text-slate-300">
                Rooftop Sky Pergola Elevation:{" "}
                <strong className="text-white">+41.9 m</strong>
              </div>
            </Tilt3DCard>
          </motion.div>

          {/* Transit Corridor Timeline */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <Tilt3DCard
              glowColor="rgba(6, 182, 212, 0.2)"
              className="spatial-card-dark group flex h-full flex-col gap-5 rounded-[28px] border border-white/10 p-7"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
                  Palghar Corridor
                </span>
                <span className="font-mono-tech text-[#38bdf8]">MMR North</span>
              </div>

              <div className="relative grid gap-4 pl-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-white/20">
                {TRANSIT_NODES.map((node, idx) => (
                  <div key={node.place} className="relative flex items-center justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-5 h-3.5 w-3.5 rounded-full border-2 border-[#090e1c] ${
                        idx === 1 ? "bg-[#06b6d4] shadow-[0_0_10px_#06b6d4]" : "bg-[#2563eb]"
                      }`}
                    />
                    <div>
                      <strong className="block text-sm font-semibold text-white">
                        {node.place}
                      </strong>
                      <span className="font-mono-tech text-[11px] text-slate-400">
                        {node.dist}
                      </span>
                    </div>
                    <span className="font-mono-tech rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-[#38bdf8]">
                      {node.time}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-auto flex items-center justify-between rounded-2xl border border-[#38bdf8]/25 bg-[#2563eb]/15 px-4 py-3 text-xs">
                <span className="font-medium text-[#38bdf8]">High-Speed Rail Corridor</span>
                <strong className="font-mono-tech text-white">Growth Zone</strong>
              </div>
            </Tilt3DCard>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
