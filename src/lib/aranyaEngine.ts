import type { RenderMode, SolarPresetKey } from "@/data/residences";

export interface SceneData {
  model: Float32Array;
  light: Float32Array | null;
  scale: number;
  y: number;
  sunKey: string;
}

export interface SunPreset {
  a: number;
  e: number;
  tint: readonly [number, number, number];
  label: string;
  shortLabel: string;
}

export const SUN_PRESETS: Record<SolarPresetKey, SunPreset> = {
  morning: {
    a: -1.45,
    e: 0.45,
    tint: [1.03, 0.96, 0.91],
    label: "08:00 Morning",
    shortLabel: "Morning",
  },
  noon: {
    a: -0.89,
    e: 0.827,
    tint: [1.0, 1.0, 1.0],
    label: "11:30 Daylight",
    shortLabel: "Daylight",
  },
  golden: {
    a: 1.08,
    e: 0.48,
    tint: [1.06, 0.93, 0.78],
    label: "17:45 Golden Hr",
    shortLabel: "Golden hour",
  },
  dusk: {
    a: 1.48,
    e: 0.36,
    tint: [0.88, 0.93, 1.02],
    label: "20:00 Night",
    shortLabel: "Night",
  },
};

function matrix(a: number, e: number): number[] {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const ce = Math.cos(e);
  const se = Math.sin(e);
  return [ca, 0, -sa, sa * se, -ce, ca * se, sa * ce, se, ca * ce];
}

const SHADOW_RES = 1024;

interface FrameBuffer {
  w: number;
  h: number;
  depth: Float32Array;
  image?: ImageData;
  pixels?: Uint32Array;
  ids?: Uint8Array;
}

export class AranyaEngine3D {
  public readonly exterior: SceneData;
  public readonly interior: SceneData;
  public readonly suites: (SceneData | null)[];

  private activeSunKey: SolarPresetKey = "noon";
  private sun: number[] = matrix(SUN_PRESETS.noon.a, SUN_PRESETS.noon.e);
  private layer: HTMLCanvasElement;
  private pen: CanvasRenderingContext2D;
  private fb: FrameBuffer | null = null;
  private projFn: (x: number, y: number, z: number) => [number, number] = () => [0, 0];

  constructor() {
    this.layer = document.createElement("canvas");
    const pen = this.layer.getContext("2d");
    if (!pen) throw new Error("2D context unavailable");
    this.pen = pen;

    this.exterior = this.makeScene(this.buildTower(), 77, 19);
    this.interior = this.makeScene(this.buildLevel(0), 38, 0);
    this.suites = [null, ...[1, 2, 3, 4].map((n) => this.makeScene(this.buildLevel(n), 38, 0))];
    this.ensureLight(this.exterior);
  }

  public setSunPreset(key: SolarPresetKey): void {
    this.activeSunKey = key;
    const p = SUN_PRESETS[key];
    this.sun = matrix(p.a, p.e);
  }

  public getSunPreset(): SolarPresetKey {
    return this.activeSunKey;
  }

  public render(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    scene: SceneData,
    viewW: number,
    viewH: number,
    a: number,
    e: number,
    k: number,
    cx: number,
    cy: number,
    tx: number,
    ty: number,
    tz: number,
    focus: number,
    fast: boolean,
    alpha: number,
    renderMode: RenderMode = "arch"
  ): void {
    const ratio = fast
      ? Math.min(1.35, 1000 / Math.max(1, viewW))
      : Math.min(2, 2000 / Math.max(1, viewW), 2000 / Math.max(1, viewH));
    const w = Math.max(1, Math.round(viewW * ratio));
    const h = Math.max(1, Math.round(viewH * ratio));
    const m = matrix(a, e);
    const ox = cx - k * (tx * m[0] + tz * m[2]);
    const oy = cy - k * (tx * m[3] + ty * m[4] + tz * m[5]);

    if (!this.fb || this.fb.w !== w || this.fb.h !== h) {
      this.layer.width = w;
      this.layer.height = h;
      this.fb = this.createBuffer(w, h, false);
    }

    this.drawMesh(scene.model, this.fb, m, k * ratio, ox * ratio, oy * ratio, 0, focus);
    this.shade(scene, this.fb, m, k * ratio, ox * ratio, oy * ratio, !fast, renderMode, focus);
    if (this.fb.image) {
      this.pen.putImageData(this.fb.image, 0, 0);
    }

    this.projFn = (x, y, z) => [
      ox + (x * m[0] + z * m[2]) * k,
      oy + (x * m[3] + y * m[4] + z * m[5]) * k,
    ];

    ctx.setTransform(
      canvas.width / Math.max(1, viewW),
      0,
      0,
      canvas.height / Math.max(1, viewH),
      0,
      0
    );
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.save();
    ctx.globalAlpha = alpha;

    const outside = scene === this.exterior;
    const [sx, sy] = this.projFn(0, outside ? -1.2 : -0.55, 0);
    ctx.save();
    ctx.translate(sx + 1.4 * k, sy + 1 * k);
    ctx.scale(k * (outside ? 29 : 22), k * Math.sin(e) * (outside ? 24 : 18));
    const grad = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
    // Soft studio contact shadow crafted for warm white / alabaster backdrop
    grad.addColorStop(0, "rgba(18, 48, 40, 0.24)");
    grad.addColorStop(0.58, "rgba(18, 48, 40, 0.10)");
    grad.addColorStop(1, "rgba(18, 48, 40, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    ctx.drawImage(this.layer, 0, 0, viewW, viewH);
    ctx.restore();
  }

  public project(x: number, y: number, z: number): [number, number] {
    return this.projFn(x, y, z);
  }

  public hit(canvas: HTMLCanvasElement, clientX: number, clientY: number): number {
    if (!this.fb?.ids) return 0;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return 0;
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    if (lx < 0 || ly < 0 || lx >= rect.width || ly >= rect.height) return 0;
    const px = Math.floor((lx * this.fb.w) / rect.width);
    const py = Math.floor((ly * this.fb.h) / rect.height);
    return this.fb.ids[py * this.fb.w + px] || 0;
  }

  public isOverModel(canvas: HTMLCanvasElement, clientX: number, clientY: number): boolean {
    if (!this.fb?.pixels) return false;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    if (lx < 0 || ly < 0 || lx >= rect.width || ly >= rect.height) return false;
    const px = Math.floor((lx * this.fb.w) / rect.width);
    const py = Math.floor((ly * this.fb.h) / rect.height);
    return (this.fb.pixels[py * this.fb.w + px] ?? 0) !== 0;
  }

  private createBuffer(w: number, h: number, onlyDepth: boolean): FrameBuffer {
    const b: FrameBuffer = { w, h, depth: new Float32Array(w * h) };
    if (!onlyDepth) {
      b.image = this.pen.createImageData(w, h);
      b.pixels = new Uint32Array(b.image.data.buffer);
      b.ids = new Uint8Array(w * h);
    }
    return b;
  }

  private makeScene(model: Float32Array, size: number, y: number): SceneData {
    return { model, light: null, scale: SHADOW_RES / size, y, sunKey: "" };
  }

  private ensureLight(scene: SceneData): void {
    if (scene.light && scene.sunKey === this.activeSunKey) return;
    const light = this.createBuffer(SHADOW_RES, SHADOW_RES, true);
    this.drawMesh(
      scene.model,
      light,
      this.sun,
      scene.scale,
      SHADOW_RES * 0.5,
      SHADOW_RES * 0.5 - scene.y * this.sun[4] * scene.scale,
      -scene.y * this.sun[7],
      -1
    );
    scene.light = light.depth;
    scene.sunKey = this.activeSunKey;
  }

  private drawMesh(
    model: Float32Array,
    b: FrameBuffer,
    m: number[],
    k: number,
    ox: number,
    oy: number,
    oz: number,
    highlight: number
  ): void {
    const { w, h, depth, pixels, ids } = b;
    depth.fill(-1e6);
    if (pixels) {
      pixels.fill(0);
      ids?.fill(0);
    }
    const a = m[0] * k, c = m[2] * k, d = m[3] * k, e = m[4] * k, f = m[5] * k;
    const g = m[6], j = m[7], l = m[8];

    for (let t = 0; t < model.length; t += 13) {
      const X = model[t], Y = model[t + 1], Z = model[t + 2];
      const U = model[t + 3], V = model[t + 4], W = model[t + 5];
      const P = model[t + 6], Q = model[t + 7], R = model[t + 8];
      const x = X * a + Z * c + ox, y = X * d + Y * e + Z * f + oy;
      const u = U * a + W * c + ox, v = U * d + V * e + W * f + oy;
      const p = P * a + R * c + ox, q = P * d + Q * e + R * f + oy;
      let ax = u - x, ay = v - y, bx = p - x, by = q - y;
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 0.00001) continue;

      const y1 = Math.max(0, Math.ceil(Math.min(y, v, q)));
      const y2 = Math.min(h - 1, Math.floor(Math.max(y, v, q)));
      const x1 = Math.max(0, Math.ceil(Math.min(x, u, p)));
      const x2 = Math.min(w - 1, Math.floor(Math.max(x, u, p)));
      if (y2 < y1 || x2 < x1) continue;

      const z = X * g + Y * j + Z * l + oz;
      const d1 = U * g + V * j + W * l + oz - z;
      const d2 = P * g + Q * j + R * l + oz - z;
      let r = model[t + 9], gr = model[t + 10], bl = model[t + 11];
      const id = model[t + 12];
      if (id === highlight) {
        r = r * 0.36 + 24;
        gr = gr * 0.42 + 115;
        bl = bl * 0.48 + 235;
      }
      const col = 0xff000000 | (bl << 16) | (gr << 8) | r;
      ax /= det; ay /= det; bx /= det; by /= det;

      for (let py = y1; py <= y2; py++) {
        let ma = (x1 - x) * by - (py - y) * bx;
        let mb = (py - y) * ax - (x1 - x) * ay;
        let idx = py * w + x1;
        for (let px = x1; px <= x2; px++, ma += by, mb -= ay, idx++) {
          if (ma < -0.00001 || mb < -0.00001 || ma + mb > 1.00001) continue;
          const z0 = z + d1 * ma + d2 * mb;
          if (z0 > depth[idx]) {
            depth[idx] = z0;
            if (pixels && ids) {
              pixels[idx] = col;
              ids[idx] = id;
            }
          }
        }
      }
    }
  }

  private shade(
    scene: SceneData,
    b: FrameBuffer,
    m: number[],
    k: number,
    ox: number,
    oy: number,
    hq: boolean,
    renderMode: RenderMode,
    focus: number
  ): void {
    this.ensureLight(scene);
    const { w, h, depth, pixels, ids } = b;
    const { light, scale, y } = scene;
    if (!pixels || !ids || !light) return;

    const dot = (i: number, j: number) =>
      this.sun[i] * m[j] + this.sun[i + 1] * m[j + 1] + this.sun[i + 2] * m[j + 2];
    const ax = (dot(0, 0) * scale) / k, ay = (dot(0, 3) * scale) / k, az = dot(0, 6) * scale;
    const bx = (dot(3, 0) * scale) / k, by = (dot(3, 3) * scale) / k, bz = dot(3, 6) * scale;
    const cx = dot(6, 0) / k, cy = dot(6, 3) / k, cz = dot(6, 6);
    const x0 = SHADOW_RES * 0.5 - ox * ax - oy * ay;
    const y0 = SHADOW_RES * 0.5 - ox * bx - oy * by - y * this.sun[4] * scale;
    const z0 = -ox * cx - oy * cy - y * this.sun[7];
    const rad = Math.max(2, Math.round(k * 0.24));
    const stride = rad * w;
    const lim = 1.4 / k;
    const [tr, tg, tb] = SUN_PRESETS[this.activeSunKey].tint;
    const isBlueprint = renderMode === "blueprint";

    for (let i = 0; i < h; i++) {
      const xx = x0 + i * ay, yy = y0 + i * by, zz = z0 + i * cy;
      for (let p = i * w, j = 0; j < w; j++, p++) {
        const col = pixels[p];
        if (!col) continue;
        const dep = depth[p];
        const u = Math.floor(xx + j * ax + dep * az);
        const v = Math.floor(yy + j * bx + dep * bz);
        const s = zz + j * cx + dep * cz + 0.103;
        const at = u + v * SHADOW_RES;

        let amb = 1;
        if (u >= 0 && u < SHADOW_RES - 1 && v >= 0 && v < SHADOW_RES - 1) {
          if (s < light[at]) amb -= 0.079;
          if (s < light[at + 1]) amb -= 0.079;
          if (s < light[at + SHADOW_RES]) amb -= 0.079;
          if (s < light[at + SHADOW_RES + 1]) amb -= 0.079;
        }
        if (hq && p > stride + 2 && p + stride + 2 < depth.length) {
          let n = 0;
          if (depth[p + rad] > dep + 0.35) n++;
          if (depth[p - rad] > dep + 0.35) n++;
          if (depth[p + stride] > dep + 0.35) n++;
          if (depth[p - stride] > dep + 0.35) n++;
          if (depth[p + 2] > dep + lim * 2) n++;
          if (depth[p - 2] > dep + lim * 2) n++;
          if (depth[p + w * 2] > dep + lim * 2) n++;
          if (depth[p - w * 2] > dep + lim * 2) n++;
          amb -= n * 0.045;
        }

        if (isBlueprint) {
          // Architectural Ink & Alabaster CAD Study — crafted for Off-White Canvas
          const lum =
            ((col & 255) * 0.299 + ((col >> 8) & 255) * 0.587 + ((col >> 16) & 255) * 0.114) /
            255;
          let edge = 0;
          if (p > w && p + 1 < depth.length) {
            const dx = Math.abs(depth[p + 1] - dep);
            const dy = Math.abs(depth[p + w] - dep);
            if (dx > 0.34 || dy > 0.34) edge = 1;
          }
          const isFocus = focus > 0 && ids[p] === focus;
          let r = (214 + lum * 36) * amb;
          let g = (224 + lum * 28) * amb;
          let bl = (242 + lum * 13) * amb;
          if (edge) {
            r = 29;
            g = 78;
            bl = 216;
          }
          if (isFocus) {
            r = r * 0.72 + 14;
            g = g * 0.85 + 28;
            bl = bl * 0.9 + 36;
          }
          r = Math.min(255, Math.max(0, r));
          g = Math.min(255, Math.max(0, g));
          bl = Math.min(255, Math.max(0, bl));
          pixels[p] = 0xff000000 | (bl << 16) | (g << 8) | r;
        } else {
          const r = Math.min(255, Math.max(0, (col & 255) * amb * tr));
          const g = Math.min(255, Math.max(0, ((col >> 8) & 255) * (amb * 0.94 + 0.06) * tg));
          const bl = Math.min(255, Math.max(0, ((col >> 16) & 255) * (amb * 0.84 + 0.16) * tb));
          pixels[p] = 0xff000000 | (bl << 16) | (g << 8) | r;
        }
      }
    }
  }

  private buildTower(): Float32Array {
    let seed = 74812;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];

    const mesh: number[] = [];
    let part = 0;

    const face = (a: number[], b: number[], c: number[], color: number, d?: number[]) => {
      const u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2];
      const p = c[0] - a[0], q = c[1] - a[1], r = c[2] - a[2];
      const nx = v * r - w * q, ny = w * p - u * r, nz = u * q - v * p;
      const L = Math.hypot(nx, ny, nz) || 1;
      const k = 0.74 + 0.32 * Math.max(0, (-nx * 0.52 + ny * 0.73 + nz * 0.44) / L) + (0.09 * ny) / L;
      const rgb = [color >> 16, (color >> 8) & 255, color & 255].map((x) =>
        Math.min(255, Math.round(x * k))
      );
      const tri = (x: number[], y: number[], z: number[]) => mesh.push(...x, ...y, ...z, ...rgb, part);
      tri(a, b, c);
      if (d) tri(a, c, d);
    };

    const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) => {
      const l = x - w / 2, r = x + w / 2, b = y + h, n = z - d / 2, f = z + d / 2;
      const A = [l, y, n], B = [r, y, n], C = [r, y, f], D = [l, y, f];
      const E = [l, b, n], F = [r, b, n], G = [r, b, f], H = [l, b, f];
      face(E, H, G, c, F);
      face(A, B, C, c, D);
      face(A, E, F, c, B);
      face(D, C, G, c, H);
      face(A, D, H, c, E);
      face(B, F, G, c, C);
    };

    const ball = (
      x: number, y: number, z: number, w: number, h: number, d: number,
      col: number, N = 7, K = 4, jitter = 0.18
    ) => {
      let prev: number[][] | undefined;
      for (let i = 0; i <= K; i++) {
        const a = (Math.PI * i) / K;
        const row: number[][] = [];
        for (let j = 0; j < N; j++) {
          const t = ((j + (i % 2) * 0.5) * 6.2831853) / N;
          const m = Math.sin(a) * (1 + (rnd() - 0.5) * jitter);
          row.push([x + w * m * Math.cos(t), y - h * Math.cos(a), z + d * m * Math.sin(t)]);
        }
        if (prev) {
          for (let j = 0; j < N; j++) {
            const k = (j + 1) % N;
            if (i > 1) face(prev[j], row[j], prev[k], col);
            if (i < K) face(row[j], row[k], prev[k], col);
          }
        }
        prev = row;
      }
    };

    const stone = 0xe9dfcb, white = 0xfff6e6, slate = 0x354748, wood = 0xb47947, teak = 0x935835;
    const green = [0x66834b, 0x456940, 0x8e9e4d, 0x3f7554, 0x809c57, 0x507445];
    const both = [-1, 1];

    const plant = (x: number, y: number, z: number, r = 0.32) => {
      box(x, y, z, r * 1.3, r * 1.25, r * 1.3, 0xd6bb97);
      ball(x, y + r * 1.8, z, r, r * 1.4, r, pick(green), 5, 3, 0.5);
    };

    const tree = (x: number, y: number, z: number, h: number) => {
      box(x, y, z, 0.21, h * 0.75, 0.21, 0x695741);
      const c = pick(green);
      for (let i = 0; i < 7; i++) {
        const a = i * 1.04;
        const r = h * (0.18 + rnd() * 0.075);
        const t = i === 6 ? 0 : h * 0.17;
        ball(
          x + t * Math.cos(a),
          y + h * (i === 6 ? 0.84 : 0.55 + rnd() * 0.23),
          z + t * Math.sin(a),
          r, r * 1.35, r,
          i === 6 ? pick([c, c, 0x899f4c]) : c,
          7, 4, 0.46
        );
      }
    };

    box(0, -1.2, 0, 36, 1, 31, 0x9f9f90);
    box(0, -0.32, 0, 36.25, 0.39, 31.25, stone);
    box(0, 0.07, 0, 35.8, 0.05, 30.9, 0xb9be99);
    box(0, 0.12, 0, 27, 0.1, 23, 0xd8cdbb);
    for (let i = 0; i < 6; i++) box(0, 0.12 + i * 0.095, 15 - i * 0.63, 7.5, 0.11, 0.68, white);
    for (const s of both) {
      box(s * 8.35, 0.12, 13.4, 9, 0.3, 3.8, 0x839152);
      for (let j = 0; j < 6; j++) ball(s * (4.6 + j * 1.45), 0.65, 14.75, 0.87, 0.54, 0.61, pick(green), 6, 3);
      for (let j = 0; j < 4; j++) tree(s * (5.6 + j * 2.29), 0.42, 12.75 + (j % 2) * 0.85, 2.5 + rnd() * 2.65);
      for (let j = 0; j < 8; j++) tree(-16 + j * 4.45, 0.12, s === 1 ? -13.8 : -11.9, 2.7 + rnd() * 3.85);
      for (let j = 0; j < 6; j++) tree(-15.4 + (j % 2) * 1.65, 0.1, -9 + j * 4.1, 3.5 + rnd() * 3.6);
      for (let j = 0; j < 10; j++) box(s * 13, 0.3, -8 + j * 1.85, 0.75, 0.6, 1.78, pick(green));
    }
    box(15.47, 0.14, 2, 4.7, 0.12, 21.6, white);
    box(15.47, 0.26, 2, 3.9, 0.045, 20.8, 0x4ba4ab);
    for (let j = 0; j < 210; j++) {
      box(14 + rnd() * 3, 0.31, -8 + rnd() * 20, 0.12 + rnd() * 0.64, 0.01, 0.04, pick([0x76c3c8, 0x95d4d1, 0x6ab7bd]));
    }
    for (let j = 0; j < 3; j++) tree(14.2 + j * 1.42, 0.18, 14, 3 + rnd() * 1.75);
    box(0, 0.2, 0, 25, 0.48, 21, 0xc8b9a3);
    box(0, 0.68, 0, 21, 3.52, 15.9, 0x324b4b);
    for (const s of both) {
      box(0, 3.31, s * 10.5, 8.8, 0.32, 4.4, 0xb2a58d);
      for (let j = -10; j <= 10; j += 2) box(j, 0.68, s * 8.03, 0.09, 3.5, 0.16, 0xb8976b);
      for (let j = -3; j <= 3; j++) box(j * 3.8, 0.68, s * 9.42, 0.62, 3.52, 0.63, stone);
      for (let j = -2; j <= 2; j++) box(s * 11.37, 0.68, j * 3.5, 0.58, 3.52, 0.58, stone);
    }
    for (let i = 1; i <= 12; i++) {
      part = i;
      const y = 4.2 + (i - 1) * 3.14;
      box(0, y, 0, 24.5, 0.29, 20.5, white);
      box(0, y + 0.29, 0, 23.98, 2.86, 16.98, 0x253c40);
      for (const s of both) {
        for (let j = -8; j <= 8; j++) {
          const x = j * 1.37;
          const pane = pick([0x527276, 0x64868a, 0x415f61, 0x789094, 0x384f55, 0xa49c83]);
          box(x, y + 0.33, s * 8.51, 1.29, 2.53, 0.09, pane);
          if (rnd() > 0.55) box(x - 0.32, y + 0.33, s * 8.57, 0.5, 2.53, 0.04, 0xd8cbb5);
        }
        for (const u of both) {
          box(u * 6.48, y + 0.32, s * 9.94, 10.68, 0.83, 0.12, 0x6c9292);
          box(u * 6.48, y + 1.15, s * 9.94, 10.68, 0.071, 0.12, slate);
          for (let k = 0; k < 7; k++) box(u * (1.3 + k * 1.73), y + 0.32, s * 9.94, 0.057, 0.84, 0.16, slate);
          box(u * 11.91, y + 0.32, s * 9.22, 0.11, 0.86, 1.56, 0x637f82);
          box(u * 11.91, y + 1.15, s * 9.22, 0.13, 0.07, 1.56, slate);
          box(u * 8.62, y + 0.29, s * 9.17, 0.35, 2.86, 2.05, stone);
          box(u * 1.32, y + 0.29, s * 9.16, 0.24, 2.86, 2.08, white);
          const x = u * (i % 3 === 0 ? 9.95 : 3.04);
          box(x, y + 0.3, s * 9.7, 2.65, 0.65, 0.73, stone);
          for (let j = -2; j <= 2; j++) {
            ball(x + j * 0.5, y + 1.02 + rnd() * 0.2, s * 9.72, 0.41, 0.39 + rnd() * 0.26, 0.41, pick(green), 5, 3);
          }
        }
        box(0, y + 0.28, s * 9.21, 2.37, 2.88, 1.45, teak);
        for (let k = -5; k <= 5; k++) box(k * 0.21, y + 0.29, s * 10.08, 0.11, 2.86, 0.28, wood);
        for (let j = -5; j <= 5; j++) {
          const z = j * 1.45;
          box(s * 12.02, y + 0.54, z, 0.08, 2.19, 1.38, pick([0x65868b, 0x354b50, 0x778c8a, 0x4d666c]));
        }
        for (const u of both) {
          box(s * 12.08, y + 0.29, u * 4.5, 0.3, 2.86, 1.61, stone);
          box(s * 12.08, y + 0.29, u * 8.07, 0.3, 2.86, 0.93, stone);
        }
        box(s * 12.08, y + 0.29, 0, 0.29, 2.86, 2.96, teak);
        for (let j = -6; j <= 6; j++) box(s * 12.27, y + 0.29, j * 0.216, 0.26, 2.86, 0.12, wood);
      }
    }
    part = 13;
    let y = 4.2 + 12 * 3.14;
    box(0, y, 0, 24.7, 0.47, 20.7, white);
    y += 0.47;
    box(0, y, 0, 23.4, 0.05, 19.4, 0xbfb5a1);
    box(0, y, 0, 5.44, 2.65, 8.24, stone);
    box(0, y + 2.65, 0, 5.78, 0.28, 8.5, white);
    for (const s of both) {
      box(0, y, 9.96 * s, 24.45, 0.74, 0.25, white);
      box(12 * s, y, 0, 0.25, 0.74, 20, white);
      for (let j = 0; j < 12; j++) {
        const x = -10.7 + j * 1.95;
        ball(x, y + 0.71, s * 9.22, 1.12, 0.45 + rnd() * 0.43, 0.64, pick(green), 6, 3);
      }
      for (const u of both) for (const k of both) box(7.4 * s + u * 2.85, y, k * 5.86, 0.23, 2.65, 0.23, teak);
      for (const u of both) box(7.4 * s + u * 2.85, y + 2.58, 0, 0.25, 0.23, 12.3, teak);
      for (let j = 0; j < 21; j++) box(7.4 * s, y + 2.79, -6 + j * 0.6, 6.4, 0.22, 0.28, wood);
      for (const u of both) {
        box(7.4 * s, y + 0.05, u * 4, 3, 0.55, 1.1, white);
        plant(10.7 * s, y + 0.05, u * 6.7, 0.64);
      }
    }
    return new Float32Array(mesh);
  }

  private buildLevel(only: number): Float32Array {
    let seed = 74812;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];

    const mesh: number[] = [];
    let part = 0;

    const face = (a: number[], b: number[], c: number[], color: number, d?: number[]) => {
      const u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2];
      const p = c[0] - a[0], q = c[1] - a[1], r = c[2] - a[2];
      const nx = v * r - w * q, ny = w * p - u * r, nz = u * q - v * p;
      const L = Math.hypot(nx, ny, nz) || 1;
      const k = 0.74 + 0.32 * Math.max(0, (-nx * 0.52 + ny * 0.73 + nz * 0.44) / L) + (0.09 * ny) / L;
      const rgb = [color >> 16, (color >> 8) & 255, color & 255].map((x) =>
        Math.min(255, Math.round(x * k))
      );
      const tri = (x: number[], y: number[], z: number[]) => mesh.push(...x, ...y, ...z, ...rgb, part);
      tri(a, b, c);
      if (d) tri(a, c, d);
    };

    const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) => {
      const l = x - w / 2, r = x + w / 2, b = y + h, n = z - d / 2, f = z + d / 2;
      const A = [l, y, n], B = [r, y, n], C = [r, y, f], D = [l, y, f];
      const E = [l, b, n], F = [r, b, n], G = [r, b, f], H = [l, b, f];
      face(E, H, G, c, F);
      face(A, B, C, c, D);
      face(A, E, F, c, B);
      face(D, C, G, c, H);
      face(A, D, H, c, E);
      face(B, F, G, c, C);
    };

    const ball = (
      x: number, y: number, z: number, w: number, h: number, d: number,
      col: number, N = 7, K = 4, jitter = 0.18
    ) => {
      let prev: number[][] | undefined;
      for (let i = 0; i <= K; i++) {
        const a = (Math.PI * i) / K;
        const row: number[][] = [];
        for (let j = 0; j < N; j++) {
          const t = ((j + (i % 2) * 0.5) * 6.2831853) / N;
          const m = Math.sin(a) * (1 + (rnd() - 0.5) * jitter);
          row.push([x + w * m * Math.cos(t), y - h * Math.cos(a), z + d * m * Math.sin(t)]);
        }
        if (prev) {
          for (let j = 0; j < N; j++) {
            const k = (j + 1) % N;
            if (i > 1) face(prev[j], row[j], prev[k], col);
            if (i < K) face(row[j], row[k], prev[k], col);
          }
        }
        prev = row;
      }
    };

    const stone = 0xe9dfcb, white = 0xfff6e6, slate = 0x354748, wood = 0xb47947, teak = 0x935835;
    const green = [0x66834b, 0x456940, 0x8e9e4d, 0x3f7554, 0x809c57, 0x507445];
    const both = [-1, 1];
    const plant = (x: number, y: number, z: number, r = 0.32) => {
      box(x, y, z, r * 1.3, r * 1.25, r * 1.3, 0xd6bb97);
      ball(x, y + r * 1.8, z, r, r * 1.4, r, pick(green), 5, 3, 0.5);
    };

    if (!only) {
      box(0, -0.55, 0, 24.45, 0.55, 20.5, stone);
      box(0, 0, 0, 3.03, 0.05, 20.26, 0xbebbad);
      for (const s of both) {
        box(s * 1.52, 0, 0, 0.17, 1.16, 2.05, white);
        for (const u of both) box(s * 1.52, 0, u * 6.13, 0.17, 1.16, 8, white);
        box(s * 0.71, 0.05, -7.32, 1.38, 1.6, 2.94, slate);
        box(s * 0.71, 0.05, -5.82, 1.16, 1.42, 0.09, 0x98a3a0);
        box(s * 0.71, 0.05, -5.76, 0.03, 1.42, 0.05, slate);
        for (let j = 0; j < 9; j++) {
          box(s * 0.69, 0.05, 5 + j * 0.54, 1.29, 0.1 * (s > 0 ? j + 1 : 18 - j), 0.54, 0xe4dbce);
        }
        for (const u of both) plant(s * 1.02, 0.05, u * 3.65);
      }
    }

    for (let n = 1; n <= 4; n++) {
      if (only && only !== n) continue;
      part = n;
      const sx = n === 1 || n === 4 ? -1 : 1;
      const sz = n <= 2 ? 1 : -1;
      const B = (x: number, z: number, w: number, d: number, y: number, h: number, c: number) =>
        box(x * sx, y, z * sz, w, h, d, c);
      if (only) {
        B(6.8, 5.04, 10.84, 10.42, -0.55, 0.57, stone);
        B(1.54, 6.13, 0.17, 8, 0.04, 1.12, white);
        B(1.54, 0.51, 0.17, 1.02, 0.04, 1.12, white);
      }
      const W = (x: number, z: number, w: number, d: number) => B(x, z, w, d, 0.04, 1.1, white);
      const P = (x: number, z: number, r: number) => plant(x * sx, 0.06, z * sz, r);

      B(6.82, 4.27, 10.34, 8.43, 0, 0.055, [0, 0xe7caa6, 0xe1c19d, 0xeaccab, 0xe6c5a1][n]);
      for (let i = 0; i < 27; i++) B(6.81, 0.21 + i * 0.31, 10.29, 0.014, 0.055, 0.005, 0xcbaa88);
      B(6.82, 9.27, 10.44, 1.55, 0.01, 0.05, 0xb8a995);
      W(6.81, 0.08, 10.4, 0.16);
      W(11.98, 4.25, 0.18, 8.52);
      W(7.08, 4.29, 3.78, 0.15);
      W(10.99, 4.29, 1.98, 0.15);
      W(8.06, 6.86, 0.15, 3.37);
      W(8.06, 2.13, 0.15, 4.22);
      W(5.04, 1.56, 0.15, 3.14);
      W(4.64, 4.29, 0.91, 0.15);
      W(2.4, 4.29, 1.62, 0.15);
      W(8.06, 8.46, 0.32, 0.18);
      W(11.71, 8.46, 0.58, 0.18);
      W(1.82, 8.46, 0.48, 0.18);
      B(6.91, 8.46, 9.61, 0.085, 0.06, 0.42, 0x779b9e);
      B(6.91, 8.46, 9.61, 0.09, 0.48, 0.05, slate);
      B(6.83, 10.06, 10.54, 0.1, 0.06, 0.57, 0x739599);
      B(6.83, 10.06, 10.54, 0.13, 0.63, 0.057, slate);
      B(11.97, 9.28, 0.1, 1.62, 0.06, 0.64, slate);
      B(1.66, 9.28, 0.1, 1.62, 0.06, 0.64, slate);

      for (const z of [2.11, 6.49]) {
        B(10.12, z, 2.98, 3.14, 0.06, 0.035, 0xc3ae95);
        B(10.62, z, 2.35, 1.98, 0.1, 0.44, 0xfaf8ed);
        B(11.79, z, 0.13, 2.12, 0.1, 0.76, teak);
        B(10.14, z, 1.49, 2.02, 0.54, 0.093, z < 3 ? 0x91aba5 : 0xb07857);
        for (const s of both) {
          B(11.38, z + s * 0.45, 0.53, 0.79, 0.54, 0.17, white);
          B(11.39, z + s * 1.39, 0.66, 0.65, 0.06, 0.56, wood);
          ball(sx * 11.39, 0.75, sz * (z + s * 1.39), 0.22, 0.17, 0.22, white);
        }
        B(8.5, z + (z < 3 ? -1.53 : 1.43), 0.62, 0.93, 0.06, 0.88, wood);
      }

      B(3.29, 0.51, 3.24, 0.68, 0.06, 0.8, 0xf1efe6);
      B(4.59, 1.72, 0.65, 1.78, 0.06, 0.8, white);
      B(2.65, 0.52, 0.91, 0.52, 0.86, 0.04, slate);
      B(4.57, 1.74, 0.48, 0.68, 0.86, 0.05, 0x87a3a0);
      B(6.54, 2.14, 2.86, 3.98, 0.06, 0.02, 0xb7c9c7);
      B(6.54, 0.72, 2.56, 0.98, 0.08, 0.42, white);
      B(6.54, 0.72, 2.22, 0.65, 0.5, 0.04, 0x86aab4);
      B(5.62, 2.06, 0.75, 0.96, 0.08, 0.65, white);
      B(3.4, 2.82, 1.42, 0.85, 0.07, 0.65, wood);
      for (const i of both) for (const j of both) B(3.4 + i * 0.44, 2.82 + j * 0.7, 0.53, 0.52, 0.07, 0.44, 0x627f73);
      B(4.86, 6.42, 4.4, 3.27, 0.06, 0.039, 0xede0c5);
      B(3.33, 6.48, 1.15, 3.06, 0.1, 0.44, 0x788e7e);
      B(2.82, 6.48, 0.24, 3.06, 0.1, 0.81, 0x607b70);
      for (let j = -1; j <= 1; j++) B(3.42, 6.48 + j * 0.97, 0.87, 0.91, 0.54, 0.17, 0x93a796);
      B(4.21, 5.36, 0.8, 0.86, 0.1, 0.55, 0x93a796);
      B(5.27, 6.44, 1.1, 1.59, 0.11, 0.35, wood);
      B(7.63, 6.67, 0.54, 2.46, 0.06, 0.41, teak);
      B(7.67, 6.67, 0.08, 1.81, 0.47, 0.68, 0x2f383a);
      P(2.16, 7.86, 0.43);
      P(7.35, 8, 0.33);
      P(11.17, 9.39, 0.47);
      P(2.37, 9.4, 0.41);
      for (const s of both) B(5.25 + s, 9.28, 0.66, 0.64, 0.06, 0.49, white);
      B(5.25, 9.28, 0.65, 0.65, 0.06, 0.45, wood);
    }

    return new Float32Array(mesh);
  }
}
