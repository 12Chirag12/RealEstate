"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Box,
  Building2,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Footprints,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sparkles,
  Square,
  Sun,
  Sunrise,
  Sunset,
  Waves,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatINR,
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
  SUN_PRESETS,
  type BlockCameraAngle,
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
  { id: 0, label: "Full Block" },
  { id: 1, label: "Floor Cutaway" },
  { id: 2, label: "Suite Orbit" },
  { id: 3, label: "Walk Inside" },
];

const BLOCK_VIEWS: readonly {
  id: BlockCameraAngle;
  label: string;
  Icon: typeof Building2;
}[] = [
  { id: "aerial", label: "Aerial", Icon: Building2 },
  { id: "podium", label: "Podium", Icon: Sparkles },
  { id: "pool", label: "Lap Pool", Icon: Waves },
  { id: "roof", label: "Sky Deck", Icon: Compass },
];

const SUN_ICONS: Record<SolarPresetKey, typeof Sun> = {
  morning: Sunrise,
  noon: Sun,
  golden: Sunset,
  dusk: Moon,
};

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
  const pinRef = useRef<HTMLButtonElement>(null);
  const markersRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<SVGSVGElement>(null);
  const coordsRef = useRef<HTMLDivElement>(null);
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
    const desktop = window.innerWidth >= 1024;
    const leftMin = desktop && st.mode === 0 ? Math.min(340, w * 0.25) : 24;

    const pinEl = pinRef.current;
    if (pinEl) {
      const targetFloor = st.hoverFloor || st.floor;
      const hidePin = st.mode !== 0 || st.spin || st.tour >= 0;
      pinEl.hidden = hidePin;
      if (!hidePin) {
        const [wx, wy, wz] = engine.getFloorEdgePoint(targetFloor);
        const [px, py] = engine.projectWorld(wx, wy, wz);
        const minX = leftMin + 92;
        const arm = Math.min(desktop ? 68 : 22, px - minX);
        if (arm < 6 || py < 95 || py > h - 85 || px > w - 40) {
          pinEl.hidden = true;
        } else {
          pinEl.textContent = `Floor ${pad2(targetFloor)}`;
          pinEl.style.left = `${px - arm}px`;
          pinEl.style.top = `${py}px`;
          pinEl.style.setProperty("--arm", `${arm}px`);
        }
      }
    }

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
          el.hidden = px < 28 || px > w - 28 || py < 90 || py > h - 85;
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
    st.tourElapsed = 0;
    st.paused = false;
    st.tour += 1;
    if (st.tour > 4) {
      st.tour = -1;
      setTour(-1);
      setPaused(false);
      navigateTo(0, st.flat);
      return;
    }
    setTour(st.tour);
    setPaused(false);

    if (st.tour === 0) navigateTo(0, 1);
    else if (st.tour === 1) navigateTo(1, 1);
    else if (st.tour === 2) navigateTo(2, 1);
    else if (st.tour === 3) navigateTo(3, 1, st.floor, "living");
    else if (st.tour === 4) navigateTo(3, 1, st.floor, "balcony");
  }, [navigateTo]);

  // Initialize Three.js WebGL Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const engine = new AranyaWebGLScene(canvas);
    webglRef.current = engine;
    engine.setSunPreset(sunPreset);
    engine.setRenderMode(renderMode);
    engine.setView(0, stateRef.current.floor, 1, { immediate: true });

    engine.onOrbitChange = ({ azimuth, zoom }) => {
      if (needleRef.current) {
        needleRef.current.style.transform = `rotate(${-azimuth}rad)`;
      }
      if (coordsRef.current) {
        const deg = (((azimuth * 180) / Math.PI) % 360 + 360) % 360;
        coordsRef.current.textContent = `AZ ${deg.toFixed(0)}° · ZM ${zoom.toFixed(2)}x`;
      }
      syncFloatingOverlays();
    };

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
        } else if (e.key >= "1" && e.key <= "6") {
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
    window.addEventListener("blur", () => engine.clearInputs());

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
      const dt = Math.min(100, now - st.lastTick);
      st.lastTick = now;

      if (st.tour >= 0 && !st.paused) {
        st.tourElapsed += dt;
        const limit = st.tour >= 3 ? 5600 : 4600;
        if (progressBarRef.current) {
          progressBarRef.current.style.width = `${Math.min(100, (st.tourElapsed / limit) * 100)}%`;
        }
        if (st.tour === 3 || st.tour === 4) {
          engine.lookBy(dt * 0.00018, 0);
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
    }
  };

  const setVirtualMove = (patch: Partial<{ forward: number; strafe: number; yaw: number }>) => {
    leaveTour();
    webglRef.current?.setVirtualInput(patch);
  };

  return (
    <section
      id="spatial-twin"
      aria-label="Interactive 3D architectural simulation and apartment walkthrough"
      className="relative flex min-h-screen flex-col overflow-x-clip bg-[#f3f6fc]"
    >
      <div
        ref={stageRef}
        className="studio-stage-bg relative min-h-[620px] flex-1 overflow-hidden lg:h-screen lg:min-h-[700px]"
      >
        <div
          className="spatial-floor-grid pointer-events-none absolute -inset-x-[18%] bottom-[-8%] top-[28%] opacity-60"
          aria-hidden="true"
        />

        {/* Real-Time Three.js WebGL Canvas */}
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
          aria-label="Aranya Residences real-time 3D WebGL block and apartment walkthrough"
          onPointerDown={(e) => {
            const canvas = canvasRef.current;
            const engine = webglRef.current;
            if (!canvas || !engine) return;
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
            setZoomActive(stateRef.current.zoomEngaged);
            setHoverFloor(0);
            setHoverUnit(0);
            webglRef.current?.setHover(0, 0);
            webglRef.current?.setHoveredWaypoint(null);
          }}
          onPointerCancel={() => {
            stateRef.current.drag = null;
          }}
        />

        {/* Floating Floor Pin (Full Block Mode) */}
        <button
          ref={pinRef}
          type="button"
          hidden
          onClick={() => {
            leaveTour();
            navigateTo(1, flat, hoverFloor || floor);
          }}
          className="spatial-pin font-mono-tech absolute z-[3] whitespace-nowrap rounded-xl border border-white/80 bg-[#0b1222] px-3.5 py-2 text-xs font-semibold text-white shadow-xl transition-[left,top] duration-150 ease-out"
        />

        {/* Floor-Level Unit Bubbles (Mode 1) */}
        <div ref={markersRef} className="pointer-events-none absolute inset-0 z-[3]">
          {mode === 1 &&
            [1, 2, 3, 4].map((n) => (
              <div
                key={n}
                data-unit={n}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full border border-[#0b1222]/25 bg-white/95 p-1 shadow-[0_10px_28px_rgba(11,18,34,0.16)] backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={() => {
                    leaveTour();
                    navigateTo(2, n);
                  }}
                  className={`font-mono-tech rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                    hoverUnit === n
                      ? "bg-[#2563eb] text-white"
                      : "text-[#0b1222] hover:bg-[#eff6ff]"
                  }`}
                >
                  {floor * 100 + n}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    leaveTour();
                    navigateTo(3, n, floor, "living");
                  }}
                  aria-label={`Walk inside Flat ${floor * 100 + n}`}
                  title={`Walk inside Flat ${floor * 100 + n}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0b1222] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#2563eb]"
                >
                  <Footprints className="h-3 w-3 text-[#38bdf8]" aria-hidden="true" />
                  <span>Walk</span>
                </button>
              </div>
            ))}
        </div>

        {/* Center Crosshair when FPS Pointer Lock is active */}
        {mode === 3 && pointerLocked && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
          >
            <div className="h-2.5 w-2.5 rounded-full border-2 border-white bg-[#2563eb]/90 shadow-[0_0_12px_#2563eb]" />
          </div>
        )}

        {/* Top Floating 3D Controls Console */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute left-4 right-4 top-[78px] z-[6] flex flex-wrap items-center justify-between gap-2 lg:left-8 lg:right-8 lg:top-[84px]"
        >
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {/* 4-Stage Spatial View Switcher */}
            <div
              role="group"
              aria-label="Simulation stage"
              className="hud-glass inline-flex items-center gap-0.5 rounded-full p-1"
            >
              {MODE_LABELS.map((item) => {
                const active = mode === item.id;
                const displayLabel =
                  item.id === 1
                    ? `Floor ${pad2(floor)}`
                    : item.id === 2
                    ? `Flat ${activeResidence.id}`
                    : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      leaveTour();
                      navigateTo(item.id, flat, floor, item.id === 3 ? "living" : undefined);
                    }}
                    className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-colors sm:text-xs ${
                      active
                        ? "text-white"
                        : item.id === 3
                        ? "text-[#2563eb] hover:bg-[#eff6ff]"
                        : "text-[#475569] hover:text-[#0b1222]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="stage-mode-pill"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                        className={`absolute inset-0 rounded-full shadow-sm ${
                          item.id === 3
                            ? "bg-gradient-to-r from-[#2563eb] to-[#0284c7]"
                            : "bg-[#0b1222]"
                        }`}
                      />
                    )}
                    {item.id === 3 && (
                      <Footprints className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span className="relative z-10">{displayLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Solar Time Presets with Atmospheric Icons */}
            <div
              role="group"
              aria-label="Solar time of day"
              className="hud-glass hidden items-center gap-0.5 rounded-full p-1 sm:inline-flex"
            >
              {(Object.keys(SUN_PRESETS) as SolarPresetKey[]).map((key) => {
                const active = sunPreset === key;
                const SunIcon = SUN_ICONS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSunPresetChange(key)}
                    className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active ? "text-white" : "text-[#475569] hover:text-[#0b1222]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sun-pill-bg"
                        transition={{ type: "spring", stiffness: 360, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-[#0b1222]"
                      />
                    )}
                    <SunIcon
                      className={`relative z-10 h-3 w-3 ${active ? "text-[#38bdf8]" : "text-[#64748b]"}`}
                      aria-hidden="true"
                    />
                    <span className="relative z-10">{SUN_PRESETS[key].shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Render Mode Toggle */}
            <div
              role="group"
              aria-label="Visualization style"
              className="hud-glass hidden items-center gap-0.5 rounded-full p-1 md:inline-flex"
            >
              {(
                [
                  { id: "arch", label: "3D Studio" },
                  { id: "blueprint", label: "CAD Edges" },
                ] as const
              ).map((item) => {
                const active = renderMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRenderMode(item.id)}
                    className={`relative rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active ? "text-white" : "text-[#475569] hover:text-[#0b1222]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="render-pill-bg"
                        transition={{ type: "spring", stiffness: 360, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-[#2563eb]"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {mode === 3 && (
              <button
                type="button"
                onClick={requestFpsMouseLock}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all ${
                  pointerLocked
                    ? "hud-glass-dark border-[#06b6d4]/60 text-white"
                    : "hud-glass text-[#1d4ed8] hover:border-[#2563eb]/40"
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{pointerLocked ? "Esc to Unlock" : "FPS Look (M)"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (tour >= 0) leaveTour();
                else advanceTour();
              }}
              className={`hud-glass inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 text-xs font-semibold transition-colors ${
                tour >= 0
                  ? "border-[#2563eb] text-[#1d4ed8]"
                  : "text-[#0b1222] hover:border-[#2563eb]/35"
              }`}
            >
              {tour >= 0 ? (
                <>
                  <Square className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
                  <span>End Tour</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current text-[#2563eb]" aria-hidden="true" />
                  <span>Guided Tour</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="hud-glass inline-flex h-[38px] w-[38px] items-center justify-center rounded-full text-[#0b1222] hover:text-[#2563eb]"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </motion.div>

        {/* Box-Free Floating Spatial Typography on Left (Mode 0: Full Block) */}
        <AnimatePresence>
          {mode === 0 && (
            <motion.div
              key="spatial-left-typography"
              initial={{ opacity: 0, x: -18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none hidden lg:absolute lg:bottom-24 lg:left-8 lg:z-[4] lg:flex lg:max-w-[380px] lg:flex-col"
            >
              <div className="hud-glass mb-4 inline-flex w-fit items-center gap-2.5 rounded-full px-3.5 py-1.5">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#2563eb] shadow-[0_0_10px_#2563eb]" />
                <span className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#0b1222]">
                  Tower A · +{activeResidence.elevationM}m · {activeResidence.tier}
                </span>
              </div>

              <h1 className="text-[48px] font-bold leading-[0.96] tracking-[-0.04em] text-[#0b1222] xl:text-[58px]">
                Aranya
                <span className="font-serif-display block bg-gradient-to-r from-[#2563eb] via-[#0284c7] to-[#06b6d4] bg-clip-text font-normal italic text-transparent">
                  Residences
                </span>
              </h1>

              <p className="mt-4 border-l-2 border-[#2563eb]/45 pl-3.5 text-[13.5px] leading-relaxed text-[#475569]">
                Orbit the entire coastal block in photorealistic PBR WebGL, inspect any floorplate, or step directly inside a corner 2 BHK suite.
              </p>

              <div className="font-mono-tech mt-5 flex items-center gap-4 border-t border-[#0b1222]/10 pt-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#0b1222]">
                <span>
                  12 <em className="not-italic text-[#64748b]">Levels</em>
                </span>
                <span className="text-[#0b1222]/20">/</span>
                <span>
                  48 <em className="not-italic text-[#64748b]">Suites</em>
                </span>
                <span className="text-[#0b1222]/20">/</span>
                <span className="text-[#2563eb]">PBR Walkthrough</span>
              </div>

              {/* Dual Action Spatial Pill Dock */}
              <div className="pointer-events-auto mt-5 flex flex-wrap items-center gap-2.5">
                <div className="hud-glass-dark inline-flex items-center gap-1 rounded-full p-1 text-white">
                  <button
                    type="button"
                    aria-label="Previous floor"
                    onClick={() => {
                      const nextF = floor > 1 ? floor - 1 : 12;
                      stateRef.current.floor = nextF;
                      setFloor(nextF);
                      webglRef.current?.setHover(nextF, 0);
                      syncFloatingOverlays();
                    }}
                    className="grid h-8 w-8 place-items-center rounded-full text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      leaveTour();
                      navigateTo(1, flat, floor);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/12 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                    <span>Floor {pad2(floor)}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next floor"
                    onClick={() => {
                      const nextF = floor < 12 ? floor + 1 : 1;
                      stateRef.current.floor = nextF;
                      setFloor(nextF);
                      webglRef.current?.setHover(nextF, 0);
                      syncFloatingOverlays();
                    }}
                    className="grid h-8 w-8 place-items-center rounded-full text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    leaveTour();
                    navigateTo(3, flat, floor, "living");
                  }}
                  className="btn-shiny inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[#2563eb] to-[#0284c7] px-4.5 text-xs font-semibold text-white shadow-[0_14px_32px_rgba(37,99,235,0.36)] transition-transform hover:scale-[1.02]"
                >
                  <Footprints className="h-4 w-4" aria-hidden="true" />
                  <span>Walk Flat {activeResidence.id}</span>
                </button>
              </div>

              {/* Game Camera Angle Selector Capsule for Full Block Exploration */}
              <div className="hud-glass pointer-events-auto mt-3 inline-flex w-fit items-center gap-1 rounded-full p-1">
                {BLOCK_VIEWS.map((view) => {
                  const active = blockAngle === view.id;
                  const ViewIcon = view.Icon;
                  return (
                    <button
                      key={view.id}
                      type="button"
                      onClick={() => {
                        leaveTour();
                        setSpin(false);
                        stateRef.current.spin = false;
                        setBlockAngle(view.id);
                        webglRef.current?.focusBlockAngle(view.id);
                      }}
                      className={`font-mono-tech inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider transition-all ${
                        active
                          ? "bg-[#2563eb] text-white shadow-xs"
                          : "text-[#475569] hover:bg-white hover:text-[#0b1222]"
                      }`}
                    >
                      <ViewIcon className="h-3 w-3" aria-hidden="true" />
                      <span>{view.label}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Right-Edge Sculpted 3D Elevation Floor Scrubber (Mode 0) */}
        <AnimatePresence>
          {mode === 0 && (
            <motion.aside
              key="block-floor-rail"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Tower A 12-floor quick selector"
              className="hud-glass pointer-events-auto absolute right-4 top-1/2 z-[5] hidden w-[132px] -translate-y-1/2 flex-col gap-1.5 rounded-[22px] p-2.5 transition-transform duration-300 hover:[transform:translateY(-50%)_perspective(950px)_rotateY(-4deg)] [transform:translateY(-50%)_perspective(950px)_rotateY(-8deg)] md:flex lg:right-8"
            >
              {(() => {
                const displayF = hoverFloor || floor;
                const displayRes = getResidenceByFloorUnit(displayF, flat || 1);
                return (
                  <div className="mb-1 border-b border-[#0b1222]/10 px-1.5 pb-2">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="font-mono-tech font-bold uppercase tracking-[0.14em] text-[#2563eb]">
                        Level {pad2(displayF)}
                      </span>
                      <span className="font-mono-tech font-semibold text-[#64748b]">
                        +{displayRes.elevationM}m
                      </span>
                    </div>
                    <span className="mt-0.5 block text-[11px] font-semibold text-[#0b1222]">
                      From {formatINR(displayRes.priceLakhs)}
                    </span>
                  </div>
                );
              })()}

              <div className="flex flex-col gap-0.5">
                {Array.from({ length: 12 }, (_, idx) => 12 - idx).map((lvl) => {
                  const isSelected = floor === lvl;
                  const isHovered = hoverFloor === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onMouseEnter={() => {
                        stateRef.current.hoverFloor = lvl;
                        setHoverFloor(lvl);
                        webglRef.current?.setHover(lvl, 0);
                        syncFloatingOverlays();
                      }}
                      onMouseLeave={() => {
                        stateRef.current.hoverFloor = 0;
                        setHoverFloor(0);
                        webglRef.current?.setHover(0, 0);
                        syncFloatingOverlays();
                      }}
                      onClick={() => {
                        leaveTour();
                        navigateTo(1, flat, lvl);
                      }}
                      className={`font-mono-tech flex h-6 w-full items-center justify-between rounded-lg px-2 text-[10px] font-bold transition-all ${
                        isSelected
                          ? "bg-[#0b1222] text-white shadow-xs"
                          : isHovered
                          ? "bg-[#eff6ff] text-[#2563eb]"
                          : "text-[#64748b] hover:bg-white/80 hover:text-[#0b1222]"
                      }`}
                    >
                      <span>F{pad2(lvl)}</span>
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`h-1 rounded-full transition-all ${
                            isSelected
                              ? "w-5 bg-[#38bdf8]"
                              : isHovered
                              ? "w-4 bg-[#2563eb]"
                              : "w-2 bg-[#cbd5e1]"
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Bottom 4-Suite Comparison Dock in Floor Cutaway Mode (Mode 1) */}
        <AnimatePresence>
          {mode === 1 && (
            <motion.div
              key={`floor-slice-dock-${floor}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 14 }}
              transition={{ duration: 0.28 }}
              className="pointer-events-none absolute bottom-18 left-4 right-4 z-[6] hidden justify-center md:flex lg:bottom-20 lg:left-8 lg:right-8"
            >
              <div className="hud-glass pointer-events-auto flex flex-wrap items-center gap-2 rounded-[22px] p-2">
                <div className="flex items-center gap-1 rounded-2xl bg-[#0b1222] px-2.5 py-2 text-white">
                  <button
                    type="button"
                    aria-label="Floor down"
                    onClick={() => navigateTo(1, flat, floor > 1 ? floor - 1 : 12)}
                    className="grid h-6 w-6 place-items-center rounded-full hover:bg-white/15"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <div className="px-1 text-center">
                    <span className="font-mono-tech block text-[11px] font-bold">
                      Floor {pad2(floor)}
                    </span>
                    <span className="font-mono-tech block text-[9px] text-[#38bdf8]">
                      +{activeResidence.elevationM}m
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Floor up"
                    onClick={() => navigateTo(1, flat, floor < 12 ? floor + 1 : 1)}
                    className="grid h-6 w-6 place-items-center rounded-full hover:bg-white/15"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {[1, 2, 3, 4].map((u) => {
                  const res = getResidenceByFloorUnit(floor, u);
                  const active = flat === u || hoverUnit === u;
                  return (
                    <div
                      key={u}
                      onMouseEnter={() => {
                        setHoverUnit(u);
                        webglRef.current?.setHover(floor, u);
                      }}
                      onMouseLeave={() => {
                        setHoverUnit(0);
                        webglRef.current?.setHover(floor, 0);
                      }}
                      className={`flex items-center gap-2.5 rounded-2xl border px-3 py-1.5 transition-all ${
                        active
                          ? "border-[#2563eb]/45 bg-white shadow-xs"
                          : "border-transparent bg-white/55 hover:bg-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          leaveTour();
                          navigateTo(2, u, floor);
                        }}
                        className="text-left"
                      >
                        <span className="font-mono-tech block text-xs font-bold text-[#0b1222]">
                          {res.id}{" "}
                          <em className="not-italic text-[10px] font-medium text-[#2563eb]">
                            {res.aspect}
                          </em>
                        </span>
                        <span className="block text-[10.5px] text-[#64748b]">
                          {res.carpetSqFt} sf · {formatINR(res.priceLakhs)}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Walk inside Flat ${res.id}`}
                        onClick={() => {
                          leaveTour();
                          navigateTo(3, u, floor, "living");
                        }}
                        className="grid h-7 w-7 place-items-center rounded-full bg-[#0b1222] text-white transition-colors hover:bg-[#2563eb]"
                      >
                        <Footprints className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3D Game Walkthrough HUD Overlay (Mode 3) */}
        <AnimatePresence>
          {mode === 3 && (
            <>
              {/* Subtle Viewport Corner Reticle Ticks */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 z-[3] hidden lg:block"
              >
                <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[#0b1222]/20" />
                <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[#0b1222]/20" />
                <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#0b1222]/20" />
                <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#0b1222]/20" />
              </div>

              {/* Top-Left 3D Room Telemetry & Wing Switcher */}
              <motion.div
                key="walk-room-telemetry"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.28 }}
                className="hud-glass pointer-events-auto absolute left-4 top-[134px] z-[5] w-[min(328px,calc(100vw-32px))] rounded-[22px] p-4 transition-transform duration-300 hover:[transform:perspective(950px)_rotateX(2deg)_rotateY(2deg)] [transform:perspective(950px)_rotateX(4deg)_rotateY(6deg)] lg:left-8"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2563eb]">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#2563eb] shadow-[0_0_8px_#2563eb]" />
                    Inside Flat {activeResidence.id}
                  </span>
                  <span className="font-mono-tech rounded-full bg-[#eff6ff] px-2 py-0.5 text-[10px] font-semibold text-[#1d4ed8]">
                    +{activeResidence.elevationM} m
                  </span>
                </div>

                <h2 className="font-serif-display mt-2 text-[26px] leading-[1.08] text-[#0b1222]">
                  {walkRoom.name}
                </h2>
                <p className="mt-1 text-xs font-medium text-[#0284c7]">
                  {walkRoom.areaSqFt} sq.ft · {walkRoom.dimensions} · {activeResidence.aspect} Wing
                </p>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#475569]">
                  {walkRoom.description}
                </p>

                {/* Floor & Wing Switcher while standing inside */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#0b1222]/10 pt-3">
                  <div className="inline-flex items-center gap-1 rounded-full bg-white/85 p-0.5 shadow-inner">
                    <button
                      type="button"
                      aria-label="Floor down"
                      onClick={() => navigateTo(3, flat, floor > 1 ? floor - 1 : 12, walkRoom.id)}
                      className="grid h-7 w-7 place-items-center rounded-full text-[#0b1222] hover:bg-[#eff6ff]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono-tech px-1.5 text-[11px] font-bold text-[#0b1222]">
                      Fl {pad2(floor)}
                    </span>
                    <button
                      type="button"
                      aria-label="Floor up"
                      onClick={() => navigateTo(3, flat, floor < 12 ? floor + 1 : 1, walkRoom.id)}
                      className="grid h-7 w-7 place-items-center rounded-full text-[#0b1222] hover:bg-[#eff6ff]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-1">
                    {[1, 2, 3, 4].map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => navigateTo(3, u, floor, walkRoom.id)}
                        className={`font-mono-tech rounded-full px-2.5 py-1 text-[10px] font-bold transition-all ${
                          flat === u
                            ? "bg-[#0b1222] text-white shadow-xs"
                            : "bg-white/80 text-[#475569] hover:bg-[#eff6ff] hover:text-[#2563eb]"
                        }`}
                      >
                        0{u}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>

              {/* Top-Right 3D Interactive Mini-Map Radar */}
              <motion.div
                key="walk-minimap"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.28 }}
                className="pointer-events-none absolute right-4 top-[134px] z-[5] hidden sm:block lg:right-8"
              >
                <ApartmentMiniMap
                  unit={flat}
                  floor={floor}
                  playerLx={playerPos.lx}
                  playerLz={playerPos.lz}
                  yawRad={playerPos.yawRad}
                  activeRoomId={walkRoom.id}
                  onSelectRoom={jumpToRoom}
                />
              </motion.div>

              {/* Bottom Room Teleport Pills + Sculpted Orbital Walk Pad */}
              <motion.div
                key="walk-bottom-dock"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none absolute bottom-16 left-4 right-4 z-[6] flex flex-wrap items-end justify-between gap-3 lg:bottom-20 lg:left-8 lg:right-8"
              >
                {/* Room Quick-Jump Pills */}
                <div className="hud-glass pointer-events-auto flex flex-wrap items-center gap-1 rounded-full p-1.5">
                  {SUITE_ROOMS.map((room, idx) => {
                    const active = walkRoom.id === room.id;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => jumpToRoom(room.id)}
                        className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                          active ? "text-white" : "text-[#475569] hover:text-[#0b1222]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="walk-room-active-pill"
                            transition={{ type: "spring", stiffness: 360, damping: 28 }}
                            className="absolute inset-0 rounded-full bg-gradient-to-r from-[#2563eb] to-[#0284c7] shadow-xs"
                          />
                        )}
                        <span className="font-mono-tech relative z-10 text-[9px] opacity-75">
                          {idx + 1}
                        </span>
                        <span className="relative z-10">{room.shortName}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Sculpted Orbital Touch / Mouse Walk Pad */}
                <div className="hud-glass pointer-events-auto flex items-center gap-2.5 rounded-full p-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Turn left"
                      onPointerDown={() => setVirtualMove({ yaw: 1 })}
                      onPointerUp={() => setVirtualMove({ yaw: 0 })}
                      onPointerLeave={() => setVirtualMove({ yaw: 0 })}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white/90 text-[#0b1222] shadow-2xs hover:bg-[#eff6ff] hover:text-[#2563eb]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Turn right"
                      onPointerDown={() => setVirtualMove({ yaw: -1 })}
                      onPointerUp={() => setVirtualMove({ yaw: 0 })}
                      onPointerLeave={() => setVirtualMove({ yaw: 0 })}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white/90 text-[#0b1222] shadow-2xs hover:bg-[#eff6ff] hover:text-[#2563eb]"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 items-center justify-items-center gap-1 rounded-full bg-[#0b1222]/5 p-1">
                    <span />
                    <button
                      type="button"
                      aria-label="Walk forward"
                      onPointerDown={() => setVirtualMove({ forward: 1 })}
                      onPointerUp={() => setVirtualMove({ forward: 0 })}
                      onPointerLeave={() => setVirtualMove({ forward: 0 })}
                      className="grid h-7 w-7 place-items-center rounded-full bg-[#0b1222] text-white shadow-xs hover:bg-[#2563eb]"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <span />
                    <button
                      type="button"
                      aria-label="Strafe left"
                      onPointerDown={() => setVirtualMove({ strafe: -1 })}
                      onPointerUp={() => setVirtualMove({ strafe: 0 })}
                      onPointerLeave={() => setVirtualMove({ strafe: 0 })}
                      className="grid h-7 w-7 place-items-center rounded-full bg-white text-[#0b1222] shadow-2xs hover:bg-[#eff6ff]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="h-2 w-2 rounded-full bg-[#2563eb]/45" aria-hidden="true" />
                    <button
                      type="button"
                      aria-label="Strafe right"
                      onPointerDown={() => setVirtualMove({ strafe: 1 })}
                      onPointerUp={() => setVirtualMove({ strafe: 0 })}
                      onPointerLeave={() => setVirtualMove({ strafe: 0 })}
                      className="grid h-7 w-7 place-items-center rounded-full bg-white text-[#0b1222] shadow-2xs hover:bg-[#eff6ff]"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <span />
                    <button
                      type="button"
                      aria-label="Walk backward"
                      onPointerDown={() => setVirtualMove({ forward: -1 })}
                      onPointerUp={() => setVirtualMove({ forward: 0 })}
                      onPointerLeave={() => setVirtualMove({ forward: 0 })}
                      className="grid h-7 w-7 place-items-center rounded-full bg-white text-[#0b1222] shadow-2xs hover:bg-[#eff6ff]"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <span />
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Guided Tour Bar */}
        {tour >= 0 && (
          <div className="hud-glass absolute bottom-[84px] left-4 z-[7] flex items-center gap-3 overflow-hidden rounded-full px-4 py-2 text-xs font-semibold text-[#0b1222] lg:left-8">
            <button
              type="button"
              onClick={() => {
                const next = !stateRef.current.paused;
                stateRef.current.paused = next;
                setPaused(next);
              }}
              aria-label={paused ? "Resume tour" : "Pause tour"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#eff6ff] text-[#2563eb]"
            >
              {paused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <span>
              {
                [
                  "Tower A Full Block",
                  `Floor ${pad2(floor)} Cutaway`,
                  `Residence ${activeResidence.id} Orbit`,
                  `Walking Inside Flat ${activeResidence.id}`,
                  "Sky Deck Balcony View",
                ][tour]
              }
            </span>
            <button
              type="button"
              onClick={advanceTour}
              className="rounded-full bg-[#0b1222] px-3.5 py-1.5 text-white hover:bg-[#1e293b]"
            >
              {tour === 4 ? "Finish" : "Next"}
            </button>
            <div
              ref={progressBarRef}
              className="absolute bottom-0 left-0 h-[3px] bg-gradient-to-r from-[#2563eb] to-[#06b6d4]"
            />
          </div>
        )}

        {/* Stage Bottom Controls */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute bottom-4 left-4 right-4 z-[6] flex items-center justify-between gap-3 lg:bottom-5 lg:left-8 lg:right-8"
        >
          <div className="pointer-events-auto flex items-center gap-2.5">
            <div
              title="Orientation compass"
              className="hud-glass grid h-11 w-11 place-items-center rounded-full text-[#0b1222]"
            >
              <svg ref={needleRef} viewBox="0 0 40 40" className="h-7 w-7" aria-hidden="true">
                <text
                  x="20"
                  y="9"
                  fontSize="11"
                  fontWeight="700"
                  fill="currentColor"
                  textAnchor="middle"
                >
                  N
                </text>
                <path fill="#2563eb" d="M20 12 14 32 20 27Z" />
                <path d="M20 12 26 32 20 27Z" stroke="currentColor" strokeWidth="1.3" fill="none" />
              </svg>
            </div>

            {mode !== 3 && (
              <div
                role="group"
                aria-label="Camera controls"
                className="hud-glass inline-flex items-center rounded-full p-1"
              >
                <button
                  type="button"
                  onClick={() => webglRef.current?.zoomBy(0.85)}
                  aria-label="Zoom out"
                  title="Zoom out"
                  className="grid h-9 w-9 place-items-center rounded-full text-[#0b1222] hover:bg-[#eff6ff] hover:text-[#2563eb]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => webglRef.current?.zoomBy(1.18)}
                  aria-label="Zoom in"
                  title="Zoom in"
                  className="grid h-9 w-9 place-items-center rounded-full text-[#0b1222] hover:bg-[#eff6ff] hover:text-[#2563eb]"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <span className="mx-1 h-5 w-px bg-[#0b1222]/12" aria-hidden="true" />
                <button
                  type="button"
                  onClick={toggleSpin}
                  aria-label="Auto rotate"
                  aria-pressed={spin}
                  title="Auto rotate"
                  className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
                    spin
                      ? "bg-[#2563eb] text-white"
                      : "text-[#0b1222] hover:bg-[#eff6ff] hover:text-[#2563eb]"
                  }`}
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    leaveTour();
                    setBlockAngle("aerial");
                    if (mode === 0) {
                      webglRef.current?.focusBlockAngle("aerial");
                    } else {
                      navigateTo(mode, flat, floor);
                    }
                  }}
                  aria-label="Reset camera"
                  title="Reset camera"
                  className="grid h-9 w-9 place-items-center rounded-full text-[#0b1222] hover:bg-[#eff6ff] hover:text-[#2563eb]"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            )}

            <span
              className={`hud-glass hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-colors xl:inline-flex ${
                mode === 3 || zoomActive ? "border-[#2563eb]/35 text-[#1d4ed8]" : "text-[#475569]"
              }`}
            >
              {mode === 3 ? (
                <>
                  <Compass className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
                  <span>WASD / Arrows: Walk · Drag or FPS Look · Click glowing floor rings</span>
                </>
              ) : zoomActive ? (
                <>
                  <MousePointerClick className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
                  <span>3D Zoom Active · Scroll to zoom · Click floor to slice</span>
                </>
              ) : (
                <>
                  <Hand className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
                  <span>Drag to orbit · Point on tower to zoom · Click Walk Inside</span>
                </>
              )}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {mode > 0 && (
              <div className="flex items-center gap-2">
                <Link
                  href={`/residences/${activeResidence.id}`}
                  className="hud-glass inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-[#0b1222] hover:border-[#2563eb]/35"
                >
                  <span>Dossier</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => onBookUnit(activeResidence.id)}
                  className="btn-shiny inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#2563eb] to-[#0284c7] px-4 text-xs font-semibold text-white shadow-sm"
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Book Flat {activeResidence.id}</span>
                </button>
              </div>
            )}

            <motion.a
              href="#architecture"
              aria-label="Scroll to architecture section"
              animate={{ y: [0, 4, 0] }}
              transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
              className="hud-glass hidden h-9 w-9 items-center justify-center rounded-full text-[#0b1222] hover:text-[#2563eb] lg:inline-flex"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </motion.a>
            <div
              ref={coordsRef}
              className="hud-glass font-mono-tech hidden rounded-full px-3 py-2 text-[11px] font-medium text-[#64748b] sm:block"
            >
              AZ 32° · ZM 1.00x
            </div>
          </div>
        </motion.div>
      </div>

      {/* Mobile Compact Editorial Strip (below lg only) */}
      <div className="border-t border-[#0b1222]/10 bg-white/95 px-4 py-4 backdrop-blur-xl lg:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#2563eb]">
              19.6967° N · Palghar, MH
            </span>
            <p className="text-2xl font-bold text-[#0b1222]">
              Aranya{" "}
              <span className="font-serif-display font-normal italic text-[#2563eb]">
                Residences
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                leaveTour();
                navigateTo(1, flat, floor);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0b1222]/15 bg-[#f4f6fb] px-3.5 py-2 text-xs font-semibold text-[#0b1222]"
            >
              <Box className="h-3.5 w-3.5 text-[#2563eb]" />
              <span>Floor {pad2(floor)}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                leaveTour();
                navigateTo(3, flat, floor, "living");
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2563eb] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Footprints className="h-3.5 w-3.5" />
              <span>Walk Flat {activeResidence.id}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Floating 3D Residence Showcase Card when orbiting a single suite (Mode 2) */}
      <AnimatePresence>
        {mode === 2 && (
          <motion.div
            key={`hud-context-${mode}-${activeResidence.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.24 }}
            className="hud-glass mx-4 my-3 flex flex-wrap items-center justify-between gap-4 rounded-[24px] p-4 lg:absolute lg:bottom-20 lg:left-8 lg:z-[5] lg:m-0 lg:min-w-[440px] lg:[transform:perspective(950px)_rotateX(3deg)_rotateY(4deg)]"
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  leaveTour();
                  navigateTo(1, flat, floor);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#0b1222]/12 bg-white px-3.5 text-xs font-semibold text-[#0b1222] shadow-2xs hover:bg-[#eff6ff]"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
                <span>Floor {pad2(floor)}</span>
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <strong className="font-mono-tech text-sm font-bold text-[#0b1222]">
                    Flat {activeResidence.id}
                  </strong>
                  <span className="font-mono-tech rounded-full bg-[#eff6ff] px-2 py-0.5 text-[10px] font-bold text-[#2563eb]">
                    {activeResidence.aspect}
                  </span>
                </div>
                <span className="mt-0.5 block text-xs text-[#475569]">
                  {activeResidence.carpetSqFt} sq.ft · +{activeResidence.elevationM}m ·{" "}
                  <strong className="font-semibold text-[#0b1222]">
                    {formatINR(activeResidence.priceLakhs)}
                  </strong>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                leaveTour();
                navigateTo(3, flat, floor, "living");
              }}
              className="btn-shiny inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[#2563eb] to-[#0284c7] px-4 text-xs font-semibold text-white shadow-[0_12px_28px_rgba(37,99,235,0.34)] transition-transform hover:scale-[1.02]"
            >
              <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Walk Inside</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
