"use client";

import { ArrowUpRight, Menu, X } from "lucide-react";
import { useState } from "react";
import { COMMERCIAL_PROPERTY } from "@/data/propertyConfig";

interface SiteHeaderProps {
  onLaunchPitch: () => void;
  onBook: () => void;
}

const NAV_LINKS = [
  { href: "#spatial-twin", label: "Explore" },
  { href: "#architecture", label: "Architecture" },
  { href: "#location", label: "Location" },
  { href: "#amenities", label: "Amenities" },
];

export function SiteHeader({ onLaunchPitch, onBook }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="aranya-header">
      <div className="aranya-header-inner">
        <a href="#spatial-twin" className="aranya-brand" aria-label={`${COMMERCIAL_PROPERTY.name} home`}>
          <svg viewBox="0 0 46 52" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M2 48 22 3 43 48H2ZM10 48 22 20 35 48M17 48l5-12 6 12M22 3v33M22 48l20-12 21 12" />
          </svg>
          <span>
            {COMMERCIAL_PROPERTY.name.split(" ")[0]}{" "}
            <small>{COMMERCIAL_PROPERTY.brandTagline}</small>
          </span>
        </a>

        <nav id="aranya-primary-nav" aria-label="Primary" data-open={menuOpen}>
          {NAV_LINKS.map((item) => (
            <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onLaunchPitch();
            }}
          >
            Presentation
          </button>
        </nav>

        <div className="aranya-header-actions">
          <button type="button" className="aranya-header-book" onClick={onBook}>
            Book a visit <ArrowUpRight size={15} />
          </button>
          <button
            type="button"
            className="aranya-header-menu"
            aria-expanded={menuOpen}
            aria-controls="aranya-primary-nav"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
    </header>
  );
}
