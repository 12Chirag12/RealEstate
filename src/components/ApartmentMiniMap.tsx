"use client";

import { SUITE_ROOMS, unitSigns } from "@/lib/apartmentWalkthroughData";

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

/**
 * Interactive 3D-tilted architectural blueprint radar showing the corner 2 BHK floor plan,
 * live player position & viewing cone, wing compass indicator, and clickable room waypoints.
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
  const { sx, sz } = unitSigns(unit);
  // Forward look vector in Three.js world (-sin(yaw), -cos(yaw)) converted to canonical space
  const dirLx = -Math.sin(yawRad) * sx;
  const dirLz = -Math.cos(yawRad) * sz;
  const angleDeg = (Math.atan2(dirLz, dirLx) * 180) / Math.PI;

  return (
    <div
      className="hud-glass pointer-events-auto w-[248px] rounded-[22px] p-3.5 transition-transform duration-300 hover:[transform:perspective(950px)_rotateX(3deg)_rotateY(-3deg)] [transform:perspective(950px)_rotateX(7deg)_rotateY(-7deg)]"
      aria-label="Interactive apartment floor plan mini-map"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2563eb] shadow-[0_0_8px_#2563eb]" />
          <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.16em] text-[#0b1222]">
            Flat {floor * 100 + unit}
          </span>
          <span className="font-mono-tech rounded-md bg-[#eff6ff] px-1.5 py-0.5 text-[9px] font-bold text-[#2563eb]">
            {WING_LABELS[unit] ?? "SW"}
          </span>
        </div>
        <span className="font-mono-tech text-[9.5px] font-medium uppercase tracking-wider text-[#64748b]">
          Teleport Radar
        </span>
      </div>

      <svg
        viewBox="1.2 -0.15 11.25 10.65"
        className="w-full overflow-visible rounded-xl border border-[#0b1222]/10 bg-gradient-to-br from-white via-[#f8fafc] to-[#eef4ff] shadow-inner"
      >
        <defs>
          <radialGradient id="fov-cone-grad" cx="0%" cy="50%" r="100%">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.48" />
            <stop offset="65%" stopColor="#06b6d4" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
          </radialGradient>
        </defs>

        {/* Warm interior suite zone fill */}
        <rect
          x="1.54"
          y="0.08"
          width="10.44"
          height="8.38"
          rx="0.12"
          fill="#fffdf9"
          stroke="#cbd5e1"
          strokeWidth="0.08"
        />

        {/* Room subtle zone tints */}
        <rect x="1.6" y="4.35" width="6.4" height="4.05" fill="#f8fafc" opacity="0.7" />
        <rect x="8.12" y="4.35" width="3.8" height="4.05" fill="#f4f7fb" opacity="0.6" />
        <rect x="8.12" y="0.15" width="3.8" height="4.1" fill="#f4f7fb" opacity="0.6" />

        {/* Sky Balcony terrace */}
        <rect
          x="1.54"
          y="8.46"
          width="10.44"
          height="1.6"
          fill="#e8f3ff"
          stroke="#60a5fa"
          strokeWidth="0.08"
          strokeDasharray="0.22 0.14"
        />

        {/* Furniture silhouettes */}
        <g fill="#dbe4f0" opacity="0.88">
          <rect x="2.7" y="5.0" width="1.15" height="3.0" rx="0.12" />
          <circle cx="5.27" cy="6.44" r="0.62" />
          <rect x="2.75" y="2.4" width="1.35" height="0.82" rx="0.1" />
          <rect x="9.45" y="5.5" width="2.35" height="1.95" rx="0.14" />
          <rect x="9.45" y="1.12" width="2.35" height="1.95" rx="0.14" />
          <rect x="1.7" y="0.2" width="3.2" height="0.65" rx="0.06" fill="#cbd5e1" />
        </g>

        {/* Architectural walls with real doorway gaps */}
        <g stroke="#0b1222" strokeWidth="0.14" strokeLinecap="round">
          <line x1="1.54" y1="0.08" x2="11.98" y2="0.08" />
          <line x1="11.98" y1="0.08" x2="11.98" y2="8.46" />
          <line x1="1.54" y1="0.08" x2="1.54" y2="1.05" />
          <line x1="1.54" y1="2.15" x2="1.54" y2="8.46" />
          {/* Internal horizontal wall (lz=4.29) with 2 archways */}
          <line x1="1.54" y1="4.29" x2="2.35" y2="4.29" />
          <line x1="4.15" y1="4.29" x2="5.45" y2="4.29" />
          <line x1="7.45" y1="4.29" x2="11.98" y2="4.29" />
          {/* Bedroom vertical wall (lx=8.06) with 2 doors */}
          <line x1="8.06" y1="0.08" x2="8.06" y2="2.6" />
          <line x1="8.06" y1="3.95" x2="8.06" y2="4.65" />
          <line x1="8.06" y1="6.0" x2="8.06" y2="8.46" />
          {/* Kitchen divider */}
          <line x1="5.04" y1="0.08" x2="5.04" y2="2.9" />
          {/* Balcony glass divider with center open slider */}
          <line x1="1.54" y1="8.46" x2="4.55" y2="8.46" stroke="#0284c7" />
          <line x1="6.95" y1="8.46" x2="11.98" y2="8.46" stroke="#0284c7" />
        </g>

        {/* Clickable Room Waypoint Hotspots */}
        {SUITE_ROOMS.map((room) => {
          const isActive = room.id === activeRoomId;
          return (
            <g
              key={room.id}
              onClick={() => onSelectRoom(room.id)}
              className="cursor-pointer"
            >
              {isActive && (
                <circle
                  cx={room.waypoint.lx}
                  cy={room.waypoint.lz}
                  r={0.62}
                  fill="rgba(37,99,235,0.12)"
                />
              )}
              <circle
                cx={room.waypoint.lx}
                cy={room.waypoint.lz}
                r={isActive ? 0.38 : 0.28}
                fill={isActive ? "#2563eb" : "rgba(255,255,255,0.92)"}
                stroke={isActive ? "#ffffff" : "#64748b"}
                strokeWidth={isActive ? "0.1" : "0.07"}
              />
              <text
                x={room.waypoint.lx}
                y={room.waypoint.lz - 0.56}
                textAnchor="middle"
                fontSize="0.52"
                fontWeight="700"
                fill={isActive ? "#1d4ed8" : "#334155"}
                style={{ pointerEvents: "none", fontFamily: "ui-monospace, monospace" }}
              >
                {room.shortName}
              </text>
            </g>
          );
        })}

        {/* Live Player Vision Cone & Beacon */}
        <g transform={`translate(${playerLx.toFixed(2)}, ${playerLz.toFixed(2)}) rotate(${angleDeg.toFixed(1)})`}>
          <path d="M 0 0 L 2.5 -1.25 A 2.7 2.7 0 0 1 2.5 1.25 Z" fill="url(#fov-cone-grad)" />
          <circle cx="0" cy="0" r="0.34" fill="#0b1222" stroke="#ffffff" strokeWidth="0.12" />
          <polygon points="0.52,0 0.14,-0.16 0.14,0.16" fill="#2563eb" />
        </g>
      </svg>

      <div className="mt-2 flex items-center justify-between text-[9.5px] font-medium text-[#64748b]">
        <span>Tap any room dot to glide</span>
        <span className="font-mono-tech text-[#2563eb]">Keys 1–6</span>
      </div>
    </div>
  );
}
