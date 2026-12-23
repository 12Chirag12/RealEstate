"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Menu, Play, X } from "lucide-react";

interface SiteHeaderProps {
  onLaunchPitch: () => void;
}

const NAV_LINKS = [
  { href: "#spatial-twin", label: "3D Tower" },
  { href: "#architecture", label: "Vision" },
  { href: "#telemetry", label: "Telemetry" },
  { href: "#amenities", label: "Amenities" },
  { href: "#book-demo", label: "Private Tour" },
];

export function SiteHeader({ onLaunchPitch }: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <motion.header
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed inset-x-0 top-0 z-40 border-b transition-all duration-300 ${
        scrolled
          ? "h-16 border-[#0b1222]/10 bg-white/90 shadow-[0_12px_34px_rgba(11,18,34,0.07)] backdrop-blur-xl"
          : "h-[74px] border-transparent bg-gradient-to-b from-white/80 via-white/45 to-transparent backdrop-blur-[6px]"
      }`}
    >
      <div className="mx-auto flex h-full w-[min(1380px,100%-32px)] items-center justify-between gap-4 sm:w-[min(1380px,100%-64px)]">
        <a
          href="#spatial-twin"
          className="flex min-h-[44px] items-center gap-3"
          aria-label="Aranya Residences Spatial Twin Home"
        >
          <svg
            className="h-9 w-8 text-[#0b1222]"
            viewBox="0 0 46 52"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="miter"
            strokeLinecap="butt"
            aria-hidden="true"
          >
            <path d="M2 48 22 3 43 48H2ZM10 48 22 20 35 48M17 48l5-12 6 12M22 3v33M2 48l20-12 21 12" />
          </svg>
          <div className="flex flex-col">
            <span className="font-serif-display text-[26px] leading-[0.95] tracking-tight text-[#0b1222]">
              Aranya
            </span>
            <span className="font-mono-tech mt-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#2563eb]">
              Spatial 3D
            </span>
          </div>
        </a>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="inline-flex min-h-[40px] items-center rounded-full px-3.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#2563eb]/8 hover:text-[#0b1222]"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onLaunchPitch}
            className="btn-shiny inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#0b1222] px-4 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(11,18,34,0.22)] transition-all hover:bg-[#1e293b] active:scale-[0.97]"
          >
            <Play className="h-3.5 w-3.5 fill-current text-[#38bdf8]" aria-hidden="true" />
            <span>Client Pitch</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label="Toggle navigation menu"
            className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border border-[#0b1222]/15 bg-white text-[#0b1222] lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className="border-b border-[#0b1222]/12 bg-white px-5 py-4 shadow-lg lg:hidden"
        >
          <ul className="grid gap-1">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0b1222] hover:bg-[#f4f6fb]"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </motion.header>
  );
}
