"use client";

import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

const LIFESTYLE_ENTRIES = [
  {
    index: "01",
    title: "20.8m Horizon Lap Pool",
    meta: "Podium East · Burma Teak Deck",
    description:
      "An Olympic-proportioned lap pool framed by honed travertine coping, submerged loungers, and shaded coastal cabanas designed for quiet morning laps and evening unwinding.",
  },
  {
    index: "02",
    title: "Botanical Podium Gardens",
    meta: "68% Open Site · Vehicle-Free",
    description:
      "Native coastal palm groves, reflexology stone trails, and shaded reading alcoves wrapping the entire podium—keeping ground-level circulation calm and completely pedestrian.",
  },
  {
    index: "03",
    title: "Rooftop Sky Pergola",
    meta: "Elevation +41.9m · Floor 13 Terrace",
    description:
      "A sculpted Burma teak pergola crowning Tower A above Floor 12, reserved for sunset gatherings, open-air yoga, stargazing, and unobstructed Arabian Sea breezes.",
  },
  {
    index: "04",
    title: "Private Dual-Lift Foyer",
    meta: "4 Suites / Level · Zero Shared Walls",
    description:
      "Two high-speed elevators opening onto a hushed, sunlit gallery shared by just four corner residences—ensuring acoustic separation, privacy, and effortless daily access.",
  },
];

export function AmenitiesGallery() {
  return (
    <section id="amenities" className="px-4 py-24 sm:px-8 sm:py-32">
      <div className="mx-auto max-w-[1320px]">
        {/* Section Header */}
        <div className="mb-14 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.45 }}
              className="font-mono-tech mb-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#2563eb]"
            >
              <span>03</span>
              <span className="h-px w-10 bg-[#2563eb]/45" aria-hidden="true" />
              <span>Curated Lifestyle</span>
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-2xl text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-[#0b1222] sm:text-5xl lg:text-[54px]"
            >
              Spaces crafted for{" "}
              <span className="font-serif-display bg-gradient-to-r from-[#2563eb] via-[#0284c7] to-[#06b6d4] bg-clip-text font-normal italic text-transparent">
                unhurried living
              </span>
            </motion.h2>
          </div>

          <a
            href="#spatial-twin"
            className="font-mono-tech inline-flex items-center gap-1.5 self-start text-xs font-semibold uppercase tracking-[0.16em] text-[#2563eb] hover:underline lg:self-auto"
          >
            <span>Inspect Podium &amp; Roof in 3D</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Pure Editorial Typography List (Zero Cards / Zero Boxes) */}
        <div className="border-t border-[#0b1222]/15">
          {LIFESTYLE_ENTRIES.map((entry, idx) => (
            <motion.article
              key={entry.index}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{
                duration: 0.5,
                delay: idx * 0.08,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="group grid gap-4 border-b border-[#0b1222]/12 py-9 transition-colors sm:py-11 lg:grid-cols-[0.22fr_0.95fr_1.35fr] lg:items-baseline lg:gap-10"
            >
              <span className="font-serif-display text-3xl italic text-[#2563eb] transition-transform duration-300 group-hover:translate-x-1.5 sm:text-4xl">
                {entry.index}
              </span>

              <div>
                <h3 className="text-2xl font-semibold tracking-tight text-[#0b1222] transition-colors group-hover:text-[#2563eb] sm:text-[26px]">
                  {entry.title}
                </h3>
                <span className="font-mono-tech mt-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748b]">
                  {entry.meta}
                </span>
              </div>

              <p className="text-[15px] leading-[1.78] text-[#475569] sm:text-base">
                {entry.description}
              </p>
            </motion.article>
          ))}
        </div>

        {/* Minimal Typographic Spec Footer */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.55 }}
          className="font-mono-tech mt-10 flex flex-wrap items-center justify-between gap-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748b]"
        >
          <span>Vehicle-Free Podium</span>
          <span className="text-[#2563eb]">EV-Ready Stilt &amp; Podium Bays</span>
          <span>24/7 Biometric &amp; CCTV Security</span>
          <span>Rainwater Harvesting</span>
        </motion.div>
      </div>
    </section>
  );
}
