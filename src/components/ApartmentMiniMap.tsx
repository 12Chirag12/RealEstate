"use client";

import { useId } from "react";
import { bathroomWallSegments, SUITE_ROOMS, unitSigns } from "@/lib/apartmentWalkthroughData";

interface ApartmentMiniMapProps {
  unit: number;
  floor: number;
  playerLx: number;
  playerLz: number;
  yawRad: number;
  activeRoomId: string;
  onSelectRoom: (roomId: string) => void;
}

const WING_LABELS: Record<number, string> = {
  1: "SW",
  2: "SE",
  3: "NE",
  4: "NW",
};

// Explicit non-overlapping label anchor positions in canonical SVG space
const ROOM_LABEL_POS: Record<string, { x: number; y: number }> = {
  foyer: { x: 6.55, y: 4.1 },
  kitchen: { x: 3.55, y: 0.92 },
  living: { x: 5.2, y: 5.35 },
  primary: { x: 9.8, y: 5.35 },
  guest: { x: 9.8, y: 1.28 },
  bathroom: { x: 6.58, y: 0.95 },
  balcony: { x: 6.7, y: 9.65 },
};

/**
 * Sleek frosted obsidian blueprint radar displaying the 2 BHK suite layout,
 * clickable room teleport nodes, and real-time player position + vision cone.
 */
export function ApartmentMiniMap({
  unit,
  floor,
  playerLx,
  playerLz,
  yawRad,
  activeRoomId,
  onSelectRoom,
}: ApartmentMiniMapProps) {
  const coneId = useId();
  const { sx, sz } = unitSigns(unit);
  const dirLx = -Math.sin(yawRad) * sx;
  const dirLz = -Math.cos(yawRad) * sz;
  const angleDeg = (Math.atan2(dirLz, dirLx) * 180) / Math.PI;

  return (
    <div
      className="hud-glass-dark pointer-events-auto w-full max-w-[225px] rounded-none p-3 text-white"
      aria-label="Interactive apartment floor plan mini-map"
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#d1a573] " />
          <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-white">
            Flat {floor * 100 + unit}
          </span>
          <span className="font-mono-tech rounded bg-white/12 px-1.5 py-0.5 text-[9px] font-semibold text-[#d1a573]">
            {WING_LABELS[unit] ?? "SW"}
          </span>
        </div>
        <span className="font-mono-tech text-[9px] uppercase tracking-wider text-slate-400">
          Floor plan
        </span>
      </div>

      <svg
        viewBox="1.15 -0.15 11.3 10.65"
        className="w-full overflow-visible rounded-xl border border-white/10 bg-[#24271f]"
      >
        <defs>
          <radialGradient id={coneId} cx="0%" cy="50%" r="100%">
            <stop offset="0%" stopColor="#d1a573" stopOpacity="0.58" />
            <stop offset="65%" stopColor="#a5774c" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#a5774c" stopOpacity="0.0" />
          </radialGradient>
        </defs>

        {/* Suite Floor Base */}
        <rect
          x="1.54"
          y="0.08"
          width="10.44"
          height="8.38"
          rx="0.12"
          fill="rgba(255,255,255,0.035)"
          stroke="rgba(148,163,184,0.35)"
          strokeWidth="0.08"
        />

        {/* Balcony */}
        <rect
          x="1.54"
          y="8.46"
          width="10.44"
          height="1.6"
          fill="rgba(209,165,115,0.08)"
          stroke="rgba(209,165,115,0.45)"
          strokeWidth="0.08"
          strokeDasharray="0.22 0.14"
        />

        {/* Furniture Blueprint Silhouettes */}
        <g fill="rgba(148,163,184,0.18)">
          <rect x="2.75" y="5.0" width="1.08" height="3.0" rx="0.12" />
          <circle cx="5.27" cy="6.44" r="0.6" />
          <rect x="2.75" y="2.4" width="1.35" height="0.82" rx="0.1" />
          <rect x="9.45" y="5.5" width="2.35" height="1.95" rx="0.14" />
          <rect x="9.45" y="1.12" width="2.35" height="1.95" rx="0.14" />
          <rect x="1.7" y="0.2" width="3.2" height="0.65" rx="0.06" />
        </g>

        {/* Architectural Walls */}
        <g stroke="#e2e8f0" strokeWidth="0.14" strokeLinecap="round">
          <line x1="1.54" y1="0.08" x2="11.98" y2="0.08" />
          <line x1="11.98" y1="0.08" x2="11.98" y2="8.46" />
          <line x1="1.54" y1="0.08" x2="1.54" y2="1.05" />
          <line x1="1.54" y1="2.15" x2="1.54" y2="8.46" />
          <line x1="1.54" y1="4.29" x2="2.35" y2="4.29" />
          <line x1="4.15" y1="4.29" x2="5.45" y2="4.29" />
          <line x1="7.45" y1="4.29" x2="11.98" y2="4.29" />
          <line x1="8.06" y1="0.08" x2="8.06" y2="2.6" />
          <line x1="8.06" y1="3.95" x2="8.06" y2="4.65" />
          <line x1="8.06" y1="6.0" x2="8.06" y2="8.46" />
          <line x1="5.04" y1="0.08" x2="5.04" y2="2.9" />
          {bathroomWallSegments(unit).map(([start, end]) => <line key={start} x1={start} x2={end} y1="2.66" y2="2.66" />)}
          <line x1="1.54" y1="8.46" x2="4.55" y2="8.46" stroke="#d1a573" />
          <line x1="6.95" y1="8.46" x2="11.98" y2="8.46" stroke="#d1a573" />
        </g>

        {/* Non-overlapping Room Teleport Nodes */}
        {SUITE_ROOMS.map((room) => {
          const isActive = room.id === activeRoomId;
          const lbl = ROOM_LABEL_POS[room.id] ?? {
            x: room.waypoint.lx,
            y: room.waypoint.lz - 0.56,
          };
          return (
            <g
              key={room.id}
              role="button"
              tabIndex={0}
              aria-label={`Go to ${room.name}`}
              aria-current={isActive ? "location" : undefined}
              onClick={() => onSelectRoom(room.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectRoom(room.id);
                }
              }}
              className="cursor-pointer"
            >
              <circle cx={room.waypoint.lx} cy={room.waypoint.lz} r={0.75} fill="transparent" />
              {isActive && (
                <circle
                  cx={room.waypoint.lx}
                  cy={room.waypoint.lz}
                  r={0.58}
                  fill="rgba(209,165,115,0.22)"
                />
              )}
              <circle
                cx={room.waypoint.lx}
                cy={room.waypoint.lz}
                r={isActive ? 0.34 : 0.25}
                fill={isActive ? "#d1a573" : "#4f5144"}
                stroke={isActive ? "#ffffff" : "#94a3b8"}
                strokeWidth="0.08"
              />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                fontSize="0.52"
                fontWeight="700"
                fill={isActive ? "#d1a573" : "#cbd5e1"}
                style={{ pointerEvents: "none", fontFamily: "ui-monospace, monospace" }}
              >
                {room.shortName}
              </text>
            </g>
          );
        })}

        {/* Live Player Vision Cone & Beacon */}
        <g transform={`translate(${playerLx.toFixed(2)}, ${playerLz.toFixed(2)}) rotate(${angleDeg.toFixed(1)})`}>
          <path d="M 0 0 L 2.5 -1.25 A 2.7 2.7 0 0 1 2.5 1.25 Z" fill={`url(#${coneId})`} />
          <circle cx="0" cy="0" r="0.33" fill="#ffffff" stroke="#0b1222" strokeWidth="0.1" />
          <polygon points="0.5,0 0.14,-0.15 0.14,0.15" fill="#d1a573" />
        </g>
      </svg>

      <div className="mt-2 flex items-center justify-between text-[9.5px] text-slate-400">
        <span>Select a room</span>
      </div>
    </div>
  );
}
