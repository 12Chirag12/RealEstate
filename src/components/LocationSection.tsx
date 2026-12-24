"use client";

import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { ArrowUpRight, Car, Compass, MapPin, Navigation, Train, Waves } from "lucide-react";
import { useState } from "react";
import { ARANYA_COORDS, type MapLandmark } from "@/components/PalgharLeafletMap";

const PalgharGoogleMap = dynamic(
  () => import("@/components/PalgharGoogleMap"),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full min-h-[430px] w-full place-items-center bg-[#f8fafc] text-xs font-medium text-slate-400 sm:min-h-[500px]">
        Loading Google Map...
      </div>
    ),
  }
);

const PalgharLeafletMap = dynamic(
  () => import("@/components/PalgharLeafletMap"),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full min-h-[430px] w-full place-items-center bg-[#f8fafc] text-xs font-medium text-slate-400 sm:min-h-[500px]">
        Loading Palghar map...
      </div>
    ),
  }
);

const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";
const GOOGLE_MAPS_MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() || "DEMO_MAP_ID";

const LANDMARKS: readonly MapLandmark[] = [
  {
    id: "civic",
    name: "Civic & School Hub",
    category: "Essentials",
    time: "5 min",
    distance: "1.4 km",
    summary: "Leading ICSE/CBSE schools, clinics, and Palghar civic center.",
    lat: 19.6942,
    lng: 72.758,
    ring: "Palghar West",
  },
  {
    id: "rail",
    name: "Palghar Railway Station",
    category: "Transit",
    time: "6 min",
    distance: "2.1 km",
    summary: "Direct Western Railway corridor linking into Mumbai suburban & express lines.",
    lat: 19.6986,
    lng: 72.7717,
    ring: "Western Line",
  },
  {
    id: "highway",
    name: "Coastal Highway Access",
    category: "Transit",
    time: "9 min",
    distance: "4.6 km",
    summary: "Fast arterial link to NH-48, Boisar, and MMR North business hubs.",
    lat: 19.706,
    lng: 72.792,
    ring: "Arterial Link",
  },
  {
    id: "bullet",
    name: "High-Speed Rail Corridor",
    category: "Transit",
    time: "11 min",
    distance: "5.8 km",
    summary: "Mumbai–Ahmedabad High-Speed Rail growth node driving regional appreciation.",
    lat: 19.7265,
    lng: 72.785,
    ring: "Growth Zone",
  },
  {
    id: "kelva",
    name: "Kelva Beachfront",
    category: "Coast",
    time: "16 min",
    distance: "9.8 km",
    summary: "Unspoiled Arabian Sea shoreline, casuarina groves, and weekend promenade.",
    lat: 19.6122,
    lng: 72.7322,
    ring: "Coastline",
  },
];

const CATEGORIES = ["All", "Transit", "Essentials", "Coast"] as const;

export function LocationSection() {
  const [activeId, setActiveId] = useState<string>("rail");
  const [filter, setFilter] = useState<(typeof CATEGORIES)[number]>("All");
  const [liveRoute, setLiveRoute] = useState<{ distanceText: string; timeText: string } | null>(
    null
  );

  const visibleLandmarks =
    filter === "All"
      ? LANDMARKS
      : LANDMARKS.filter((l) => l.category === filter);

  const activeLandmark =
    LANDMARKS.find((l) => l.id === activeId) ?? visibleLandmarks[0] ?? LANDMARKS[0];

  const gmapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${ARANYA_COORDS[0]},${ARANYA_COORDS[1]}&destination=${activeLandmark.lat},${activeLandmark.lng}&travelmode=driving`;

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

        {/* Clean White Map + Interactive Destination Directory */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="grid overflow-hidden rounded-[32px] border border-[#0b1222]/12 bg-white shadow-[0_30px_80px_rgba(11,18,34,0.08)] lg:grid-cols-[1.18fr_0.82fr]"
        >
          {/* LEFT: Actual White-Background Geographic Map with Live Pathway */}
          <div className="relative overflow-hidden border-b border-[#0b1222]/10 bg-[#f8fafc] lg:border-b-0 lg:border-r">
            {GOOGLE_MAPS_API_KEY ? (
              <PalgharGoogleMap
                apiKey={GOOGLE_MAPS_API_KEY}
                mapId={GOOGLE_MAPS_MAP_ID}
                landmarks={LANDMARKS}
                activeId={activeLandmark.id}
                onSelect={setActiveId}
                onRouteInfo={setLiveRoute}
              />
            ) : (
              <PalgharLeafletMap
                landmarks={LANDMARKS}
                activeId={activeLandmark.id}
                onSelect={setActiveId}
                onRouteInfo={setLiveRoute}
              />
            )}

            {/* Floating Top-Left Coordinate Pill */}
            <div className="font-mono-tech pointer-events-none absolute left-4 top-4 z-[500] inline-flex items-center gap-2 rounded-full border border-[#0b1222]/12 bg-white/95 px-3.5 py-1.5 text-[11px] font-semibold text-[#0b1222] shadow-md backdrop-blur-md">
              <Compass className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
              <span>19.6967° N · 72.7654° E · Palghar</span>
            </div>

            {/* Floating Bottom Route HUD */}
            <div className="absolute bottom-4 left-4 right-4 z-[500] flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0b1222]/12 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[#eff6ff] text-[#2563eb]">
                  {activeLandmark.category === "Coast" ? (
                    <Waves className="h-4 w-4" aria-hidden="true" />
                  ) : activeLandmark.id === "rail" || activeLandmark.id === "bullet" ? (
                    <Train className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Car className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <strong className="block text-sm font-semibold text-[#0b1222]">
                    Route to {activeLandmark.name}
                  </strong>
                  <span className="text-xs text-[#475569]">{activeLandmark.summary}</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="font-mono-tech text-right">
                  <strong className="block text-sm font-bold text-[#2563eb]">
                    {liveRoute?.timeText ?? activeLandmark.time}
                  </strong>
                  <span className="text-[11px] text-[#64748b]">
                    {liveRoute?.distanceText ?? activeLandmark.distance}
                  </span>
                </div>

                <a
                  href={gmapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1 rounded-full bg-[#0b1222] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#2563eb]"
                >
                  <span>Directions</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {/* RIGHT: Clean Destination Directory */}
          <div className="flex flex-col justify-between gap-6 p-7 sm:p-9">
            <div>
              <div className="mb-5 flex items-center justify-between">
                <span className="font-mono-tech inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2563eb]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Click Any Destination
                </span>
                <span className="font-mono-tech text-[11px] text-[#64748b]">
                  LIVE PATHWAY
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
