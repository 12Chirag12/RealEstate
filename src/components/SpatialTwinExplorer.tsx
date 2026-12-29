"use client";

import Link from "next/link";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Building2, Calendar,
  Compass, Crosshair, Eye, EyeOff, Layers, MapPin, Maximize2, Minimize2, Minus,
  Moon, Pause, Play, Plus, RefreshCw, RotateCcw, RotateCw, SlidersHorizontal,
  Sparkles, Sun, Sunrise, Sunset, Waves,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatINR,
  PROPERTY,
  RESIDENCES,
  getResidenceByFloorUnit,
  pad2,
  type RenderMode,
  type SolarPresetKey,
} from "@/data/residences";
import {
  SUITE_ROOMS,
  type ExplorerMode,
  type RoomZone,
} from "@/lib/apartmentWalkthroughData";
import {
  AranyaWebGLScene,
  GRAPHICS_OPTIONS,
  type GraphicsQuality,
  SUN_PRESETS,
  type BlockCameraAngle,
  type InteriorTheme,
} from "@/lib/aranyaWebGL";
import { ApartmentMiniMap } from "@/components/ApartmentMiniMap";

export interface InspectTarget {
  floor: number;
  unit: number;
  nonce: number;
}

interface SpatialTwinExplorerProps {
  sunPreset: SolarPresetKey;
  onSunPresetChange: (preset: SolarPresetKey) => void;
  onActiveUnitChange: (unitId: number) => void;
  onBookUnit: (unitId: number) => void;
  inspectTarget: InspectTarget | null;
  pitchTrigger: number;
}

const MODE_LABELS: readonly { id: ExplorerMode; label: string }[] = [
  { id: 0, label: "Tower" },
  { id: 1, label: "Floor" },
  { id: 2, label: "Floor plan" },
  { id: 3, label: "Walkthrough" },
];

const BLOCK_VIEWS: readonly {
  id: BlockCameraAngle;
  label: string;
  Icon: typeof Building2;
}[] = [
  { id: "aerial", label: "Tower", Icon: Building2 },
  { id: "podium", label: "Arrival", Icon: Sparkles },
  { id: "pool", label: "Pool deck", Icon: Waves },
  { id: "roof", label: "Roof terrace", Icon: Compass },
];

const SUN_ICONS: Record<SolarPresetKey, typeof Sun> = {
  morning: Sunrise,
  noon: Sun,
  golden: Sunset,
  dusk: Moon,
};

const INTERIOR_THEMES: readonly { id: InteriorTheme; label: string }[] = [
  { id: "oak-sage", label: "Warm Contemporary" },
  { id: "marble-charcoal", label: "Modern Luxury" },
  { id: "coastal-travertine", label: "Natural Minimalist" },
];

const TOUR_STOPS = [
  { title: "Tower A", mode: 0, angle: "aerial" },
  { title: "Arrival court", mode: 0, angle: "podium" },
  { title: "Pool deck", mode: 0, angle: "pool" },
  { title: "Explore the floor", mode: 1 },
  { title: "Furnished residence", mode: 2 },
  { title: "Living and dining", mode: 3, room: "living" },
  { title: "Balcony outlook", mode: 3, room: "balcony" },
  { title: "Visit Aranya Residences", mode: 0, angle: "aerial" },
] as const satisfies readonly { title: string; mode: ExplorerMode; angle?: BlockCameraAngle; room?: string }[];

const WALK_CONTROLS = [
  { name: "Turn left", Icon: RotateCcw, axis: "yaw", value: 1 },
  { name: "Strafe left", Icon: ArrowLeft, axis: "strafe", value: -1 },
  { name: "Walk forward", Icon: ArrowUp, axis: "forward", value: 1 },
  { name: "Walk backward", Icon: ArrowDown, axis: "forward", value: -1 },
  { name: "Strafe right", Icon: ArrowRight, axis: "strafe", value: 1 },
  { name: "Turn right", Icon: RotateCw, axis: "yaw", value: -1 },
] as const;


export function SpatialTwinExplorer({
  sunPreset,
  onSunPresetChange,
  onActiveUnitChange,
  onBookUnit,
  inspectTarget,
  pitchTrigger,
}: SpatialTwinExplorerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const markersRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const webglRef = useRef<AranyaWebGLScene | null>(null);

  const [floor, setFloor] = useState(8);
  const [mode, setMode] = useState<ExplorerMode>(0);
  const [flat, setFlat] = useState(1);
  const [hoverFloor, setHoverFloor] = useState(0);
  const [hoverUnit, setHoverUnit] = useState(0);
  const [spin, setSpin] = useState(false);
  const [tour, setTour] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [renderMode, setRenderMode] = useState<RenderMode>("arch");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomActive, setZoomActive] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [blockAngle, setBlockAngle] = useState<BlockCameraAngle>("aerial");
  const [interiorTheme, setInteriorTheme] = useState<InteriorTheme>("oak-sage");
  const [hudHidden, setHudHidden] = useState(false);
  const [quality, setQuality] = useState<GraphicsQuality>("auto");
  const [activeQuality, setActiveQuality] = useState<GraphicsQuality>("balanced");
  const [frameRate, setFrameRate] = useState<number>();
  const [renderStatus, setRenderStatus] = useState<"loading" | "ready" | "failed">("loading");

  // Walkthrough HUD telemetry
  const [walkRoom, setWalkRoom] = useState<RoomZone>(SUITE_ROOMS[1]);
  const [playerPos, setPlayerPos] = useState<{ lx: number; lz: number; yawRad: number }>({
    lx: 5.2,
    lz: 6.35,
    yawRad: 0,
  });

  const stateRef = useRef({
    floor: 8,
    mode: 0 as ExplorerMode,
    flat: 1,
    hoverFloor: 0,
    hoverUnit: 0,
    spin: false,
    tour: -1,
    paused: false,
    tourElapsed: 0,
    lastTick: performance.now(),
    zoomEngaged: false,
    overBuilding: false,
    drag: null as {
      x: number;
      y: number;
      id: number;
      moved: boolean;
      hitFloor: number;
      hitUnit: number;
      waypointRoomId: string | null;
    } | null,
  });

  const activeResidence = getResidenceByFloorUnit(floor, flat || 1);

  const syncFloatingOverlays = useCallback(() => {
    const engine = webglRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    const st = stateRef.current;
    const w = canvas.clientWidth || 1000;
    const h = canvas.clientHeight || 680;
    const markersEl = markersRef.current;
    if (markersEl) {
      markersEl.hidden = st.mode !== 1;
      if (st.mode === 1) {
        for (const el of Array.from(markersEl.children) as HTMLElement[]) {
          const n = Number(el.dataset.unit);
          const [wx, wy, wz] = engine.getUnitCenter(n);
          const [px, py] = engine.projectWorld(wx, wy, wz);
          el.style.left = `${px}px`;
          el.style.top = `${py}px`;
          el.hidden = px < 28 || px > w - 28 || py < 55 || py > h - 50;
        }
      }
    }
  }, []);

  const navigateTo = useCallback(
    (to: ExplorerMode, nextUnit?: number, nextFloor?: number, roomId?: string) => {
      const st = stateRef.current;
      const resolvedFloor = nextFloor ?? st.floor;
      const resolvedUnit = nextUnit && nextUnit > 0 ? nextUnit : st.flat || 1;

      if (to !== 3 && document.pointerLockElement === canvasRef.current) {
        document.exitPointerLock?.();
      }

      st.mode = to;
      st.floor = resolvedFloor;
      st.flat = resolvedUnit;
      st.hoverFloor = 0;
      st.hoverUnit = 0;
      if (to !== 0) st.spin = false;

      setMode(to);
      setFloor(resolvedFloor);
      setFlat(resolvedUnit);
      setHoverFloor(0);
      setHoverUnit(0);
      if (to !== 0) setSpin(false);
      if (to === 0) setBlockAngle("aerial");

      const unitId = resolvedFloor * 100 + resolvedUnit;
      onActiveUnitChange(unitId);

      const engine = webglRef.current;
      if (engine) {
        engine.setSpin(to === 0 ? st.spin : false);
        engine.setHover(0, 0);
        engine.setView(to, resolvedFloor, resolvedUnit, { roomId });
      }
      if (to === 3) {
        const room = SUITE_ROOMS.find((r) => r.id === (roomId ?? "living")) ?? SUITE_ROOMS[1];
        setWalkRoom(room);
      }
      syncFloatingOverlays();
    },
    [onActiveUnitChange, syncFloatingOverlays]
  );

  const leaveTour = useCallback(() => {
    const st = stateRef.current;
    if (st.tour >= 0) {
      st.tour = -1;
      st.paused = false;
      st.tourElapsed = 0;
      setTour(-1);
      setPaused(false);
    }
  }, []);

  const advanceTour = useCallback(() => {
    const st = stateRef.current;
    const following = st.tour + 1;
    const stop = TOUR_STOPS[following];
    if (!stop) return;
    st.tourElapsed = 0;
    st.paused = following === 0 || following === TOUR_STOPS.length - 1 || st.paused;
    st.tour = following;
    setTour(following);
    setPaused(st.paused);
    if (progressBarRef.current) progressBarRef.current.style.width = "0%";
    if ("room" in stop && st.mode === 3 && webglRef.current) {
      webglRef.current.walkToRoom(stop.room);
    } else {
      navigateTo(stop.mode, st.flat, st.floor, "room" in stop ? stop.room : undefined);
    }
    if ("angle" in stop && stop.angle !== "aerial") {
      setBlockAngle(stop.angle);
      webglRef.current?.focusBlockAngle(stop.angle);
    }
  }, [navigateTo]);


  // Initialize Three.js WebGL Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    let engine: AranyaWebGLScene;
    try {
      engine = new AranyaWebGLScene(canvas);
    } catch {
      setRenderStatus("failed");
      return;
    }
    webglRef.current = engine;
    engine.setSunPreset(sunPreset);
    engine.setRenderMode(renderMode);
    engine.setQuality(quality);
    engine.setView(0, stateRef.current.floor, 1, { immediate: true });
    engine.onOrbitChange = syncFloatingOverlays;
    engine.onPerformance = ({ fps, quality }) => {
      setFrameRate(fps);
      setActiveQuality(quality);
    };
    setRenderStatus("ready");


    engine.onWalkTelemetry = ({ room, lx, lz, yawRad }) => {
      setWalkRoom((prev) => (prev.id === room.id ? prev : room));
      setPlayerPos({ lx, lz, yawRad });
    };

    const ro = new ResizeObserver(() => {
      engine.resize();
      syncFloatingOverlays();
    });
    ro.observe(stage);

    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === canvas);
    };
    document.addEventListener("pointerlockchange", onPointerLockChange);

    const onMouseMoveLocked = (e: MouseEvent) => {
      if (document.pointerLockElement === canvas && stateRef.current.mode === 3) {
        engine.lookBy(-e.movementX * 0.0024, -e.movementY * 0.002);
      }
    };
    document.addEventListener("mousemove", onMouseMoveLocked);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (typing || document.querySelector("dialog[open]")) return;

      const st = stateRef.current;

      if (e.key === "Escape") {
        if (st.zoomEngaged) {
          st.zoomEngaged = false;
          setZoomActive(st.overBuilding);
        }
        if (document.pointerLockElement === canvas) {
          document.exitPointerLock?.();
          return;
        }
        if (st.tour >= 0) {
          leaveTour();
          return;
        }
        if (st.mode > 0) {
          navigateTo((st.mode - 1) as ExplorerMode);
        }
        return;
      }

      if (e.code === "KeyH") {
        setHudHidden((prev) => !prev);
        return;
      }

      if (st.mode === 3) {
        if (
          [
            "KeyW",
            "KeyA",
            "KeyS",
            "KeyD",
            "KeyQ",
            "KeyE",
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
            "ShiftLeft",
            "ShiftRight",
          ].includes(e.code)
        ) {
          if (e.code.startsWith("Arrow")) e.preventDefault();
          leaveTour();
          engine.setKeyState(e.code, true);
        } else if (e.key >= "1" && e.key <= String(SUITE_ROOMS.length)) {
          const room = SUITE_ROOMS[Number(e.key) - 1];
          if (room) {
            leaveTour();
            engine.walkToRoom(room.id);
          }
        } else if (e.code === "KeyM") {
          requestFpsMouseLock();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engine.setKeyState(e.code, false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    const onBlur = () => engine.clearInputs();
    window.addEventListener("blur", onBlur);
    const visibility = new IntersectionObserver(([entry]) => engine.setVisible(entry.isIntersecting));
    visibility.observe(stage);

    // Wheel zooms only when cursor is over 3D building/engaged in orbit modes
    const onCanvasWheel = (e: WheelEvent) => {
      const st = stateRef.current;
      if (st.mode === 3) return;
      const hit = engine.hitTest(e.clientX, e.clientY);
      if (!st.zoomEngaged && !hit.onModel && !document.fullscreenElement) return;
      e.preventDefault();
      leaveTour();
      const factor = Math.exp(-Math.max(-160, Math.min(160, e.deltaY)) * 0.0014);
      engine.zoomBy(factor);
    };
    canvas.addEventListener("wheel", onCanvasWheel, { passive: false });

    const onDocPointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) {
        stateRef.current.zoomEngaged = false;
        setZoomActive(stateRef.current.overBuilding);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);

    // Guided tour timer
    let tourRaf = 0;
    const tickTour = (now: number) => {
      tourRaf = requestAnimationFrame(tickTour);
      const st = stateRef.current;
      const dt = Math.min(800, now - st.lastTick);
      st.lastTick = now;

      if (st.tour >= 0 && !st.paused && !document.hidden) {
        st.tourElapsed += dt;
        const limit = st.tour >= 4 ? 7600 : 5500;
        if (progressBarRef.current) {
          progressBarRef.current.style.width = `${Math.min(100, (st.tourElapsed / limit) * 100)}%`;
        }

        if (st.tourElapsed >= limit) {
          advanceTour();
        }
      }
    };
    tourRaf = requestAnimationFrame(tickTour);

    return () => {
      cancelAnimationFrame(tourRaf);
      ro.disconnect();
      visibility.disconnect();
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      document.removeEventListener("mousemove", onMouseMoveLocked);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("wheel", onCanvasWheel);
      document.removeEventListener("pointerdown", onDocPointerDown);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      engine.dispose();
      webglRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    webglRef.current?.setSunPreset(sunPreset);
  }, [sunPreset]);

  useEffect(() => {
    webglRef.current?.setRenderMode(renderMode);
  }, [renderMode]);

  useEffect(() => {
    webglRef.current?.setInteriorTheme(interiorTheme);
  }, [interiorTheme]);

  useEffect(() => {
    webglRef.current?.setQuality(quality);
  }, [quality]);

  useEffect(() => {
    const id = requestAnimationFrame(() => syncFloatingOverlays());
    return () => cancelAnimationFrame(id);
  }, [mode, floor, flat, hoverFloor, syncFloatingOverlays]);

  useEffect(() => {
    if (!inspectTarget) return;
    leaveTour();
    navigateTo(2, inspectTarget.unit, inspectTarget.floor);
    document.getElementById("spatial-twin")?.scrollIntoView({ behavior: "smooth" });
  }, [inspectTarget, leaveTour, navigateTo]);

  useEffect(() => {
    if (pitchTrigger <= 0) return;
    document.getElementById("spatial-twin")?.scrollIntoView({ behavior: "smooth" });
    stateRef.current.tour = -1;
    stateRef.current.spin = false;
    setHudHidden(false);
    setSpin(false);
    advanceTour();
  }, [pitchTrigger, advanceTour]);

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current.requestFullscreen();
    } catch {
      // ignore
    }
  };

  const toggleSpin = () => {
    leaveTour();
    const next = !stateRef.current.spin;
    stateRef.current.spin = next;
    setSpin(next);
    webglRef.current?.setSpin(next);
  };

  const requestFpsMouseLock = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      } else {
        canvas.requestPointerLock?.();
      }
    } catch {
      // drag-look always remains available
    }
  };

  const jumpToRoom = (roomId: string) => {
    leaveTour();
    if (mode !== 3) {
      navigateTo(3, flat, floor, roomId);
    } else {
      webglRef.current?.walkToRoom(roomId);
      const room = SUITE_ROOMS.find((r) => r.id === roomId);
      if (room) setWalkRoom(room);
      if (stageRef.current && stageRef.current.getBoundingClientRect().top < 64) {
        document.getElementById("spatial-twin")?.scrollIntoView({ block: "start", behavior: "instant" });
      }
    }
  };

  const setVirtualMove = (patch: Partial<{ forward: number; strafe: number; yaw: number }>) => {
    leaveTour();
    webglRef.current?.setVirtualInput(patch);
  };


  const selectView = (view: ExplorerMode, unit = flat, level = floor) => {
    leaveTour();
    navigateTo(view, unit, level);
    if (stageRef.current && stageRef.current.getBoundingClientRect().top < 68) {
      document.getElementById("spatial-twin")?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  };

  const showAngle = (angle: BlockCameraAngle) => {
    leaveTour();
    stateRef.current.spin = false;
    setSpin(false);
    setBlockAngle(angle);
    webglRef.current?.focusBlockAngle(angle);
  };

  const startTour = () => {
    setHudHidden(false);
    stateRef.current.tour = -1;
    stateRef.current.spin = false;
    setSpin(false);
    advanceTour();
  };

  const toggleTourPlayback = () => {
    const state = stateRef.current;
    state.paused = !state.paused;
    setPaused(state.paused);
  };

  const modeName = ["Tower overview", `Floor ${pad2(floor)}`, `Residence ${activeResidence.id}`, "Walkthrough"][mode];
  const displayedFloor = hoverFloor || floor;
  const floorAvailability = RESIDENCES.filter((home) => home.floor === displayedFloor);
  const visibleTour = TOUR_STOPS[tour];

  return (
    <section
      id="spatial-twin"
      aria-label={`${PROPERTY.name} interactive 3D showroom`}
      className="showroom"
      data-mode={mode}
    >
      <div
        ref={stageRef}
        className="showroom-stage"
        data-view={mode}
        data-ready={renderStatus}
        data-quality={activeQuality}
        data-fps={frameRate ?? undefined}
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
          aria-label={`${PROPERTY.name} real-time 3D architectural simulation and apartment walkthrough`}
          onPointerDown={(e) => {
            const canvas = canvasRef.current;
            const engine = webglRef.current;
            if (!canvas || !engine) return;
            if (!e.isPrimary) return;
            leaveTour();

            const hit = engine.hitTest(e.clientX, e.clientY);
            if (hit.onModel && stateRef.current.mode !== 3) {
              stateRef.current.zoomEngaged = true;
              setZoomActive(true);
            } else {
              stateRef.current.zoomEngaged = false;
              setZoomActive(false);
            }

            if (document.pointerLockElement !== canvas) {
              canvas.setPointerCapture(e.pointerId);
            }
            stateRef.current.drag = {
              x: e.clientX,
              y: e.clientY,
              id: e.pointerId,
              moved: false,
              hitFloor: hit.floor,
              hitUnit: hit.unit,
              waypointRoomId: hit.waypointRoomId,
            };
          }}
          onPointerMove={(e) => {
            const canvas = canvasRef.current;
            const engine = webglRef.current;
            const st = stateRef.current;
            if (!canvas || !engine) return;

            if (document.pointerLockElement === canvas && st.mode === 3) return;

            if (st.drag && st.drag.id === e.pointerId) {
              const dx = e.clientX - st.drag.x;
              const dy = e.clientY - st.drag.y;
              if (Math.hypot(dx, dy) > 4) st.drag.moved = true;
              if (st.drag.moved) {
                canvas.style.cursor = "grabbing";
                if (st.mode === 3) {
                  engine.lookBy(-dx * 0.0042, -dy * 0.0036);
                } else {
                  engine.orbitBy(-dx * 0.0085, dy * 0.0055);
                }
                st.drag.x = e.clientX;
                st.drag.y = e.clientY;
              }
            } else if (e.pointerType !== "touch") {
              const hit = engine.hitTest(e.clientX, e.clientY);
              if (st.overBuilding !== hit.onModel) {
                st.overBuilding = hit.onModel;
                setZoomActive(st.zoomEngaged || hit.onModel);
              }
              if (st.mode === 0) {
                if (st.hoverFloor !== hit.floor) {
                  st.hoverFloor = hit.floor;
                  setHoverFloor(hit.floor);
                  engine.setHover(hit.floor, 0);
                  syncFloatingOverlays();
                }
                canvas.style.cursor = hit.floor > 0 ? "pointer" : "grab";
              } else if (st.mode === 1) {
                if (st.hoverUnit !== hit.unit) {
                  st.hoverUnit = hit.unit;
                  setHoverUnit(hit.unit);
                  engine.setHover(st.floor, hit.unit);
                }
                canvas.style.cursor = hit.unit > 0 ? "pointer" : "grab";
              } else if (st.mode === 3) {
                engine.setHoveredWaypoint(hit.waypointRoomId);
                canvas.style.cursor = hit.waypointRoomId ? "pointer" : "grab";
              }
            }
          }}
          onPointerUp={(e) => {
            const canvas = canvasRef.current;
            const engine = webglRef.current;
            const st = stateRef.current;
            if (!st.drag || st.drag.id !== e.pointerId || !canvas || !engine) return;
            const { moved, hitFloor, hitUnit, waypointRoomId } = st.drag;
            st.drag = null;
            canvas.style.cursor = "grab";

            if (!moved) {
              if (st.mode === 0 && hitFloor > 0) {
                navigateTo(1, st.flat, hitFloor);
              } else if (st.mode === 1 && hitUnit > 0) {
                navigateTo(2, hitUnit, st.floor);
              } else if (st.mode === 3 && waypointRoomId) {
                engine.walkToRoom(waypointRoomId);
              }
            }
          }}
          onPointerLeave={() => {
            stateRef.current.overBuilding = false;
            stateRef.current.hoverFloor = 0;
            stateRef.current.hoverUnit = 0;
            setZoomActive(stateRef.current.zoomEngaged);
            setHoverFloor(0);
            setHoverUnit(0);
            webglRef.current?.setHover(0, 0);
            webglRef.current?.setHoveredWaypoint(null);
          }}
          onLostPointerCapture={() => {
            stateRef.current.drag = null;
          }}
        />

        {renderStatus !== "ready" && (
          <div className="showroom-scene-status" role="status">
            {renderStatus === "failed"
              ? "The 3D view requires WebGL 2. You can still browse residences and request a visit."
              : "Preparing the 3D showroom…"}
          </div>
        )}

        {!hudHidden && (
          <>
            {/* Quiet Editorial Title Floating Over Sky (Desktop Overview) */}
            {mode === 0 && tour < 0 && (
              <div className="showroom-hero-brand">
                <p className="showroom-eyebrow">
                  <MapPin size={12} aria-hidden="true" /> {PROPERTY.location}
                </p>
                <h1>
                  {PROPERTY.name.split(" ")[0]}{" "}
                  <em>{PROPERTY.name.split(" ").slice(1).join(" ")}</em>
                </h1>
                <p className="showroom-lead">
                  Explore {PROPERTY.tower} in real time—from the landscaped arrival plaza to furnished corner residences.
                </p>
              </div>
            )}

            {/* Compact Top-Left Breadcrumb When Inside Floors/Residences */}
            {mode > 0 && (
              <div className="showroom-stage-heading">
                <span>{modeName}</span>
                {tour < 0 && (
                  <button
                    type="button"
                    onClick={() => selectView((mode - 1) as ExplorerMode)}
                  >
                    <ArrowLeft size={14} /> Back
                  </button>
                )}
              </div>
            )}

            {mode === 0 && hoverFloor > 0 && tour < 0 && (
              <div className="showroom-hover">
                Floor {pad2(hoverFloor)} ·{" "}
                {floorAvailability.filter((home) => home.status === "Available").length} available
              </div>
            )}

            {mode === 1 && tour < 0 && (
              <div ref={markersRef} className="showroom-markers">
                {floorAvailability.map((home) => (
                  <button
                    key={home.id}
                    type="button"
                    hidden
                    data-unit={home.unit}
                    aria-label={`Explore residence ${home.id}, ${home.status}`}
                    data-status={home.status}
                    onClick={() => selectView(2, home.unit)}
                  >
                    {home.id}
                  </button>
                ))}
              </div>
            )}

            {visibleTour && (
              <div className="showroom-presentation" aria-label="Guided presentation">
                <p>
                  {tour + 1} / {TOUR_STOPS.length} · Guided presentation
                </p>
                <h2>{visibleTour.title}</h2>
                <div className="showroom-tour-progress" aria-hidden="true">
                  <div ref={progressBarRef} />
                </div>
                <div className="showroom-tour-actions">
                  {tour < TOUR_STOPS.length - 1 ? (
                    <>
                      <button type="button" onClick={toggleTourPlayback}>
                        {paused ? <Play size={14} /> : <Pause size={14} />}
                        {paused ? "Play" : "Pause"}
                      </button>
                      <button type="button" onClick={() => advanceTour()}>
                        Next <ArrowRight size={14} />
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => onBookUnit(activeResidence.id)}>
                      Book a site visit <ArrowUpRight size={15} />
                    </button>
                  )}
                  <button type="button" onClick={leaveTour}>
                    Exit
                  </button>
                </div>
              </div>
            )}

            {tour < 0 && mode === 3 && (
              <div className="showroom-walk-tools" aria-label="Walkthrough controls">
                {WALK_CONTROLS.map(({ name, Icon, axis, value }) => (
                  <button
                    key={name}
                    type="button"
                    title={name}
                    aria-label={name}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setVirtualMove({ [axis]: value });
                    }}
                    onLostPointerCapture={() => setVirtualMove({ [axis]: 0 })}
                    onKeyDown={(event) => {
                      if (event.key === " " || event.key === "Enter") {
                        event.preventDefault();
                        setVirtualMove({ [axis]: value });
                      }
                    }}
                    onKeyUp={() => setVirtualMove({ [axis]: 0 })}
                    onBlur={() => setVirtualMove({ [axis]: 0 })}
                  >
                    <Icon size={16} />
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* Slim Floating Top-Right Utility Controls */}
        <div className="showroom-stage-tools" aria-label="View controls">
          {mode !== 3 && !hudHidden && (
            <>
              <button
                type="button"
                title="Zoom in"
                aria-label="Zoom in"
                onClick={() => webglRef.current?.zoomBy(1.18)}
              >
                <Plus size={16} />
              </button>
              <button
                type="button"
                title="Zoom out"
                aria-label="Zoom out"
                onClick={() => webglRef.current?.zoomBy(0.85)}
              >
                <Minus size={16} />
              </button>
              <button
                type="button"
                title="Reset camera"
                aria-label="Reset camera"
                onClick={() => (mode === 0 ? showAngle("aerial") : selectView(mode))}
              >
                <RotateCcw size={15} />
              </button>
            </>
          )}
          <button
            type="button"
            title={hudHidden ? "Show controls (H)" : "Hide controls (H)"}
            aria-label={hudHidden ? "Show controls" : "Hide controls"}
            onClick={() => setHudHidden(!hudHidden)}
          >
            {hudHidden ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>
          <button
            type="button"
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>

        {/* Bottom Floating Dock (Matching Image 4 Frosted Apple-Studio Style) */}
        {!hudHidden && (
          <div className="showroom-bottom-dock">
            <div className="showroom-toolbar">
              <div
                role="group"
                aria-label={mode === 0 ? "Tower views" : "Residence controls"}
                className="showroom-views"
              >
                {mode === 0 &&
                  BLOCK_VIEWS.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={blockAngle === id}
                      onClick={() => showAngle(id)}
                    >
                      <Icon size={14} />
                      <span>{label}</span>
                    </button>
                  ))}
                {mode === 3 && (
                  <button
                    type="button"
                    aria-pressed={pointerLocked}
                    className="showroom-mouse-look"
                    onClick={requestFpsMouseLock}
                  >
                    <Crosshair size={14} /> Mouse look
                  </button>
                )}
                {mode === 3 &&
                  SUITE_ROOMS.map((room) => (
                    <button
                      key={room.id}
                      type="button"
                      aria-pressed={walkRoom.id === room.id}
                      onClick={() => jumpToRoom(room.id)}
                    >
                      {room.shortName}
                    </button>
                  ))}
                {mode === 1 && <span>Select a residence to inspect its floor plan</span>}
                {mode === 2 && (
                  <span>
                    Residence {activeResidence.id} · {activeResidence.aspect}
                  </span>
                )}
              </div>

              <div className="showroom-dock-divider" aria-hidden="true" />

              <div className="showroom-quick-sun" role="group" aria-label="Time of day">
                {(Object.keys(SUN_PRESETS) as SolarPresetKey[]).map((preset) => {
                  const Icon = SUN_ICONS[preset];
                  return (
                    <button
                      key={preset}
                      type="button"
                      title={SUN_PRESETS[preset].label}
                      aria-label={SUN_PRESETS[preset].shortLabel}
                      aria-pressed={sunPreset === preset}
                      onClick={() => onSunPresetChange(preset)}
                    >
                      <Icon size={14} />
                      {sunPreset === preset && (
                        <span className="hidden xl:inline">{SUN_PRESETS[preset].shortLabel}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <details className="showroom-settings">
                <summary aria-label="View settings">
                  <SlidersHorizontal size={14} />
                  <span className="hidden sm:inline">Settings</span>
                </summary>
                <div className="showroom-settings-panel">
                  <label htmlFor="showroom-quality">
                    Graphics quality
                    <select
                      id="showroom-quality"
                      name="graphicsQuality"
                      value={quality}
                      onChange={(event) => setQuality(event.target.value as GraphicsQuality)}
                    >
                      {GRAPHICS_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option === "auto"
                            ? "Automatic"
                            : option[0].toUpperCase() + option.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    aria-pressed={renderMode === "blueprint"}
                    onClick={() =>
                      setRenderMode(renderMode === "arch" ? "blueprint" : "arch")
                    }
                  >
                    <Layers size={15} /> Architectural wireframe
                  </button>
                  {mode === 0 && (
                    <button type="button" aria-pressed={spin} onClick={toggleSpin}>
                      <RefreshCw size={15} /> Auto rotate
                    </button>
                  )}
                </div>
              </details>
            </div>
          </div>
        )}

        {!hudHidden && renderStatus === "ready" && tour < 0 && (
          <p className="showroom-view-hint">
            {mode === 3
              ? "Drag to look around · WASD to walk"
              : zoomActive
              ? "Scroll to zoom · Click any floor"
              : "Drag to orbit"}
          </p>
        )}

        {!hudHidden && (
          <p className="showroom-disclosure">Concept visualization · Illustrative Palghar views</p>
        )}
      </div>

      {/* Right Floating Smoked-Glass Property Panel (Matching Image 4 Editorial Card) */}
      {!hudHidden && (
        <aside className="showroom-panel" aria-label="Property details and unit controls">
          <div className="showroom-panel-head">
            <div>
              <span className="showroom-panel-kicker">
                {PROPERTY.tower} · {PROPERTY.location}
              </span>
              <h2>{mode === 3 ? walkRoom.name : mode >= 2 ? `Residence ${activeResidence.id}` : PROPERTY.name}</h2>
            </div>
            {mode >= 2 && (
              <span className="showroom-status" data-status={activeResidence.status}>
                {activeResidence.status}
              </span>
            )}
          </div>

          <div className="showroom-selection">
            <nav aria-label="Explore property" className="showroom-steps">
              {MODE_LABELS.map((step) => (
                <button
                  key={step.id}
                  type="button"
                  aria-current={mode === step.id ? "step" : undefined}
                  onClick={() => selectView(step.id)}
                >
                  {step.label}
                </button>
              ))}
            </nav>

            {mode < 2 && (
              <div className="showroom-floor">
                <label htmlFor="showroom-floor">Floor level</label>
                <select
                  id="showroom-floor"
                  name="floorLevel"
                  value={floor}
                  onChange={(event) => selectView(1, flat, Number(event.target.value))}
                >
                  {Array.from({ length: PROPERTY.floors }, (_, index) => PROPERTY.floors - index).map(
                    (level) => (
                      <option key={level} value={level}>
                        Floor {pad2(level)}
                      </option>
                    )
                  )}
                </select>
              </div>
            )}

            {mode === 0 && (
              <>
                <dl className="showroom-tower-spec">
                  <div>
                    <dt>Tower</dt>
                    <dd>{PROPERTY.tower}</dd>
                  </div>
                  <div>
                    <dt>Levels</dt>
                    <dd>{PROPERTY.floors}</dd>
                  </div>
                  <div>
                    <dt>Residences</dt>
                    <dd>{RESIDENCES.length}</dd>
                  </div>
                </dl>
                <button
                  className="showroom-primary"
                  type="button"
                  onClick={() => selectView(1)}
                >
                  Explore floor {pad2(floor)} <ArrowUpRight size={16} />
                </button>
                <button className="showroom-link" type="button" onClick={startTour}>
                  <Play size={13} /> Guided presentation
                </button>
              </>
            )}

            {mode === 1 && (
              <div className="showroom-units" aria-label="Residences on this floor">
                {floorAvailability.map((home) => (
                  <button
                    key={home.id}
                    type="button"
                    data-highlighted={home.unit === hoverUnit || undefined}
                    onPointerEnter={() => {
                      setHoverUnit(home.unit);
                      webglRef.current?.setHover(floor, home.unit);
                    }}
                    onPointerLeave={() => {
                      setHoverUnit(0);
                      webglRef.current?.setHover(floor, 0);
                    }}
                    onClick={() => selectView(2, home.unit)}
                  >
                    <span>
                      <strong>Flat {home.id}</strong>{" "}
                      <small>
                        {home.aspect} · {home.carpetSqFt} sq ft
                      </small>
                    </span>
                    <span className="showroom-status" data-status={home.status}>
                      {home.status}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {mode >= 2 && (
              <>
                <dl className="showroom-home-spec">
                  <div>
                    <dt>Tower / Floor</dt>
                    <dd>
                      {PROPERTY.tower} · {pad2(floor)}
                    </dd>
                  </div>
                  <div>
                    <dt>Carpet Area</dt>
                    <dd>{activeResidence.carpetSqFt} sq ft</dd>
                  </div>
                  <div>
                    <dt>Configuration</dt>
                    <dd>
                      {activeResidence.bedrooms} BHK · {activeResidence.aspect}
                    </dd>
                  </div>
                  <div>
                    <dt>Demo Price</dt>
                    <dd>{formatINR(activeResidence.priceLakhs)}</dd>
                  </div>
                </dl>
                <label className="showroom-finish" htmlFor="showroom-finish">
                  <span>Interior package</span>
                  <select
                    id="showroom-finish"
                    name="interiorPackage"
                    value={interiorTheme}
                    onChange={(event) => setInteriorTheme(event.target.value as InteriorTheme)}
                  >
                    {INTERIOR_THEMES.map((theme) => (
                      <option key={theme.id} value={theme.id}>
                        {theme.label}
                      </option>
                    ))}
                  </select>
                </label>
                {mode === 2 && (
                  <button
                    className="showroom-primary"
                    type="button"
                    onClick={() => selectView(3)}
                  >
                    Walk inside residence <ArrowUpRight size={16} />
                  </button>
                )}
                {mode === 3 && (
                  <ApartmentMiniMap
                    unit={flat}
                    floor={floor}
                    playerLx={playerPos.lx}
                    playerLz={playerPos.lz}
                    yawRad={playerPos.yawRad}
                    activeRoomId={walkRoom.id}
                    onSelectRoom={jumpToRoom}
                  />
                )}
                <Link className="showroom-link" href={`/residences/${activeResidence.id}`}>
                  Full specification sheet <ArrowUpRight size={13} />
                </Link>
              </>
            )}

            {mode > 0 && (
              <p className="showroom-note">
                Pricing and availability shown are for demonstration.
              </p>
            )}
            <button
              type="button"
              className="showroom-book"
              onClick={() => onBookUnit(activeResidence.id)}
            >
              <Calendar size={14} aria-hidden="true" /> Book a site visit
            </button>
          </div>
        </aside>
      )}
    </section>
  );
}
