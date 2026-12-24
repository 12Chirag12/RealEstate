"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface MapLandmark {
  id: string;
  name: string;
  category: "Essentials" | "Transit" | "Coast";
  time: string;
  distance: string;
  summary: string;
  lat: number;
  lng: number;
  ring: string;
}

export const ARANYA_COORDS: [number, number] = [19.6967, 72.7654];

interface PalgharLeafletMapProps {
  landmarks: readonly MapLandmark[];
  activeId: string;
  onSelect: (id: string) => void;
  onRouteInfo?: (info: { distanceText: string; timeText: string } | null) => void;
}

function makeCurvedFallback(
  from: [number, number],
  to: [number, number]
): [number, number][] {
  const pts: [number, number][] = [];
  const midLat = (from[0] + to[0]) / 2 + (to[1] - from[1]) * 0.12;
  const midLng = (from[1] + to[1]) / 2 - (to[0] - from[0]) * 0.12;
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const lat = u * u * from[0] + 2 * u * t * midLat + t * t * to[0];
    const lng = u * u * from[1] + 2 * u * t * midLng + t * t * to[1];
    pts.push([lat, lng]);
  }
  return pts;
}

export default function PalgharLeafletMap({
  landmarks,
  activeId,
  onSelect,
  onRouteInfo,
}: PalgharLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const routeCacheRef = useRef<
    Map<string, { coords: [number, number][]; distanceText?: string; timeText?: string }>
  >(new Map());
  const [mapReady, setMapReady] = useState(false);

  // Initialize Leaflet Map with clean white CARTO Positron tiles
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: ARANYA_COORDS,
      zoom: 14,
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
      {
        attribution: "&copy; OpenStreetMap &copy; CARTO",
        subdomains: "abcd",
        maxZoom: 19,
      }
    ).addTo(map);

    // Center Aranya Tower A Beacon Marker
    const aranyaIcon = L.divIcon({
      className: "aranya-origin-pin",
      html: `
        <div style="position:relative;display:flex;align-items:center;gap:6px;transform:translate(-14px,-14px);">
          <span style="position:relative;display:grid;place-items:center;width:28px;height:28px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 6px 18px rgba(37,99,235,0.45);">
            <span style="width:8px;height:8px;border-radius:9999px;background:#ffffff;"></span>
          </span>
          <span style="white-space:nowrap;border-radius:9999px;background:#0b1222;color:#ffffff;padding:4px 10px;font-size:10px;font-weight:700;letter-spacing:0.08em;box-shadow:0 6px 16px rgba(11,18,34,0.2);">
            ARANYA · TOWER A
          </span>
        </div>
      `,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    L.marker(ARANYA_COORDS, { icon: aranyaIcon, zIndexOffset: 500 }).addTo(map);

    const routeGroup = L.layerGroup().addTo(map);
    routeGroupRef.current = routeGroup;
    mapRef.current = map;
    setMapReady(true);

    return () => {
      map.remove();
      mapRef.current = null;
      routeGroupRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  // Render & update landmark pins when landmarks or activeId changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();

    for (const item of landmarks) {
      const isActive = item.id === activeId;
      const icon = L.divIcon({
        className: "aranya-landmark-pin",
        html: `
          <div style="display:flex;align-items:center;gap:6px;transform:translate(-10px,-10px);cursor:pointer;">
            <span style="width:20px;height:20px;border-radius:9999px;background:${
              isActive ? "#2563eb" : "#ffffff"
            };border:2.5px solid ${
              isActive ? "#ffffff" : "#0b1222"
            };box-shadow:0 4px 12px rgba(11,18,34,0.24);display:grid;place-items:center;">
              <span style="width:6px;height:6px;border-radius:9999px;background:${
                isActive ? "#ffffff" : "#2563eb"
              };"></span>
            </span>
            <span style="white-space:nowrap;border-radius:9999px;padding:3px 9px;font-size:11px;font-weight:600;border:1px solid ${
              isActive ? "#2563eb" : "rgba(11,18,34,0.14)"
            };background:${
              isActive ? "#2563eb" : "rgba(255,255,255,0.95)"
            };color:${
              isActive ? "#ffffff" : "#0b1222"
            };box-shadow:0 4px 12px rgba(11,18,34,0.1);">
              ${item.name}
            </span>
          </div>
        `,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      const marker = L.marker([item.lat, item.lng], {
        icon,
        zIndexOffset: isActive ? 400 : 100,
      }).addTo(map);

      marker.on("click", () => onSelect(item.id));
      markersRef.current.set(item.id, marker);
    }
  }, [landmarks, activeId, mapReady, onSelect]);

  // Draw real street pathway + smoothly fly camera to frame origin & destination
  useEffect(() => {
    const map = mapRef.current;
    const routeGroup = routeGroupRef.current;
    if (!map || !routeGroup || !mapReady) return;

    const target = landmarks.find((l) => l.id === activeId) ?? landmarks[0];
    if (!target) return;

    let cancelled = false;

    const renderPolyline = (coords: [number, number][]) => {
      if (cancelled) return;
      routeGroup.clearLayers();

      // Soft cobalt halo under-line
      L.polyline(coords, {
        color: "#2563eb",
        weight: 8,
        opacity: 0.2,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routeGroup);

      // Solid primary pathway
      L.polyline(coords, {
        color: "#2563eb",
        weight: 3.5,
        opacity: 0.92,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routeGroup);

      // Animated bright cyan directional flow dashes
      L.polyline(coords, {
        color: "#38bdf8",
        weight: 2.5,
        opacity: 0.95,
        dashArray: "8 10",
        className: "leaflet-pathway-flow",
      }).addTo(routeGroup);

      const bounds = L.latLngBounds([ARANYA_COORDS, [target.lat, target.lng]]);
      for (const pt of coords) bounds.extend(pt);
      map.flyToBounds(bounds, { padding: [58, 58], maxZoom: 15, duration: 0.85 });
    };

    const cached = routeCacheRef.current.get(target.id);
    if (cached) {
      renderPolyline(cached.coords);
      onRouteInfo?.(
        cached.distanceText && cached.timeText
          ? { distanceText: cached.distanceText, timeText: cached.timeText }
          : null
      );
      return;
    }

    // Immediate curved preview while fetching real street route
    const fallback = makeCurvedFallback(ARANYA_COORDS, [target.lat, target.lng]);
    renderPolyline(fallback);
    onRouteInfo?.(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);

    fetch(
      `https://router.project-osrm.org/route/v1/driving/${ARANYA_COORDS[1]},${ARANYA_COORDS[0]};${target.lng},${target.lat}?overview=full&geometries=geojson`,
      { signal: controller.signal }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.routes?.[0]?.geometry?.coordinates) return;
        const route = data.routes[0];
        const coords: [number, number][] = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng]
        );
        const km = (route.distance / 1000).toFixed(1);
        const mins = Math.max(2, Math.round(route.duration / 60));
        const info = { distanceText: `${km} km`, timeText: `${mins} min` };
        routeCacheRef.current.set(target.id, {
          coords,
          distanceText: info.distanceText,
          timeText: info.timeText,
        });
        renderPolyline(coords);
        onRouteInfo?.(info);
      })
      .catch(() => {
        // Keep smooth curved fallback pathway if OSRM is unreachable
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [activeId, landmarks, mapReady, onRouteInfo]);

  return (
    <div className="relative h-full min-h-[430px] w-full bg-[#f8fafc] sm:min-h-[500px]">
      <div ref={containerRef} className="h-full min-h-[430px] w-full sm:min-h-[500px]" />

      {/* Clean Map Zoom & Recenter Controls */}
      <div className="absolute right-4 top-4 z-[500] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          aria-label="Zoom in map"
          className="grid h-9 w-9 place-items-center rounded-full border border-[#0b1222]/12 bg-white/95 text-[#0b1222] shadow-md backdrop-blur-md hover:bg-[#eff6ff] hover:text-[#2563eb]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          aria-label="Zoom out map"
          className="grid h-9 w-9 place-items-center rounded-full border border-[#0b1222]/12 bg-white/95 text-[#0b1222] shadow-md backdrop-blur-md hover:bg-[#eff6ff] hover:text-[#2563eb]"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.flyTo(ARANYA_COORDS, 14, { duration: 0.7 })}
          aria-label="Center on Aranya Tower A"
          title="Center on Aranya Tower A"
          className="grid h-9 w-9 place-items-center rounded-full border border-[#0b1222]/12 bg-white/95 text-[#0b1222] shadow-md backdrop-blur-md hover:bg-[#eff6ff] hover:text-[#2563eb]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
