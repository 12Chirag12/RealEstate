import * as THREE from "three";

export interface AranyaTextureSet {
  poolTex: THREE.CanvasTexture;
  poolNormal: THREE.CanvasTexture;
  oakColor: THREE.CanvasTexture;
  oakBump: THREE.CanvasTexture;
  oakNormal: THREE.CanvasTexture;
  travertineColor: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  travertineNormal: THREE.CanvasTexture;
  marbleColor: THREE.CanvasTexture;
  teakColor: THREE.CanvasTexture;
  teakBump: THREE.CanvasTexture;
  teakNormal: THREE.CanvasTexture;
  fabricColor: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  paverColor: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  paverNormal: THREE.CanvasTexture;
  grassColor: THREE.CanvasTexture;
  tvScreenTex: THREE.CanvasTexture;
  artCanvasTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  skyTextures: Record<"morning" | "noon" | "golden" | "dusk", THREE.CanvasTexture>;
  dispose: () => void;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function configureRepeat(
  c: HTMLCanvasElement,
  rx: number,
  ry: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

/** Computes a tangent-space normal map from a grayscale height canvas via Sobel gradients. */
function heightToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  rx: number,
  ry: number,
  strength = 2.2
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext("2d")!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sampleH = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const len = Math.hypot(-dX, -dY, 1) || 1;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dX / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dY / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return configureRepeat(outCanvas, rx, ry, false);
}

function buildPoolNormalTexture(): THREE.CanvasTexture {
  const [hCanvas, hCtx] = makeCanvas(256, 256);
  const img = hCtx.createImageData(256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const wave =
        Math.sin(u * 4 + Math.cos(v * 3)) * 0.35 +
        Math.cos(v * 5 + Math.sin(u * 2)) * 0.35 +
        Math.sin((u + v) * 6) * 0.2;
      const g = Math.max(0, Math.min(255, Math.round((wave * 0.5 + 0.5) * 255)));
      const idx = (y * 256 + x) * 4;
      d[idx] = g;
      d[idx + 1] = g;
      d[idx + 2] = g;
      d[idx + 3] = 255;
    }
  }
  hCtx.putImageData(img, 0, 0);
  return heightToNormalTexture(hCanvas, 4, 12, 1.8);
}

function buildPoolTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#0ea5e9");
  grad.addColorStop(0.45, "#14b8a6");
  grad.addColorStop(1, "#0284c7");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle submerged mosaic pool tile grid
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 512; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Sunlit caustic shimmer rings
  const rng = makeRng(101);
  for (let i = 0; i < 85; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const rx = 18 + rng() * 36;
    const ry = 7 + rng() * 14;
    ctx.strokeStyle = `rgba(224, 247, 255, ${(0.12 + rng() * 0.22).toFixed(2)})`;
    ctx.lineWidth = 1.5 + rng() * 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  return configureRepeat(c, 2, 5, true);
}

function buildOakPair(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);
  const rng = makeRng(204);

  ctx.fillStyle = "#b8885a";
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = "#909090";
  bctx.fillRect(0, 0, 512, 512);

  const plankH = 32;
  const tones = ["#c29468", "#b48356", "#aa794d", "#cc9f74", "#9f6f44"];

  for (let row = 0; row < 512 / plankH; row++) {
    const y = row * plankH;
    const offset = ((row * 137) % 512);
    const cuts = [offset, (offset + 256) % 512];
    cuts.sort((a, bVal) => a - bVal);
    const segs = [0, ...cuts, 512];

    for (let s = 0; s < segs.length - 1; s++) {
      const x0 = segs[s];
      const w = segs[s + 1] - x0;
      if (w <= 2) continue;
      ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
      ctx.fillRect(x0, y, w, plankH - 1);

      // Fine organic wood grain streaks
      for (let g = 0; g < 16; g++) {
        const gy = y + 2 + rng() * (plankH - 4);
        ctx.strokeStyle =
          rng() > 0.5 ? "rgba(120, 74, 34, 0.11)" : "rgba(255, 245, 228, 0.13)";
        ctx.lineWidth = 0.8 + rng() * 1.1;
        ctx.beginPath();
        ctx.moveTo(x0, gy);
        ctx.bezierCurveTo(
          x0 + w * 0.33,
          gy + (rng() - 0.5) * 3,
          x0 + w * 0.66,
          gy + (rng() - 0.5) * 3,
          x0 + w,
          gy
        );
        ctx.stroke();

        bctx.strokeStyle = "rgba(70,70,70,0.22)";
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(x0, gy);
        bctx.lineTo(x0 + w, gy);
        bctx.stroke();
      }
    }

    // Crisp plank seam grooves
    ctx.fillStyle = "rgba(92, 58, 28, 0.28)";
    ctx.fillRect(0, y + plankH - 2, 512, 2);
    bctx.fillStyle = "#202020";
    bctx.fillRect(0, y + plankH - 2, 512, 2);

    for (const cut of cuts) {
      ctx.fillRect(cut, y, 2, plankH);
      bctx.fillRect(cut, y, 2, plankH);
    }
  }

  return [configureRepeat(c, 3.5, 3.5, true), configureRepeat(b, 3.5, 3.5, false)];
}

function buildTravertinePair(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(512, 512);
  const [b, bctx] = makeCanvas(512, 512);
  const rng = makeRng(309);

  ctx.fillStyle = "#eee7d9";
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, 512, 512);

  // Horizontal sedimentary limestone bands
  for (let i = 0; i < 90; i++) {
    const y = rng() * 512;
    const h = 2 + rng() * 14;
    ctx.fillStyle =
      rng() > 0.45
        ? `rgba(214, 200, 176, ${(0.08 + rng() * 0.16).toFixed(2)})`
        : `rgba(255, 252, 245, ${(0.1 + rng() * 0.18).toFixed(2)})`;
    ctx.fillRect(0, y, 512, h);

    bctx.fillStyle =
      rng() > 0.5 ? "rgba(110,110,110,0.18)" : "rgba(165,165,165,0.14)";
    bctx.fillRect(0, y, 512, h * 0.7);
  }

  // Subtle architectural stone block coursing
  ctx.strokeStyle = "rgba(160, 146, 122, 0.24)";
  ctx.lineWidth = 1.5;
  bctx.strokeStyle = "#484848";
  bctx.lineWidth = 1.5;
  for (let y = 0; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(512, y);
    bctx.stroke();
  }

  return [configureRepeat(c, 2, 2, true), configureRepeat(b, 2, 2, false)];
}

function buildMarbleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rng = makeRng(417);
  ctx.fillStyle = "#fafbfc";
  ctx.fillRect(0, 0, 512, 512);

  // Soft cloudy marble undertone
  for (let i = 0; i < 24; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 60 + rng() * 110;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, "rgba(215, 224, 236, 0.2)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Crisp Statuario mineral veins
  for (let v = 0; v < 14; v++) {
    let x = rng() * 512;
    let y = 0;
    ctx.strokeStyle =
      v % 3 === 0 ? "rgba(180, 146, 98, 0.22)" : "rgba(118, 134, 158, 0.25)";
    ctx.lineWidth = 0.7 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 12; step++) {
      y += 512 / 12;
      x += (rng() - 0.45) * 48;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return configureRepeat(c, 1.5, 1.5, true);
}

function buildTeakPair(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rng = makeRng(521);

  ctx.fillStyle = "#8c5330";
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 120; i++) {
    const x = rng() * 256;
    const w = 1 + rng() * 3.5;
    ctx.fillStyle =
      rng() > 0.45
        ? `rgba(54, 28, 12, ${(0.09 + rng() * 0.16).toFixed(2)})`
        : `rgba(184, 118, 72, ${(0.08 + rng() * 0.14).toFixed(2)})`;
    ctx.fillRect(x, 0, w, 256);

    bctx.fillStyle = rng() > 0.5 ? "rgba(65,65,65,0.22)" : "rgba(155,155,155,0.16)";
    bctx.fillRect(x, 0, w, 256);
  }
  return [configureRepeat(c, 1, 2, true), configureRepeat(b, 1, 2, false)];
}

function buildFabricPair(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rng = makeRng(633);

  ctx.fillStyle = "#efede8";
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 256, 256);

  // Micro-fine bouclé weave instead of coarse grid stripes
  for (let s = 0; s < 4200; s++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const light = rng() > 0.5;
    ctx.fillStyle = light ? "rgba(255,255,255,0.16)" : "rgba(110,104,96,0.09)";
    ctx.fillRect(x, y, 2, 1.5);
    bctx.fillStyle = light ? "#949494" : "#6c6c6c";
    bctx.fillRect(x, y, 2, 1.5);
  }
  return [configureRepeat(c, 8, 8, true), configureRepeat(b, 8, 8, false)];
}

function buildPaverPair(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const [c, ctx] = makeCanvas(256, 256);
  const [b, bctx] = makeCanvas(256, 256);
  const rng = makeRng(741);

  ctx.fillStyle = "#ddd4c4";
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = "#929292";
  bctx.fillRect(0, 0, 256, 256);

  const cell = 64;
  for (let gx = 0; gx < 256; gx += cell) {
    for (let gy = 0; gy < 256; gy += cell) {
      const shade = Math.floor((rng() - 0.5) * 14);
      ctx.fillStyle = `rgb(${222 + shade}, ${213 + shade}, ${197 + shade})`;
      ctx.fillRect(gx + 1, gy + 1, cell - 2, cell - 2);
    }
  }
  ctx.strokeStyle = "rgba(128, 118, 102, 0.34)";
  ctx.lineWidth = 2;
  bctx.strokeStyle = "#353535";
  bctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += cell) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, i);
    bctx.lineTo(256, i);
    bctx.stroke();
  }
  return [configureRepeat(c, 5, 5, true), configureRepeat(b, 5, 5, false)];
}

function buildGrassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rng = makeRng(819);
  ctx.fillStyle = "#485a3a";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    ctx.fillStyle =
      rng() > 0.45 ? "rgba(104, 126, 79, 0.34)" : "rgba(42, 56, 32, 0.42)";
    ctx.fillRect(x, y, 1.5 + rng() * 2.5, 2 + rng() * 3.5);
  }
  return configureRepeat(c, 6, 6, true);
}

function buildTvArtworkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, "#191c24");
  sky.addColorStop(0.5, "#3f4c5e");
  sky.addColorStop(0.82, "#c69267");
  sky.addColorStop(1, "#2a2723");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 256);

  const sun = ctx.createRadialGradient(340, 140, 8, 340, 140, 105);
  sun.addColorStop(0, "rgba(255, 234, 204, 0.92)");
  sun.addColorStop(0.45, "rgba(218, 152, 96, 0.32)");
  sun.addColorStop(1, "rgba(25, 28, 36, 0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCanvasArtTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Crisp off-white museum mat board
  ctx.fillStyle = "#f2eee6";
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm plaster gallery paper background
  const grad = ctx.createLinearGradient(34, 34, 478, 478);
  grad.addColorStop(0, "#e9e2d6");
  grad.addColorStop(0.55, "#ddd5c7");
  grad.addColorStop(1, "#cfc6b6");
  ctx.fillStyle = grad;
  ctx.fillRect(34, 34, 444, 444);

  // Architectural geometric minimalism (warm stone, charcoal, ivory blocks)
  ctx.fillStyle = "rgba(252, 249, 244, 0.92)";
  ctx.fillRect(68, 72, 195, 220);
  ctx.fillStyle = "rgba(38, 41, 46, 0.88)";
  ctx.beginPath();
  ctx.arc(286, 265, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(168, 134, 102, 0.74)";
  ctx.fillRect(210, 290, 200, 118);

  ctx.strokeStyle = "rgba(30, 34, 40, 0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(34, 34, 444, 444);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  g.addColorStop(0.0, "rgba(11, 18, 34, 0.34)");
  g.addColorStop(0.45, "rgba(11, 18, 34, 0.14)");
  g.addColorStop(0.8, "rgba(11, 18, 34, 0.03)");
  g.addColorStop(1.0, "rgba(11, 18, 34, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function buildSkyTexture(
  topColor: string,
  midColor: string,
  horizonColor: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, topColor);
  g.addColorStop(0.42, midColor);
  g.addColorStop(0.56, horizonColor);
  g.addColorStop(1.0, horizonColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPbrTextureSet(): AranyaTextureSet {
  const poolTex = buildPoolTexture();
  const poolNormal = buildPoolNormalTexture();
  const [oakColor, oakBump] = buildOakPair();
  const oakNormal = heightToNormalTexture(oakBump.image as HTMLCanvasElement, 3.5, 3.5, 2.1);
  const [travertineColor, travertineBump] = buildTravertinePair();
  const travertineNormal = heightToNormalTexture(
    travertineBump.image as HTMLCanvasElement,
    2,
    2,
    2.4
  );
  const marbleColor = buildMarbleTexture();
  const [teakColor, teakBump] = buildTeakPair();
  const teakNormal = heightToNormalTexture(teakBump.image as HTMLCanvasElement, 1, 2, 2.0);
  const [fabricColor, fabricBump] = buildFabricPair();
  const fabricNormal = heightToNormalTexture(fabricBump.image as HTMLCanvasElement, 8, 8, 1.4);
  const [paverColor, paverBump] = buildPaverPair();
  const paverNormal = heightToNormalTexture(paverBump.image as HTMLCanvasElement, 5, 5, 2.6);
  const grassColor = buildGrassTexture();
  const tvScreenTex = buildTvArtworkTexture();
  const artCanvasTex = buildCanvasArtTexture();
  const contactShadowTex = buildContactShadowTexture();

  const skyTextures = {
    morning: buildSkyTexture("#a6cbf6", "#e4eefb", "#f6f8fd"),
    noon: buildSkyTexture("#89bff5", "#e1ecfc", "#f4f7fc"),
    golden: buildSkyTexture("#82a9da", "#f5dcc0", "#fbf5eb"),
    dusk: buildSkyTexture("#385185", "#94a6d2", "#e4ebf7"),
  };

  const all: THREE.Texture[] = [
    poolTex,
    poolNormal,
    oakColor,
    oakBump,
    oakNormal,
    travertineColor,
    travertineBump,
    travertineNormal,
    marbleColor,
    teakColor,
    teakBump,
    teakNormal,
    fabricColor,
    fabricBump,
    fabricNormal,
    paverColor,
    paverBump,
    paverNormal,
    grassColor,
    tvScreenTex,
    artCanvasTex,
    contactShadowTex,
    skyTextures.morning,
    skyTextures.noon,
    skyTextures.golden,
    skyTextures.dusk,
  ];

  return {
    poolTex,
    poolNormal,
    oakColor,
    oakBump,
    oakNormal,
    travertineColor,
    travertineBump,
    travertineNormal,
    marbleColor,
    teakColor,
    teakBump,
    teakNormal,
    fabricColor,
    fabricBump,
    fabricNormal,
    paverColor,
    paverBump,
    paverNormal,
    grassColor,
    tvScreenTex,
    artCanvasTex,
    contactShadowTex,
    skyTextures,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
