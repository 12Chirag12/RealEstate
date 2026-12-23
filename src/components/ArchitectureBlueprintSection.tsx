"use client";

import { motion } from "framer-motion";

const CHAPTERS = [
  {
    numeral: "I.",
    heading: "Corner Geometry & Daylight",
    body: "Each of the 48 residences across twelve floors claims an independent quadrant of Tower A—ranging from 756 to 795 sq.ft of carpet space—with zero shared living-room walls and wrap-around sun decks tuned to coastal sea breezes.",
  },
  {
    numeral: "II.",
    heading: "Honed Travertine & Burma Teak",
    body: "Finished in matte alabaster stone, vertical kiln-cured teak louvers, and double-tempered Low-E acoustic glass, the facade tempers tropical glare while framing a 20.8-metre lap pool and 68% landscaped botanical podium below.",
  },
  {
    numeral: "III.",
    heading: "Elevated Coastal Connectivity",
    body: "Crowned at 41.9 metres by an open-air rooftop timber pergola and positioned six minutes from Palghar Railway Hub and nine minutes from the coastal highway, Aranya pairs serene horizon living with direct corridor access.",
  },
];

export function ArchitectureBlueprintSection() {
  return (
    <section
      id="architecture"
      className="relative px-4 py-24 sm:px-8 sm:py-36"
    >
      <div className="mx-auto max-w-[1320px]">
        {/* Editorial Section Marker */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="font-mono-tech mb-8 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#2563eb]"
        >
          <span>01</span>
          <span className="h-px w-10 bg-[#2563eb]/45" aria-hidden="true" />
          <span>The Architectural Narrative</span>
        </motion.div>

        {/* Monumental Typographic Headline */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-5xl text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-[#0b1222] sm:text-5xl lg:text-[62px]"
        >
          Forty-eight corner sanctuaries,{" "}
          <span className="font-serif-display bg-gradient-to-r from-[#2563eb] via-[#0284c7] to-[#06b6d4] bg-clip-text font-normal italic text-transparent">
            suspended between coastal breeze
          </span>{" "}
          and quiet green horizons.
        </motion.h2>

        {/* Animated Hairline Divider */}
        <motion.div
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="my-12 h-px origin-left bg-gradient-to-r from-[#0b1222]/25 via-[#2563eb]/35 to-transparent sm:my-16"
          aria-hidden="true"
        />

        {/* Box-Free Editorial Columns */}
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          {/* Left: Pull-Quote Typography */}
          <motion.blockquote
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="border-l-2 border-[#2563eb] pl-6 lg:sticky lg:top-28 lg:self-start"
          >
            <p className="font-serif-display text-3xl leading-[1.2] text-[#0b1222] sm:text-4xl">
              &ldquo;Four homes per level. Zero shared living walls. Every balcony opens directly to open sky, botanical canopy, and salt air.&rdquo;
            </p>
            <footer className="font-mono-tech mt-6 text-xs font-medium uppercase tracking-[0.16em] text-[#64748b]">
              Tower A · Palghar, Maharashtra
            </footer>
          </motion.blockquote>

          {/* Right: Flowing Editorial Text Chapters */}
          <div className="grid gap-10">
            {CHAPTERS.map((chapter, idx) => (
              <motion.article
                key={chapter.numeral}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{
                  duration: 0.55,
                  delay: idx * 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group border-b border-[#0b1222]/10 pb-9 last:border-b-0 last:pb-0"
              >
                <div className="flex items-baseline gap-4 sm:gap-6">
                  <span className="font-serif-display text-3xl italic text-[#2563eb] transition-transform duration-300 group-hover:translate-x-1 sm:text-4xl">
                    {chapter.numeral}
                  </span>
                  <div>
                    <h3 className="text-xl font-semibold tracking-tight text-[#0b1222] sm:text-2xl">
                      {chapter.heading}
                    </h3>
                    <p className="mt-3 text-[15px] leading-[1.75] text-[#475569] sm:text-base">
                      {chapter.body}
                    </p>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        </div>

        {/* Closing Typographic Ribbon */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.6 }}
          className="font-mono-tech mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-[#0b1222]/12 pt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748b]"
        >
          <span>Palghar · Maharashtra</span>
          <span className="text-[#2563eb]">12 Residential Levels</span>
          <span>48 Corner 2 BHK Suites</span>
          <span>100% Vastu Oriented</span>
        </motion.div>
      </div>
    </section>
  );
}
