/// <reference types="google.maps" />
"use client";

import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { ARANYA_COORDS, type MapLandmark } from "@/components/PalgharLeafletMap";

const ORIGIN_CENTER = { lat: ARANYA_COORDS[0], lng: ARANYA_COORDS[1] };

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

interface PalgharGoogleMapProps {
  apiKey: string;
  mapId?: string;
  landmarks: readonly MapLandmark[];
  activeId: string;
  onSelect: (id: string) => void;
  onRouteInfo?: (info: { distanceText: string; timeText: string } | null) => void;
}

function RoutePathwayLayer({
  originLat,
  originLng,
  destLat,
  destLng,
  onRouteInfo,
}: {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  onRouteInfo?: (info: { distanceText: string; timeText: string } | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary("routes");
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(
    null
  );
  const lastFetchedKeyRef = useRef<string | null>(null);
  const onRouteInfoRef = useRef(onRouteInfo);
  onRouteInfoRef.current = onRouteInfo;

  useEffect(() => {
    if (!map || !routesLib) return;

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: "DRIVING" as google.maps.TravelModeString,
        fields: ["path", "distanceMeters", "durationMillis", "viewport"],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) return;

        const route = routes[0];
        const newPolylines = route.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: "#2563eb",
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (route.distanceMeters && route.durationMillis) {
          const km = (route.distanceMeters / 1000).toFixed(1);
          const mins = Math.max(2, Math.round(route.durationMillis / 60000));
          onRouteInfoRef.current?.({
            distanceText: `${km} km`,
            timeText: `${mins} min`,
          });
        }

        if (route.viewport) {
          map.fitBounds(route.viewport, 64);
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        // Latch on failure so failed/quota-limited calls never auto-retry
        lastFetchedKeyRef.current = requestKey;
        onRouteInfoRef.current?.(null);

        // Draw clean fallback polyline between origin and destination
        const fallback = new google.maps.Polyline({
          path: [
            { lat: originLat, lng: originLng },
            { lat: destLat, lng: destLng },
          ],
          strokeColor: "#2563eb",
          strokeOpacity: 0.85,
          strokeWeight: 4,
        });
        fallback.setMap(map);
        polylinesRef.current = [fallback];

        const bounds = new google.maps.LatLngBounds();
        bounds.extend({ lat: originLat, lng: originLng });
        bounds.extend({ lat: destLat, lng: destLng });
        map.fitBounds(bounds, 72);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function MapZoomOverlay() {
  const map = useMap();

  return (
    <div className="absolute right-4 top-4 z-10 flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => map?.setZoom((map.getZoom() ?? 13) + 1)}
        aria-label="Zoom in map"
        className="grid h-9 w-9 place-items-center rounded-full border border-[#0b1222]/12 bg-white/95 text-[#0b1222] shadow-md backdrop-blur-md hover:bg-[#eff6ff] hover:text-[#2563eb]"
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => map?.setZoom((map.getZoom() ?? 13) - 1)}
        aria-label="Zoom out map"
        className="grid h-9 w-9 place-items-center rounded-full border border-[#0b1222]/12 bg-white/95 text-[#0b1222] shadow-md backdrop-blur-md hover:bg-[#eff6ff] hover:text-[#2563eb]"
      >
        <Minus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => {
          map?.panTo(ORIGIN_CENTER);
          map?.setZoom(14);
        }}
        aria-label="Center on Aranya Tower A"
        title="Center on Aranya Tower A"
        className="grid h-9 w-9 place-items-center rounded-full border border-[#0b1222]/12 bg-white/95 text-[#0b1222] shadow-md backdrop-blur-md hover:bg-[#eff6ff] hover:text-[#2563eb]"
      >
        <RotateCcw className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function PalgharGoogleMap({
  apiKey,
  mapId = "DEMO_MAP_ID",
  landmarks,
  activeId,
  onSelect,
  onRouteInfo,
}: PalgharGoogleMapProps) {
  const activeTarget = landmarks.find((l) => l.id === activeId) ?? landmarks[0];

  return (
    <div className="relative h-full min-h-[430px] w-full bg-[#f8fafc] sm:min-h-[500px]">
      <APIProvider apiKey={apiKey} libraries={["routes"]}>
        <GoogleMap
          className="h-full min-h-[430px] w-full sm:min-h-[500px]"
          mapId={mapId}
          defaultCenter={ORIGIN_CENTER}
          defaultZoom={13}
          colorScheme="LIGHT"
          gestureHandling="cooperative"
          disableDefaultUI={true}
          internalUsageAttributionIds={["gmp_git_agentskills_v1"]}
        >
          {/* Origin Marker: Aranya Residences Tower A */}
          <AdvancedMarker position={ORIGIN_CENTER} zIndex={500}>
            <div className="flex items-center gap-1.5">
              <span className="grid h-7 w-7 place-items-center rounded-full border-[3px] border-white bg-[#2563eb] shadow-[0_6px_18px_rgba(37,99,235,0.45)]">
                <span className="h-2 w-2 rounded-full bg-white" />
              </span>
              <span className="whitespace-nowrap rounded-full bg-[#0b1222] px-2.5 py-1 text-[10px] font-bold tracking-wider text-white shadow-md">
                ARANYA · TOWER A
              </span>
            </div>
          </AdvancedMarker>

          {/* Landmark Markers */}
          {landmarks.map((item) => {
            const isActive = item.id === activeTarget.id;
            return (
              <AdvancedMarker
                key={item.id}
                position={{ lat: item.lat, lng: item.lng }}
                zIndex={isActive ? 400 : 100}
                onClick={() => onSelect(item.id)}
              >
                <div className="flex cursor-pointer items-center gap-1.5">
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-full border-[2.5px] shadow-md ${
                      isActive
                        ? "border-white bg-[#2563eb]"
                        : "border-[#0b1222] bg-white"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isActive ? "bg-white" : "bg-[#2563eb]"
                      }`}
                    />
                  </span>
                  <span
                    className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-sm ${
                      isActive
                        ? "border-[#2563eb] bg-[#2563eb] text-white"
                        : "border-[#0b1222]/15 bg-white/95 text-[#0b1222]"
                    }`}
                  >
                    {item.name}
                  </span>
                </div>
              </AdvancedMarker>
            );
          })}

          <RoutePathwayLayer
            originLat={ARANYA_COORDS[0]}
            originLng={ARANYA_COORDS[1]}
            destLat={activeTarget.lat}
            destLng={activeTarget.lng}
            onRouteInfo={onRouteInfo}
          />
          <MapZoomOverlay />
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
