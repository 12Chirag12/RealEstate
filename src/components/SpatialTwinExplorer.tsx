"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatINR,
  getResidenceByFloorUnit,
  pad2,
  type RenderMode,
  type SolarPresetKey,
} from "@/data/residences";
import { AranyaEngine3D, SUN_PRESETS } from "@/lib/aranyaEngine";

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

const CENTERS: readonly [number, number][] = [
  [0, 0],
  [-6.8, 5.05],
  [6.8, 5.05],
  [6.8, -5.05],
  [-6.8, -5.05],
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

interface MovingState {
  start: number[];
  dest: number[];
  ms: number;
  swap: boolean;
  t: number;
}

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

  const engineRef = useRef<AranyaEngine3D | null>(null);

  const [floor, setFloor] = useState(8);
  const [mode, setMode] = useState<0 | 1 | 2>(0);
  const [flat, setFlat] = useState(0);
  const [hover, setHover] = useState(0);
  const [spin, setSpin] = useState(false);
  const [tour, setTour] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [renderMode, setRenderMode] = useState<RenderMode>("arch");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomActive, setZoomActive] = useState(false);

  const stateRef = useRef({
    floor: 8,
    mode: 0 as 0 | 1 | 2,
    flat: 0,
    lastFlat: 0,
    prevMode: 0 as 0 | 1 | 2,
    hover: 0,
    spin: false,
    tour: -1,
    paused: false,
    elapsed: 0,
    last: 0,
    scheduled: false,
    zoomEngaged: false,
    overBuilding: false,
    cam: [0.22, 0.44, 0.86, 0, 0] as number[],
    moving: null as MovingState | null,
    drag: null as {
      x: number;
      y: number;
      id: number;
      a: number;
      b: number;
      pick: number;
      moved: boolean;
    } | null,
    renderMode: "arch" as RenderMode,
  });

  const paintRef = useRef<(fast: boolean, fade?: number, show?: 0 | 1 | 2) => void>(() => {});
  const frameRef = useRef<(now: number) => void>(() => {});

  const requestDraw = useCallback(() => {
    const st = stateRef.current;
    if (!st.scheduled) {
      st.scheduled = true;
      requestAnimationFrame((now) => frameRef.current(now));
    }
  }, []);

  const goalFor = useCallback((m: 0 | 1 | 2, fl: number) => {
    const [x, z] = CENTERS[fl] ?? CENTERS[0];
    const mobile = typeof window !== "undefined" && window.innerWidth < 1024;
    if (m === 0) return [0.56, 0.335, 1, 0, 0];
    if (m === 1) return [0.2, 1.035, 1, 0, 0];
    return [x > 0 ? 0.18 : -0.18, 1.12, mobile ? 1.75 : 1.98, x, z];
  }, []);

  const moveCamera = useCallback(
    (dest: number[], ms = 680, swap = false) => {
      const st = stateRef.current;
      const start = st.cam.slice();
      while (dest[0] - start[0] > Math.PI) start[0] += 2 * Math.PI;
      while (dest[0] - start[0] < -Math.PI) start[0] -= 2 * Math.PI;
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      st.moving = {
        start,
        dest,
        ms: reduced ? 1 : ms,
        swap,
        t: performance.now(),
      };
      requestDraw();
    },
    [requestDraw]
  );

  const navigateTo = useCallback(
    (to: 0 | 1 | 2, n = 0, nextFloor?: number) => {
      const st = stateRef.current;
      if (nextFloor !== undefined) {
        st.floor = nextFloor;
        setFloor(nextFloor);
      }
      st.lastFlat = st.flat;
      st.prevMode = st.mode;
      st.mode = to;
      st.flat = n;
      st.hover = 0;
      st.spin = false;

      setMode(to);
      setFlat(n);
      setHover(0);
      setSpin(false);

      const activeId = st.floor * 100 + (to === 2 && n ? n : 1);
      onActiveUnitChange(activeId);

      const swap = st.prevMode !== st.mode || (st.mode === 2 && st.flat !== st.lastFlat);
      moveCamera(goalFor(st.mode, st.flat), swap ? 920 : 700, swap);
    },
    [goalFor, moveCamera, onActiveUnitChange]
  );

  const leaveTour = useCallback(() => {
    const st = stateRef.current;
    if (st.tour >= 0) {
      st.tour = -1;
      st.paused = false;
      setTour(-1);
      setPaused(false);
    }
  }, []);

  const advanceTour = useCallback(() => {
    const st = stateRef.current;
    st.elapsed = 0;
    st.paused = false;
    st.tour += 1;
    if (st.tour > 4) {
      st.tour = -1;
      setTour(-1);
      setPaused(false);
      navigateTo(0, 0);
      return;
    }
    setTour(st.tour);
    setPaused(false);
    const nextMode = ([0, 1, 2, 2, 1] as const)[st.tour];
    const nextFlat = [0, 0, 1, 2, 0][st.tour];
    navigateTo(nextMode, nextFlat);
  }, [navigateTo]);

  useEffect(() => {
    const engine = new AranyaEngine3D();
    engineRef.current = engine;
    engine.setSunPreset(sunPreset);

    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const fit = () => {
      const viewW = canvas.clientWidth || stage.clientWidth || 800;
      const viewH = canvas.clientHeight || stage.clientHeight || 640;
      const r = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(viewW * r);
      const ch = Math.round(viewH * r);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      requestDraw();
    };

    paintRef.current = (fast: boolean, fade = 1, show?: 0 | 1 | 2) => {
      const st = stateRef.current;
      const activeShow = show ?? st.mode;
      const viewW = canvas.clientWidth || 800;
      const viewH = canvas.clientHeight || 640;
      const desktop = window.innerWidth >= 1024;

      const leftReserved = desktop && activeShow === 0 ? Math.min(340, viewW * 0.24) : desktop ? 24 : 0;
      const rightReserved = desktop ? 24 : 0;
      const openW = Math.max(280, viewW - leftReserved - rightReserved);
      const topPad = desktop ? 86 : 74;
      const openH = Math.max(260, viewH - topPad - 44);

      const cx = leftReserved + openW * 0.52;
      const cy = topPad + openH * 0.5;
      const [a, e, zoom, tx, tz] = st.cam;

      const k =
        (activeShow
          ? Math.min(openW / (desktop ? 32 : 30), openH / (desktop ? 29 : 27))
          : Math.min(openW / (desktop ? 44 : 38), openH / (desktop ? 50 : 48))) * zoom;

      const scene =
        activeShow === 2
          ? engine.suites[
              st.moving?.swap &&
              st.moving.t + st.moving.ms * 0.5 > performance.now() &&
              st.lastFlat
                ? st.lastFlat
                : st.flat || st.lastFlat || 1
            ] ?? engine.exterior
          : activeShow
          ? engine.interior
          : engine.exterior;

      const focus = activeShow === 1 ? st.hover || -1 : activeShow ? -1 : st.hover || st.floor;
      engine.render(
        canvas,
        ctx,
        scene,
        viewW,
        viewH,
        a,
        e,
        k,
        cx,
        cy,
        tx,
        activeShow ? 0.28 : 19,
        tz,
        focus,
        fast,
        fade,
        st.renderMode
      );

      if (needleRef.current) {
        needleRef.current.style.transform = `rotate(${a}rad)`;
      }
      if (coordsRef.current) {
        const deg = (((a * 180) / Math.PI) % 360 + 360) % 360;
        coordsRef.current.textContent = `AZ ${deg.toFixed(0)}° · ZM ${zoom.toFixed(2)}x`;
      }

      const pinEl = pinRef.current;
      if (pinEl) {
        const id = st.hover || st.floor;
        const hidePin = !!st.mode || !!st.moving || st.spin || st.tour >= 0;
        pinEl.hidden = hidePin;
        if (!hidePin) {
          const pt = engine.project(
            -Math.sign(Math.cos(a)) * 10.9,
            4.2 + (id - 1) * 3.14 + 1.25,
            Math.sign(Math.sin(a)) * 9.9
          );
          const minX = leftReserved + 95;
          if (!desktop && pt[0] < 95) pt[0] = 100;
          const arm = Math.min(desktop ? openW * 0.09 : 22, pt[0] - minX);
          if (arm < 4 || pt[1] < topPad + 20 || pt[1] > viewH - 72) {
            pinEl.hidden = true;
          } else {
            pinEl.textContent = `Floor ${pad2(id)}`;
            pinEl.style.left = `${pt[0] - arm}px`;
            pinEl.style.top = `${pt[1]}px`;
            pinEl.style.setProperty("--arm", `${arm}px`);
          }
        }
      }

      const markersEl = markersRef.current;
      if (markersEl) {
        markersEl.hidden = !!st.moving;
        if (st.mode === 1) {
          const maxRight = viewW - rightReserved - 16;
          for (const el of Array.from(markersEl.children) as HTMLElement[]) {
            const n = Number(el.dataset.unit);
            const [px, py] = engine.project(CENTERS[n][0], 1.3, CENTERS[n][1]);
            el.style.left = `${px}px`;
            el.style.top = `${py}px`;
            el.hidden = px > maxRight || px < leftReserved + 18 || py < topPad + 24 || py > viewH - 60;
          }
        }
      }
    };

    frameRef.current = (now: number) => {
      const st = stateRef.current;
      st.scheduled = false;
      const dt = Math.min(100, now - (st.last || now));
      st.last = now;
      let show: 0 | 1 | 2 = st.mode;
      let opacity = 1;

      if (st.tour >= 0 && !st.paused) {
        st.elapsed += dt;
        if (st.elapsed >= 4900) {
          advanceTour();
          return;
        }
        if (progressBarRef.current) {
          progressBarRef.current.style.width = `${st.elapsed / 49}%`;
        }
        if (!st.moving) {
          st.cam[0] += dt * (st.mode === 0 ? 0.00025 : 0.000063);
        }
      }

      if (st.moving) {
        const { start, dest, ms, t, swap } = st.moving;
        const u = clamp((now - t) / ms, 0, 1);
        const v = u * u * (3 - 2 * u);
        if (swap) {
          const end = u < 0.5 ? start : dest;
          show = u < 0.5 ? st.prevMode : st.mode;
          st.cam = end.slice();
          const q = u < 0.5 ? 2 * u : 2 - 2 * u;
          st.cam[1] += (show ? 0.18 : 0.26) * q * q;
          st.cam[2] *= 1 + (show ? -0.4 : 0.6) * q * q;
          opacity = clamp((1 - q) * 4, 0, 1);
        } else {
          st.cam = start.map((a, i) => a + (dest[i] - a) * v);
        }
        if (u === 1) {
          st.cam = dest;
          st.moving = null;
        }
      } else if (st.spin) {
        st.cam[0] += 0.00032 * dt;
      }

      const fast = !!st.moving || st.spin || !!st.drag || (st.tour >= 0 && !st.paused);
      paintRef.current(fast, opacity, show);
      if (fast && !st.drag) requestDraw();
    };

    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    window.addEventListener("resize", fit);

    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        const st = stateRef.current;
        if (st.zoomEngaged) {
          st.zoomEngaged = false;
          setZoomActive(st.overBuilding);
        }
        if (st.tour >= 0) {
          leaveTour();
          requestDraw();
        } else if (st.mode > 0) {
          navigateTo((st.mode - 1) as 0 | 1);
        }
      }
    };
    window.addEventListener("keydown", onKey);

    // Only intercept wheel zoom when cursor is directly on the 3D building OR user clicked the 3D stage
    const onCanvasWheel = (e: WheelEvent) => {
      const st = stateRef.current;
      const onBuilding = engine.isOverModel(canvas, e.clientX, e.clientY);
      if (!st.zoomEngaged && !onBuilding && !document.fullscreenElement) {
        return;
      }
      e.preventDefault();
      leaveTour();
      const base = (st.moving && !st.moving.swap ? st.moving.dest : st.cam).slice();
      base[2] = clamp(base[2] * Math.exp(-clamp(e.deltaY, -160, 160) * 0.0014), 0.62, 3.5);
      moveCamera(base, 220);
    };
    canvas.addEventListener("wheel", onCanvasWheel, { passive: false });

    const onDocPointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) {
        stateRef.current.zoomEngaged = false;
        setZoomActive(stateRef.current.overBuilding);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);

    const onStageLeave = () => {
      stateRef.current.zoomEngaged = false;
      stateRef.current.overBuilding = false;
      setZoomActive(false);
    };
    stage.addEventListener("pointerleave", onStageLeave);

    fit();

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) {
      moveCamera([0.56, 0.335, 1, 0, 0], 1150);
    } else {
      stateRef.current.cam = [0.56, 0.335, 1, 0, 0];
      requestDraw();
    }

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("wheel", onCanvasWheel);
      document.removeEventListener("pointerdown", onDocPointerDown);
      stage.removeEventListener("pointerleave", onStageLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setSunPreset(sunPreset);
      requestDraw();
    }
  }, [sunPreset, requestDraw]);

  useEffect(() => {
    stateRef.current.renderMode = renderMode;
    requestDraw();
  }, [renderMode, requestDraw]);

  useEffect(() => {
    if (!inspectTarget) return;
    leaveTour();
    stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    const timer = window.setTimeout(() => {
      navigateTo(2, inspectTarget.unit, inspectTarget.floor);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [inspectTarget, leaveTour, navigateTo]);

  useEffect(() => {
    if (!pitchTrigger) return;
    stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (stateRef.current.tour < 0) {
      advanceTour();
    }
  }, [pitchTrigger, advanceTour]);

  const zoomBy = (factor: number) => {
    leaveTour();
    const st = stateRef.current;
    const base = (st.moving && !st.moving.swap ? st.moving.dest : st.cam).slice();
    base[2] = clamp(base[2] * factor, 0.62, 3.5);
    moveCamera(base, 220);
  };

  const toggleSpin = () => {
    leaveTour();
    const next = !stateRef.current.spin;
    stateRef.current.spin = next;
    setSpin(next);
    requestDraw();
  };

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current.requestFullscreen();
    } catch {
      // Fullscreen unavailable
    }
  };

  const setHoveredPart = (id: number) => {
    const st = stateRef.current;
    if (!st.moving && st.tour < 0 && st.hover !== id) {
      st.hover = id;
      setHover(id);
      requestDraw();
    }
  };

  const activeResidence = getResidenceByFloorUnit(floor, flat || 1);

  return (
    <section
      id="spatial-twin"
      ref={stageRef}
      className="studio-stage-bg relative flex min-h-[100dvh] w-full flex-col overflow-hidden border-b border-[#0b1222]/10 lg:block lg:h-[100dvh]"
    >
      {/* True 3D Perspective Studio Floor Plane */}
      <div
        aria-hidden="true"
        className="spatial-floor-grid pointer-events-none absolute inset-x-[-18%] bottom-[-12%] top-[28%] z-0"
      />

      {/* Ambient Volumetric Studio Lighting */}
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.08, 1], opacity: [0.45, 0.72, 0.45] }}
        transition={{ repeat: Infinity, duration: 9, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[18%] top-[14%] z-0 h-[400px] w-[400px] rounded-full bg-[#dbeafe]/75 blur-[110px]"
      />
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1.06, 1, 1.06], opacity: [0.4, 0.65, 0.4] }}
        transition={{ repeat: Infinity, duration: 11, ease: "easeInOut" }}
        className="pointer-events-none absolute bottom-[8%] right-[12%] z-0 h-[440px] w-[440px] rounded-full bg-[#cffafe]/70 blur-[120px]"
      />

      {/* Background Depth Typographic Layer (Behind the 3D Tower) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 hidden select-none items-center justify-center overflow-hidden lg:flex"
      >
        <span className="font-sans text-[clamp(110px,17vw,240px)] font-bold uppercase tracking-[-0.06em] text-[#0b1222]/[0.032]">
          ARANYA
        </span>
      </div>

      {/* Full-Section Interactive 3D Canvas */}
      <div className="relative h-[68dvh] min-h-[460px] w-full flex-none lg:absolute lg:inset-0 lg:h-full">
        <canvas
          ref={canvasRef}
          aria-label="Interactive 3D building model. Drag to rotate, click or hover the building to zoom, or click a floor or residence."
          className="relative z-[1] h-full w-full cursor-grab touch-none"
          onPointerDown={(e) => {
            const st = stateRef.current;
            const canvas = canvasRef.current;
            const engine = engineRef.current;
            if (st.drag || e.button !== 0 || !canvas || !engine) return;
            leaveTour();
            st.moving = null;
            st.spin = false;
            setSpin(false);
            st.hover = 0;
            setHover(0);
            const onBuilding = engine.isOverModel(canvas, e.clientX, e.clientY);
            if (onBuilding) {
              st.zoomEngaged = true;
              setZoomActive(true);
            } else {
              st.zoomEngaged = false;
              setZoomActive(false);
            }
            canvas.setPointerCapture(e.pointerId);
            st.drag = {
              x: e.clientX,
              y: e.clientY,
              id: e.pointerId,
              a: st.cam[0],
              b: st.cam[1],
              pick: engine.hit(canvas, e.clientX, e.clientY),
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const st = stateRef.current;
            const canvas = canvasRef.current;
            const engine = engineRef.current;
            if (!canvas || !engine) return;
            const x = e.clientX;
            const y = e.clientY;
            if (st.drag) {
              if (st.drag.id !== e.pointerId) return;
              if (Math.hypot(st.drag.x - x, st.drag.y - y) > 5) st.drag.moved = true;
              if (st.drag.moved) {
                canvas.style.cursor = "grabbing";
                st.cam[0] = st.drag.a + (st.drag.x - x) * 0.009;
                st.cam[1] = clamp(
                  st.drag.b + (y - st.drag.y) * 0.006,
                  st.mode ? 0.45 : 0.065,
                  st.mode ? 1.56 : 1.12
                );
                requestDraw();
              }
            } else if (e.pointerType !== "touch") {
              const onBuilding = engine.isOverModel(canvas, x, y);
              if (st.overBuilding !== onBuilding) {
                st.overBuilding = onBuilding;
                setZoomActive(st.zoomEngaged || onBuilding);
              }
              let id = engine.hit(canvas, x, y);
              if (id > 12 || st.mode === 2 || st.spin) id = 0;
              canvas.style.cursor = id ? "pointer" : "grab";
              setHoveredPart(id);
            }
          }}
          onPointerLeave={() => {
            stateRef.current.overBuilding = false;
            setZoomActive(stateRef.current.zoomEngaged);
            setHoveredPart(0);
          }}
          onPointerUp={(e) => {
            const st = stateRef.current;
            const canvas = canvasRef.current;
            if (!st.drag || st.drag.id !== e.pointerId || !canvas) return;
            const { pick, moved } = st.drag;
            st.drag = null;
            canvas.style.cursor = "grab";
            if (!moved && pick > 0 && pick <= 12) {
              if (st.mode === 0) navigateTo(1, 0, pick);
              else if (st.mode === 1) navigateTo(2, pick);
            }
            requestDraw();
          }}
          onPointerCancel={() => {
            stateRef.current.drag = null;
            requestDraw();
          }}
        />

        {/* Floating Floor Pin */}
        <button
          ref={pinRef}
          type="button"
          hidden
          onClick={() => {
            leaveTour();
            navigateTo(1, 0);
          }}
          className="spatial-pin font-mono-tech absolute z-[3] whitespace-nowrap rounded-xl border border-white/80 bg-[#0b1222] px-3.5 py-2 text-xs font-semibold text-white shadow-xl transition-[left,top] duration-150 ease-out"
        />

        {/* Floor-Level Unit Bubbles */}
        <div ref={markersRef} className="pointer-events-none absolute inset-0 z-[3]">
          {mode === 1 &&
            [1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                data-unit={n}
                onClick={() => {
                  leaveTour();
                  navigateTo(2, n);
                }}
                aria-label={`View flat ${floor * 100 + n}`}
                className={`font-mono-tech pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] px-3.5 py-1.5 text-xs font-semibold shadow-lg transition-transform hover:scale-105 ${
                  hover === n
                    ? "border-[#2563eb] bg-[#2563eb] text-white"
                    : "border-[#0b1222]/30 bg-white/95 text-[#0b1222]"
                }`}
              >
                {floor * 100 + n}
              </button>
            ))}
        </div>

        {/* Top-Center Floating Controls Bar */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute left-4 right-4 top-[78px] z-[5] flex flex-wrap items-center justify-between gap-2 lg:left-8 lg:right-8 lg:top-[88px]"
        >
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {/* Solar Time Presets */}
            <div
              role="group"
              aria-label="Solar time of day"
              className="inline-flex items-center gap-0.5 rounded-full border border-[#0b1222]/10 bg-white/85 p-1 shadow-[0_8px_24px_rgba(11,18,34,0.06)] backdrop-blur-xl"
            >
              {(Object.keys(SUN_PRESETS) as SolarPresetKey[]).map((key) => {
                const active = sunPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSunPresetChange(key)}
                    className={`relative rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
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
                    <span className="relative z-10">{SUN_PRESETS[key].shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Render Style Toggle */}
            <div
              role="group"
              aria-label="Visualization style"
              className="inline-flex items-center gap-0.5 rounded-full border border-[#0b1222]/10 bg-white/85 p-1 shadow-[0_8px_24px_rgba(11,18,34,0.06)] backdrop-blur-xl"
            >
              {(
                [
                  { id: "arch", label: "3D Studio" },
                  { id: "blueprint", label: "Wireframe CAD" },
                ] as const
              ).map((item) => {
                const active = renderMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRenderMode(item.id)}
                    className={`relative rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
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
            <button
              type="button"
              onClick={() => {
                if (tour >= 0) {
                  leaveTour();
                  requestDraw();
                } else {
                  advanceTour();
                }
              }}
              className={`inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3.5 text-xs font-semibold shadow-[0_8px_24px_rgba(11,18,34,0.06)] backdrop-blur-xl transition-colors sm:min-h-[38px] sm:px-4 ${
                tour >= 0
                  ? "border-[#2563eb] bg-[#eff6ff] text-[#1d4ed8]"
                  : "border-[#0b1222]/12 bg-white/88 text-[#0b1222] hover:bg-white"
              }`}
            >
              {tour >= 0 ? (
                <>
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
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
              className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-full border border-[#0b1222]/12 bg-white/88 text-[#0b1222] shadow-[0_8px_24px_rgba(11,18,34,0.06)] backdrop-blur-xl hover:bg-white sm:h-[38px] sm:w-[38px]"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </motion.div>

        {/* Box-Free Floating Spatial Typography on the Left (Mode 0) */}
        <AnimatePresence>
          {mode === 0 && (
            <motion.div
              key="spatial-left-typography"
              initial={{ opacity: 0, x: -18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none hidden lg:absolute lg:bottom-24 lg:left-8 lg:z-[4] lg:flex lg:max-w-[330px] lg:flex-col"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#2563eb] shadow-[0_0_10px_#2563eb]" />
                <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.18em] text-[#2563eb]">
                  19.6967° N // Palghar
                </span>
              </div>

              <h1 className="text-[48px] font-bold leading-[0.98] tracking-[-0.04em] text-[#0b1222] xl:text-[56px]">
                Aranya
                <span className="font-serif-display block bg-gradient-to-r from-[#2563eb] via-[#0284c7] to-[#06b6d4] bg-clip-text font-normal italic text-transparent">
                  Residences
                </span>
              </h1>

              <p className="mt-4 border-l-2 border-[#2563eb]/45 pl-3.5 text-[13.5px] leading-relaxed text-[#475569]">
                Twelve sculpted levels of corner daylight living—rotate Tower A, slice floor plates, and inspect every suite in real-time 3D.
              </p>

              {/* Borderless Architectural Spec Ticks */}
              <div className="font-mono-tech mt-5 flex items-center gap-4 border-t border-[#0b1222]/10 pt-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#0b1222]">
                <span>
                  12 <em className="not-italic text-[#64748b]">Floors</em>
                </span>
                <span className="text-[#0b1222]/20">/</span>
                <span>
                  48 <em className="not-italic text-[#64748b]">Suites</em>
                </span>
                <span className="text-[#0b1222]/20">/</span>
                <span className="text-[#2563eb]">Corner 2 BHK</span>
              </div>

              {/* Minimal Floating Cutaway Pill */}
              <div className="pointer-events-auto mt-5 inline-flex items-center gap-1 self-start rounded-full bg-[#0b1222] p-1 text-white shadow-[0_14px_34px_rgba(11,18,34,0.22)]">
                <button
                  type="button"
                  aria-label="Previous floor"
                  onClick={() => {
                    const nextF = floor > 1 ? floor - 1 : 12;
                    stateRef.current.floor = nextF;
                    setFloor(nextF);
                    requestDraw();
                  }}
                  className="grid h-8 w-8 place-items-center rounded-full text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    leaveTour();
                    navigateTo(1, 0);
                  }}
                  className="btn-shiny inline-flex h-8 items-center gap-1.5 rounded-full bg-[#2563eb] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Floor {pad2(floor)} Cutaway</span>
                </button>
                <button
                  type="button"
                  aria-label="Next floor"
                  onClick={() => {
                    const nextF = floor < 12 ? floor + 1 : 1;
                    stateRef.current.floor = nextF;
                    setFloor(nextF);
                    requestDraw();
                  }}
                  className="grid h-8 w-8 place-items-center rounded-full text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Guided Tour Bar */}
        {tour >= 0 && (
          <div className="absolute bottom-[74px] left-4 z-[5] flex items-center gap-3 overflow-hidden rounded-2xl border border-[#2563eb]/25 bg-white/95 px-4 py-2.5 text-xs font-semibold text-[#0b1222] shadow-xl backdrop-blur-xl lg:left-8">
            <button
              type="button"
              onClick={() => {
                const next = !stateRef.current.paused;
                stateRef.current.paused = next;
                setPaused(next);
                requestDraw();
              }}
              aria-label={paused ? "Resume tour" : "Pause tour"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#eff6ff] text-[#2563eb]"
            >
              {paused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <span>
              {
                [
                  "Tower A Overview",
                  `Floor ${pad2(floor)} Cutaway`,
                  `Residence ${floor * 100 + 1}`,
                  `Residence ${floor * 100 + 2}`,
                  "Full Floor Plate",
                ][tour]
              }
            </span>
            <button
              type="button"
              onClick={advanceTour}
              className="rounded-lg bg-[#0b1222] px-3 py-1.5 text-white hover:bg-[#1e293b]"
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
          transition={{ duration: 0.5, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute bottom-4 left-4 right-4 z-[4] flex items-center justify-between gap-3 lg:bottom-5 lg:left-8 lg:right-8"
        >
          <div className="pointer-events-auto flex items-center gap-2.5">
            <div
              title="Orientation compass"
              className="grid h-11 w-11 place-items-center rounded-full border border-[#0b1222]/12 bg-white/90 text-[#0b1222] shadow-sm backdrop-blur-xl"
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

            <div
              role="group"
              aria-label="Camera controls"
              className="inline-flex items-center rounded-full border border-[#0b1222]/12 bg-white/90 p-1 shadow-sm backdrop-blur-xl"
            >
              <button
                type="button"
                onClick={() => zoomBy(0.85)}
                aria-label="Zoom out"
                title="Zoom out"
                className="grid h-9 w-9 place-items-center rounded-full text-[#0b1222] hover:bg-[#eff6ff] hover:text-[#2563eb]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(1.18)}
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
                  navigateTo(mode, flat);
                }}
                aria-label="Reset camera"
                title="Reset camera"
                className="grid h-9 w-9 place-items-center rounded-full text-[#0b1222] hover:bg-[#eff6ff] hover:text-[#2563eb]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>

            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium shadow-xs backdrop-blur-xl transition-colors xl:inline-flex ${
                zoomActive
                  ? "border-[#2563eb]/35 bg-[#eff6ff]/95 text-[#1d4ed8]"
                  : "border-[#0b1222]/10 bg-white/88 text-[#475569]"
              }`}
            >
              <Hand className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
              {zoomActive
                ? "3D Zoom Active · Scroll to zoom"
                : "Drag to orbit · Point on tower to zoom"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <motion.a
              href="#architecture"
              aria-label="Scroll to architecture section"
              animate={{ y: [0, 4, 0] }}
              transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
              className="pointer-events-auto hidden h-9 w-9 items-center justify-center rounded-full border border-[#0b1222]/12 bg-white/90 text-[#0b1222] shadow-xs backdrop-blur-xl hover:bg-white lg:inline-flex"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </motion.a>
            <div
              ref={coordsRef}
              className="font-mono-tech hidden rounded-full border border-[#0b1222]/10 bg-white/88 px-3 py-2 text-[11px] font-medium text-[#64748b] shadow-xs backdrop-blur-xl sm:block"
            >
              AZ 32° · ZM 1.00x
            </div>
          </div>
        </motion.div>
      </div>

      {/* Mobile Compact Editorial Strip (below lg only) */}
      <div className="border-t border-[#0b1222]/10 bg-white/90 px-4 py-4 backdrop-blur-xl lg:hidden">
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
          <button
            type="button"
            onClick={() => {
              leaveTour();
              navigateTo(1, 0);
            }}
            className="rounded-full bg-[#0b1222] px-4 py-2 text-xs font-semibold text-white"
          >
            Floor {pad2(floor)} Cutaway
          </button>
        </div>
      </div>

      {/* Compact Floating Breadcrumb & Action Pill (only shown when drilling into Floor / Flat) */}
      <AnimatePresence>
        {mode > 0 && (
          <motion.div
            key={`hud-context-${mode}-${activeResidence.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
            className="mx-4 my-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0b1222]/14 bg-white/94 px-4 py-3 shadow-[0_14px_38px_rgba(11,18,34,0.12)] backdrop-blur-2xl lg:absolute lg:bottom-16 lg:right-8 lg:z-[5] lg:m-0 lg:max-w-md"
          >
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  leaveTour();
                  navigateTo((mode - 1) as 0 | 1, 0);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#0b1222]/15 bg-[#f4f6fb] px-3 text-xs font-semibold text-[#0b1222] hover:bg-[#eff6ff]"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
                <span>{mode === 1 ? "Tower A" : `Floor ${pad2(floor)}`}</span>
              </button>
              <div className="text-xs">
                <strong className="font-mono-tech block text-sm text-[#0b1222]">
                  {mode === 1 ? `Floor ${pad2(floor)} Cutaway` : `Flat ${activeResidence.id}`}
                </strong>
                <span className="text-[#475569]">
                  {mode === 1
                    ? "Click any suite to inspect"
                    : `${activeResidence.aspect} · ${activeResidence.carpetSqFt} sf · ${formatINR(activeResidence.priceLakhs)}`}
                </span>
              </div>
            </div>

            {mode === 2 && (
              <div className="flex items-center gap-2">
                <Link
                  href={`/residences/${activeResidence.id}`}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-[#0b1222]/15 bg-[#f4f6fb] px-3 text-xs font-semibold text-[#0b1222] hover:bg-[#eff6ff]"
                >
                  <span>Dossier</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => onBookUnit(activeResidence.id)}
                  className="btn-shiny inline-flex h-9 items-center gap-1.5 rounded-full bg-[#2563eb] px-3.5 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Book</span>
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
