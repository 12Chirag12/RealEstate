import * as THREE from "three";
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from "three-mesh-bvh";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { N8AOPass } from "n8ao";

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;
import { COMMERCIAL_PROPERTY } from "@/data/propertyConfig";
import { PROPERTY, type RenderMode, type SolarPresetKey } from "@/data/residences";
import { SUN_PRESETS } from "@/lib/aranyaEngine";
import { createPbrTextureSet, type AranyaTextureSet } from "@/lib/aranyaTextures";
import {
  bathroomWallSegments,
  routeThroughSuite,
  canonicalToWorld,
  detectRoomAtCanonical,
  resolveSuiteCollision,
  SUITE_ROOMS,
  unitSigns,
  worldToCanonical,
  type ExplorerMode,
  type RoomZone,
} from "@/lib/apartmentWalkthroughData";

export { SUN_PRESETS };

export type BlockCameraAngle = "aerial" | "podium" | "pool" | "roof";
export type InteriorTheme = "oak-sage" | "marble-charcoal" | "coastal-travertine";

export const GRAPHICS_OPTIONS = ["auto", "low", "balanced", "high", "ultra"] as const;
export type GraphicsQuality = (typeof GRAPHICS_OPTIONS)[number];
type RenderQuality = Exclude<GraphicsQuality, "auto">;

const GRAPHICS_PROFILES = {
  low: { pixelRatio: 0.65, shadowSize: 768 },
  balanced: { pixelRatio: 1, shadowSize: 1024 },
  high: { pixelRatio: 1.35, shadowSize: 1536 },
  ultra: { pixelRatio: 1.75, shadowSize: 2048 },
};

const LIGHTING = {
  morning: { sky: "#78a6cf", horizon: "#dfd8c8", sun: "#ffdfb4", sunPower: 2.05, skyPower: 0.72, exposure: 1.02, envPower: 0.48, facade: 0.25, fixtures: 1.0, hdr: "/aranya-morning.hdr" },
  noon: { sky: "#5c96cc", horizon: "#cedbe0", sun: "#fffbef", sunPower: 2.35, skyPower: 0.72, exposure: 1.0, envPower: 0.46, facade: 0.14, fixtures: 0.85, hdr: "/aranya-daylight.hdr" },
  golden: { sky: "#3b4b63", horizon: "#f4bc76", sun: "#ffbe73", sunPower: 2.45, skyPower: 0.62, exposure: 1.04, envPower: 0.56, facade: 3.15, fixtures: 1.9, hdr: "/aranya-golden.hdr" },
  dusk: { sky: "#121a2d", horizon: "#2c344c", sun: "#9db8f2", sunPower: 0.28, skyPower: 0.22, exposure: 0.94, envPower: 0.26, facade: 3.4, fixtures: 3.4, hdr: "/aranya-night.hdr" },
} satisfies Record<SolarPresetKey, { sky: string; horizon: string; sun: string; sunPower: number; skyPower: number; exposure: number; envPower: number; facade: number; fixtures: number; hdr: string }>;

type GlbAssetKey =
  | "sofa"
  | "coffeeTable"
  | "modernCoffeeTable"
  | "diningChair"
  | "chandelier"
  | "armchair"
  | "loungeChair"
  | "cabinet"
  | "throwPillows"
  | "plant"
  | "plantBushy"
  | "roundSideTable"
  | "palm"
  | "sedan"
  | "shrub"
  | "shrubLow"
  | "fern"
  | "streetLamp"
  | "shelf";

const GLTF_URLS: Record<GlbAssetKey, string> = {
  sofa: "/aranya-sofa.glb",
  coffeeTable: "/models/coffee_table_round_01/coffee_table_round_01_1k.gltf",
  modernCoffeeTable: "/models/modern_coffee_table_02/modern_coffee_table_02_1k.gltf",
  diningChair: "/models/dining_chair_02/dining_chair_02_1k.gltf",
  chandelier: "/models/modern_ceiling_lamp_01/modern_ceiling_lamp_01_1k.gltf",
  armchair: "/models/modern_arm_chair_01/modern_arm_chair_01_1k.gltf",
  loungeChair: "/models/mid_century_lounge_chair/mid_century_lounge_chair_1k.gltf",
  cabinet: "/models/modern_wooden_cabinet/modern_wooden_cabinet_1k.gltf",
  throwPillows: "/models/throw_pillows_01/throw_pillows_01_1k.gltf",
  plant: "/models/potted_plant_02/potted_plant_02_1k.gltf",
  plantBushy: "/models/potted_plant_04/potted_plant_04_1k.gltf",
  roundSideTable: "/models/round_wooden_table_01/round_wooden_table_01_1k.gltf",
  palm: "/aranya-palm.glb",
  sedan: "/aranya-sedan.glb",
  shrub: "/models/shrub_02/shrub_02_1k.gltf",
  shrubLow: "/models/shrub_04/shrub_04_1k.gltf",
  fern: "/models/fern_02/fern_02_1k.gltf",
  streetLamp: "/models/street_lamp_02/street_lamp_02_1k.gltf",
  shelf: "/models/Shelf_01/Shelf_01_1k.gltf",
};

export interface WalkTelemetry {
  room: RoomZone;
  lx: number;
  lz: number;
  yawRad: number;
  speed: number;
}

export interface CameraSnapshot {
  azimuth: number;
  elevation: number;
  zoom: number;
}

interface OrbitState {
  azimuth: number;
  elevation: number;
  distance: number;
  target: THREE.Vector3;
}

interface OrbitTransition {
  startTime: number;
  duration: number;
  from: OrbitState;
  to: OrbitState;
  onArrive?: () => void;
}

interface WalkGlide {
  startTime: number;
  duration: number;
  points: { lx: number; lz: number; distance: number }[];
  fromYaw: number;
  fromPitch: number;
  distance: number;
  toYaw: number;
  toPitch: number;
}

const FLOOR_BASE_Y = PROPERTY.podiumHeightM;
const FLOOR_HEIGHT = PROPERTY.floorHeightM;
const CLEAR_WALL_H = 2.86;
const DIORAMA_WALL_H = 1.62;
const CUTAWAY_WALL_H = 1.18;

const SUITE_CENTERS: readonly [number, number][] = [
  [0, 0],
  [-6.8, 5.05],
  [6.8, 5.05],
  [6.8, -5.05],
  [-6.8, -5.05],
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export class AranyaWebGLScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private n8aoPass: N8AOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSkyTop: { value: THREE.Color };
    uSkyMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uCloudTint: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
  };
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private bounceLight: THREE.DirectionalLight;
  private quality: RenderQuality = "balanced";
  private requestedQuality: GraphicsQuality = "auto";
  private visible = true;
  private frameCount = 0;
  private sampleAt = performance.now();
  private lowSamples = 0;
  private assetsRequested = false;
  private sunPreset: SolarPresetKey = COMMERCIAL_PROPERTY.defaultSolarPreset;
  private environments = new Map<SolarPresetKey | "interior", THREE.DataTexture>();
  private loadingEnvironments = new Set<SolarPresetKey | "interior">();
  private surfaceMaps: THREE.Texture[] = [];
  private poolAngle = false;
  private interiorLights: THREE.PointLight[] = [];
  private reflectors: Reflector[] = [];

  private gltfAssets = new Map<GlbAssetKey, THREE.Group>();
  private interiorTheme: InteriorTheme = "oak-sage";

  private siteGroup = new THREE.Group();
  private towerFloors: THREE.Group[] = [];
  private roofGroup = new THREE.Group();
  private floorPlateGroup = new THREE.Group();
  private interiorWalkGroup = new THREE.Group();
  private floorHighlightMesh: THREE.Mesh;
  private unitHighlightMesh: THREE.Mesh;

  private waypointMeshes: { roomId: string; group: THREE.Group; ring: THREE.Mesh }[] = [];
  private interactiveTowerMeshes: THREE.Object3D[] = [];
  private interactiveUnitMeshes: THREE.Object3D[] = [];
  private staticWireframeLines: THREE.LineSegments[] = [];
  private dynamicWireframeLines: THREE.LineSegments[] = [];
  private hoveredWaypointId: string | null = null;

  private textures: AranyaTextureSet;

  private mats: {
    stone: THREE.MeshStandardMaterial;
    whiteWall: THREE.MeshStandardMaterial;
    interiorWall: THREE.MeshStandardMaterial;
    slab: THREE.MeshStandardMaterial;
    marble: THREE.MeshStandardMaterial;
    slate: THREE.MeshStandardMaterial;
    chrome: THREE.MeshStandardMaterial;
    teak: THREE.MeshStandardMaterial;
    woodLight: THREE.MeshStandardMaterial;
    oakFloor: THREE.MeshStandardMaterial;
    balconyTile: THREE.MeshStandardMaterial;
    cobble: THREE.MeshStandardMaterial;
    grass: THREE.MeshStandardMaterial;
    road: THREE.MeshStandardMaterial;
    glass: THREE.MeshPhysicalMaterial;
    water: THREE.MeshPhysicalMaterial;
    fabricSage: THREE.MeshStandardMaterial;
    fabricSand: THREE.MeshStandardMaterial;
    linenWhite: THREE.MeshStandardMaterial;
    terracotta: THREE.MeshStandardMaterial;
    accentBlue: THREE.MeshStandardMaterial;
    tvScreen: THREE.MeshStandardMaterial;
    artCanvas: THREE.MeshStandardMaterial;
    warmGlow: THREE.MeshStandardMaterial;
    facadeGlow: THREE.MeshStandardMaterial;
    mirror: THREE.MeshStandardMaterial;
    ceiling: THREE.MeshStandardMaterial;
    contactShadow: THREE.MeshBasicMaterial;
    cadEdge: THREE.LineBasicMaterial;
  };

  private mode: ExplorerMode = 0;
  private activeFloor = 8;
  private activeUnit = 1;
  private hoverFloor = 0;
  private hoverUnit = 0;
  private renderMode: RenderMode = "arch";
  private spin = false;

  private orbit: OrbitState = {
    azimuth: 0.56,
    elevation: 0.36,
    distance: 48,
    target: new THREE.Vector3(0, 18.5, 0),
  };
  private orbitTransition: OrbitTransition | null = null;

  // Walkthrough FPS state (canonical suite coordinates + world yaw/pitch + velocity damping)
  private playerLx = 5.2;
  private playerLz = 6.35;
  private playerYaw = 0;
  private playerPitch = -0.04;
  private velFwd = 0;
  private velStr = 0;
  private walkGlide: WalkGlide | null = null;
  private keys = new Set<string>();
  private virtualInput = { forward: 0, strafe: 0, yaw: 0, pitch: 0 };
  private walkBobPhase = 0;

  private raycaster = new THREE.Raycaster();
  private rafId = 0;
  private lastFrameTime = performance.now();
  private lastOrbitPose = new THREE.Vector4(Infinity, Infinity, Infinity, Infinity);
  private disposed = false;
  private lastTelemetryTime = 0;

  public onPerformance?: (sample: { fps: number; quality: RenderQuality }) => void;
  public onOrbitChange?: (snap: CameraSnapshot) => void;
  public onWalkTelemetry?: (telemetry: WalkTelemetry) => void;
  public onWaypointClick?: (roomId: string) => void;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#e2a273");
    this.scene.fog = new THREE.Fog("#dba67c", 108, 310);

    // Physical Image-Based Lighting (IBL) for realistic glass, metal, & oak reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.46;
    roomEnv.dispose();
    pmrem.dispose();

    const w = canvas.clientWidth || 1200;
    const h = canvas.clientHeight || 800;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.12, 420);

    this.textures = createPbrTextureSet();

    // Real-time GLSL Volumetric FBM Cloud Canopy + Rayleigh Atmospheric Sky Dome
    this.skyUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
      uSkyTop: { value: new THREE.Color("#7cb6f2") },
      uSkyMid: { value: new THREE.Color("#dceafb") },
      uHorizon: { value: new THREE.Color("#f3f6fc") },
      uCloudTint: { value: new THREE.Color("#ffffff") },
      uSunColor: { value: new THREE.Color("#fff5df") },
    };
    const skyShaderMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uHorizon;
        uniform vec3 uCloudTint;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 4; i++) {
            v += amp * noise2(p);
            p = rot * p * 2.04 + vec2(11.3, 7.1);
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 sunDir = normalize(uSunDir);
          float sunAmt = max(dot(dir, sunDir), 0.0);

          // Rich twilight-to-golden Rayleigh & Mie sunset sky gradient
          vec3 baseSky = mix(uHorizon, uSkyMid, smoothstep(0.0, 0.28, h));
          baseSky = mix(baseSky, uSkyTop, smoothstep(0.22, 0.82, h));

          // Warm solar atmospheric scatter + sun core peeking behind podium horizon
          baseSky += uSunColor * (
            pow(sunAmt, 4.5) * 0.42 +
            pow(sunAmt, 24.0) * 0.46 +
            pow(sunAmt, 280.0) * 1.15
          );

          // Sculpted multi-octave volumetric sunset clouds with sunlit golden bottoms
          if (dir.y > 0.015) {
            vec2 cloudUv = dir.xz / (dir.y + 0.16);
            vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
            float d0 = fbm(cloudUv * 0.44 + drift);
            float d1 = fbm(cloudUv * 1.08 - drift * 1.2 + vec2(d0 * 0.65));
            float density = smoothstep(0.41, 0.80, d0 * 0.66 + d1 * 0.44);
            float horizonFade = smoothstep(0.015, 0.16, dir.y);
            float litSide = fbm((cloudUv + normalize(sunDir.xz + vec2(0.001)) * 0.22) * 0.44 + drift);
            float rimLight = clamp(0.55 + (d0 - litSide) * 1.7, 0.28, 1.0);
            vec3 shadowTint = mix(uSkyTop * 0.82, uSkyMid * 0.94, rimLight);
            vec3 cloudCol = mix(shadowTint, uCloudTint * 1.12, rimLight * 0.82);
            cloudCol += uSunColor * (pow(sunAmt, 3.2) * 0.55 + 0.12) * rimLight * density;
            baseSky = mix(baseSky, cloudCol, density * horizonFade * 0.82);
          }

          gl_FragColor = vec4(baseSky, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(285, 36, 24), skyShaderMat);
    this.scene.add(this.skyDome);

    this.mats = {
      stone: new THREE.MeshStandardMaterial({
        map: this.textures.travertineColor,
        normalMap: this.textures.travertineNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.74,
        metalness: 0.03,
      }),
      whiteWall: new THREE.MeshStandardMaterial({
        color: "#fdfaf4",
        roughness: 0.72,
        metalness: 0.02,
      }),
      interiorWall: new THREE.MeshStandardMaterial({
        color: "#ece7de",
        normalMap: this.textures.travertineNormal,
        normalScale: new THREE.Vector2(0.18, 0.18),
        roughness: 0.8,
        metalness: 0.02,
      }),
      slab: new THREE.MeshStandardMaterial({
        color: "#e7e1d3",
        roughness: 0.66,
        metalness: 0.04,
      }),
      marble: new THREE.MeshStandardMaterial({
        map: this.textures.marbleColor,
        roughness: 0.14,
        metalness: 0.05,
        envMapIntensity: 1.28,
      }),
      slate: new THREE.MeshStandardMaterial({
        color: "#3a3c35",
        roughness: 0.48,
        metalness: 0.62,
      }),
      chrome: new THREE.MeshStandardMaterial({
        color: "#e2e8f0",
        roughness: 0.14,
        metalness: 0.94,
        envMapIntensity: 1.25,
      }),
      teak: new THREE.MeshStandardMaterial({
        map: this.textures.teakColor,
        normalMap: this.textures.teakNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.48,
        metalness: 0.05,
      }),
      woodLight: new THREE.MeshStandardMaterial({
        map: this.textures.teakColor,
        normalMap: this.textures.teakNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        color: "#d49a6a",
        roughness: 0.44,
        metalness: 0.04,
      }),
      oakFloor: new THREE.MeshStandardMaterial({
        map: this.textures.oakColor,
        normalMap: this.textures.oakNormal,
        normalScale: new THREE.Vector2(0.62, 0.62),
        roughness: 0.34,
        metalness: 0.05,
        envMapIntensity: 0.92,
      }),
      balconyTile: new THREE.MeshStandardMaterial({
        map: this.textures.paverColor,
        normalMap: this.textures.paverNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.8,
        metalness: 0.03,
      }),
      cobble: new THREE.MeshStandardMaterial({
        map: this.textures.paverColor,
        normalMap: this.textures.paverNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        color: "#6b665f",
        roughness: 0.82,
        metalness: 0.04,
      }),
      grass: new THREE.MeshStandardMaterial({
        map: this.textures.grassColor,
        roughness: 0.92,
        metalness: 0.0,
      }),
      road: new THREE.MeshStandardMaterial({
        color: "#53534c",
        roughness: 0.88,
        metalness: 0.02,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: "#8da7a3",
        transparent: true,
        opacity: 0.37,
        roughness: 0.05,
        metalness: 0.12,
        reflectivity: 0.94,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 0.95,
        depthWrite: false,
      }),
      water: new THREE.MeshPhysicalMaterial({
        color: "#75b1ae",
        map: this.textures.poolTex,
        normalMap: this.textures.poolNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        transparent: true,
        opacity: 0.56,
        roughness: 0.06,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.5,
      }),
      fabricSage: new THREE.MeshStandardMaterial({
        map: this.textures.fabricColor,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.42, 0.42),
        color: "#6b887a",
        roughness: 0.88,
        metalness: 0.01,
      }),
      fabricSand: new THREE.MeshStandardMaterial({
        map: this.textures.fabricColor,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.42, 0.42),
        color: "#dfd4c3",
        roughness: 0.86,
        metalness: 0.01,
      }),
      linenWhite: new THREE.MeshStandardMaterial({
        map: this.textures.fabricColor,
        normalMap: this.textures.fabricNormal,
        normalScale: new THREE.Vector2(0.32, 0.32),
        color: "#f7f5f0",
        transparent: true,
        opacity: 0.82,
        roughness: 0.9,
      }),
      terracotta: new THREE.MeshStandardMaterial({
        color: "#c06c4d",
        roughness: 0.78,
        metalness: 0.02,
      }),
      accentBlue: new THREE.MeshStandardMaterial({
        color: "#95693f",
        emissive: "#1d4ed8",
        emissiveIntensity: 3.1,
        roughness: 0.35,
      }),
      tvScreen: new THREE.MeshStandardMaterial({
        map: this.textures.tvScreenTex,
        emissive: "#ffffff",
        emissiveMap: this.textures.tvScreenTex,
        emissiveIntensity: 1.45,
        roughness: 0.12,
        metalness: 0.25,
      }),
      artCanvas: new THREE.MeshStandardMaterial({
        map: this.textures.artCanvasTex,
        roughness: 0.72,
      }),
      warmGlow: new THREE.MeshStandardMaterial({
        color: "#fff8eb",
        emissive: "#ffcf8a",
        emissiveIntensity: 5.2,
        roughness: 0.25,
      }),
      facadeGlow: new THREE.MeshStandardMaterial({
        color: "#fff3df",
        emissive: "#ffd296",
        emissiveIntensity: 0.25,
        roughness: 0.3,
      }),
      mirror: new THREE.MeshStandardMaterial({
        color: "#dce8f5",
        metalness: 0.96,
        roughness: 0.04,
        envMapIntensity: 1.55,
      }),
      ceiling: new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: this.textures.contactShadowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
      cadEdge: new THREE.LineBasicMaterial({
        color: "#95693f",
        transparent: true,
        opacity: 0.48,
      }),
    };

    // Multi-bounce Global Illumination Lighting Rig (Directional Sun + Sky Hemi + Bounce GI + Spherical-Harmonics LightProbe)
    this.hemiLight = new THREE.HemisphereLight("#ffffff", "#dcd2c4", 0.52);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight("#fffaf0", 1.52);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 195;
    const d = 54;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d + 16;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.normalBias = 0.024;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight("#dbeafe", 0.26);
    this.fillLight.position.set(-45, 32, -40);
    this.scene.add(this.fillLight);

    // Upward warm travertine ground-bounce light simulating indirect sunlight GI on overhangs & ceilings
    this.bounceLight = new THREE.DirectionalLight("#ffedd6", 0.18);
    this.bounceLight.position.set(16, -24, 18);
    this.scene.add(this.bounceLight);

    // Highlight ring for hovered/selected floor in Full Block mode (subtle idle accent, bright on hover)
    const ringGeo = new THREE.BoxGeometry(25.05, 0.34, 21.05);
    const ringMat = new THREE.MeshBasicMaterial({
      color: "#95693f",
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    this.floorHighlightMesh = new THREE.Mesh(ringGeo, ringMat);
    const ringWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(ringGeo),
      new THREE.LineBasicMaterial({ color: "#c59159", transparent: true, opacity: 0.36 })
    );
    this.floorHighlightMesh.add(ringWire);
    this.scene.add(this.floorHighlightMesh);
    this.unitHighlightMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 9.8),
      new THREE.MeshBasicMaterial({ color: "#b28b51", transparent: true, opacity: 0.23, depthWrite: false })
    );
    this.unitHighlightMesh.rotation.x = -Math.PI / 2;
    this.unitHighlightMesh.visible = false;
    this.scene.add(this.unitHighlightMesh);

    this.buildSiteBlock();
    this.buildTowerFloors();
    this.buildRooftopPergola();
    this.loadSiteModels();
    this.batchOpaqueMeshes(this.siteGroup);
    this.batchOpaqueMeshes(this.roofGroup);
    this.towerFloors.forEach((floor) => this.batchOpaqueMeshes(floor, this.interactiveTowerMeshes));

    this.scene.add(this.siteGroup);
    this.scene.add(this.roofGroup);
    this.scene.add(this.floorPlateGroup);
    this.scene.add(this.interiorWalkGroup);

    this.rebuildActiveFloorGeometry();
    this.setSunPreset(COMMERCIAL_PROPERTY.defaultSolarPreset);
    this.loadSurfaceMaps();
    this.updateOrbitCamera(0);
    this.resize();
    this.startLoop();
  }

  private setupPostProcessing(w: number, h: number) {
    try {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: 0,
      });
      const composer = new EffectComposer(this.renderer, rt);
      const n8ao = new N8AOPass(this.scene, this.camera, w, h);
      n8ao.configuration.aoSamples = this.quality === "ultra" ? 24 : 12;
      n8ao.configuration.denoiseSamples = 8;
      n8ao.configuration.aoRadius = this.mode >= 2 ? 0.65 : 1.2;
      n8ao.configuration.distanceFalloff = 1;
      n8ao.configuration.intensity = 1.55;
      n8ao.configuration.gammaCorrection = false;
      n8ao.configuration.halfRes = true;

      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.35, 2.15);
      this.outputPass = new OutputPass();
      this.smaaPass = new SMAAPass();
      composer.addPass(n8ao);
      composer.addPass(this.bloomPass);
      composer.addPass(this.outputPass);
      composer.addPass(this.smaaPass);

      this.composer = composer;
      this.n8aoPass = n8ao;
    } catch {
      this.composer = null;
      this.n8aoPass = null;
      this.bloomPass = null;
    }
  }

  public setQuality(request: GraphicsQuality) {
    this.requestedQuality = request;
    this.lowSamples = 0;
    this.applyQuality(request === "auto" ? "balanced" : request);
  }

  private applyQuality(quality: RenderQuality) {
    this.quality = quality;
    const profile = GRAPHICS_PROFILES[quality];
    const ratio = Math.min(window.devicePixelRatio || 1, profile.pixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.shadowMap.enabled = quality !== "low";
    this.fillLight.visible = this.bounceLight.visible = quality !== "low";
    const shadow = this.sunLight.shadow;
    if (shadow.mapSize.x !== profile.shadowSize) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.setScalar(profile.shadowSize);
    }
    this.renderer.shadowMap.needsUpdate = true;
    if (quality === "high" || quality === "ultra") {
      if (!this.composer) this.setupPostProcessing(this.canvas.clientWidth, this.canvas.clientHeight);
    }
    if (this.n8aoPass) this.n8aoPass.configuration.aoSamples = quality === "ultra" ? 24 : 12;
    this.composer?.setPixelRatio(ratio);
    this.syncReflection();
    this.frameCount = 0;
    this.sampleAt = performance.now();
    this.resize();
  }

  public setVisible(visible: boolean) {
    this.visible = visible;
    this.clearInputs();
    this.frameCount = 0;
    this.sampleAt = performance.now();
  }

  private syncReflection() {
    for (const reflector of this.reflectors) reflector.visible = this.poolAngle && this.quality === "ultra";
    this.mats.water.opacity = this.poolAngle && this.quality === "ultra" ? 0.65 : 0.97;
  }

  private loadEnvironment(key: SolarPresetKey | "interior") {
    if (this.environments.has(key) || this.loadingEnvironments.has(key)) return;
    this.loadingEnvironments.add(key);
    const path = key === "interior" ? "/aranya-interior.hdr" : LIGHTING[key].hdr;
    new HDRLoader().load(path, (texture) => {
      if (this.disposed) {
        texture.dispose();
        return;
      }
      texture.mapping = THREE.EquirectangularReflectionMapping;
      this.environments.set(key, texture);
      this.syncLighting();
    });
  }

  private loadSurfaceMaps() {
    const loader = new THREE.TextureLoader();
    const useMap = (path: string, repeatX: number, repeatY: number, isColor: boolean, assign: (map: THREE.Texture) => void) => {
      loader.load(path, (map) => {
        if (this.disposed) {
          map.dispose();
          return;
        }
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(repeatX, repeatY);
        map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        if (isColor) map.colorSpace = THREE.SRGBColorSpace;
        this.surfaceMaps.push(map);
        assign(map);
      });
    };
    const { road, cobble, slab, whiteWall } = this.mats;
    useMap("/cobblestone_04_diff.jpg", 10, 10, true, (map) => {
      cobble.map = map;
      cobble.color.set("#a6a19a");
      cobble.needsUpdate = true;
    });
    useMap("/cobblestone_04_nor_gl.jpg", 10, 10, false, (map) => {
      cobble.normalMap = map;
      cobble.normalScale.setScalar(0.85);
      cobble.needsUpdate = true;
    });
    useMap("/cobblestone_04_arm.jpg", 10, 10, false, (map) => {
      cobble.aoMap = cobble.roughnessMap = map;
      cobble.needsUpdate = true;
    });
    useMap("/asphalt_03_diff.jpg", 12, 3, true, (map) => {
      road.map = map;
      road.color.set("#d6d3ce");
      road.needsUpdate = true;
    });
    useMap("/asphalt_03_nor_gl.jpg", 12, 3, false, (map) => {
      road.normalMap = map;
      road.normalScale.setScalar(0.45);
      road.needsUpdate = true;
    });
    useMap("/asphalt_03_arm.jpg", 12, 3, false, (map) => {
      road.aoMap = road.roughnessMap = map;
      road.needsUpdate = true;
    });
    useMap("/concrete_wall_006_nor_gl.jpg", 2, 1, false, (map) => {
      slab.normalMap = whiteWall.normalMap = map;
      slab.normalScale.setScalar(0.22);
      whiteWall.normalScale.setScalar(0.22);
      slab.needsUpdate = whiteWall.needsUpdate = true;
    });
    useMap("/concrete_wall_006_arm.jpg", 2, 1, false, (map) => {
      slab.roughnessMap = whiteWall.roughnessMap = map;
      slab.needsUpdate = whiteWall.needsUpdate = true;
    });
  }

  private loadSiteModels() {
    const loader = new GLTFLoader();
    const palms: number[][] = [
      [-6.8, 0.14, 16.0, 5.8],
      [6.8, 0.14, 16.0, 6.0],
      [-13.4, 0.12, 13.8, 6.2],
      [13.4, 0.12, 13.9, 5.9],
      [-21.8, -0.1, 14.5, 7.8],
      [-19.5, -0.1, 19.2, 6.6],
      [22.5, 4.9, 7.5, 5.6],
      [27.5, -0.1, 14.8, 7.4],
      [18.8, 0.14, -9.2, 5.6],
      [-17.5, 0.12, 4.5, 5.6],
    ];
    const cars: number[][] = [
      [0.0, 0.08, 13.4, 0.08],
      [-12.8, -0.25, 22.8, 1.38],
      [12.4, -0.25, 23.6, -1.42],
    ];
    const shrubSpots: number[][] = [
      [-10.2, 0.15, 14.8, 0.92], [-7.8, 0.15, 15.2, 0.82],
      [7.8, 0.15, 15.2, 0.85], [10.4, 0.15, 14.8, 0.94],
      [-16.4, 4.45, 9.6, 1.1], [-12.8, 4.45, 9.8, 1.0],
      [-5.6, 4.35, 11.4, 0.95], [5.8, 4.35, 11.4, 0.98],
      [14.2, 4.85, 10.6, 1.05], [19.4, 5.2, 9.8, 1.12],
      [-15.2, 0.15, 12.2, 1.05], [16.8, 0.15, 11.4, 1.02],
    ];
    const podiumFerns: number[][] = [
      [-11.8, 4.25, 10.2, 0.72], [-8.8, 4.25, 10.2, 0.68],
      [-5.8, 4.25, 10.2, 0.72], [5.8, 4.25, 10.2, 0.72],
      [8.8, 4.25, 10.2, 0.74], [11.8, 4.25, 10.2, 0.72],
      [-19.2, 4.4, 11.4, 0.78], [-16.2, 4.4, 11.2, 0.74],
      [14.8, 4.95, 12.2, 0.78], [18.5, 5.35, 12.8, 0.82],
      [22.4, 5.8, 13.4, 0.78],
      [-6.2, 0.2, 14.6, 0.64], [6.2, 0.2, 14.6, 0.64],
    ];
    const lamps: number[][] = [
      [-16, -0.13, 17.3, Math.PI],
      [-7.8, -0.13, 17.3, Math.PI],
      [7.8, -0.13, 17.3, Math.PI],
      [16, -0.13, 17.3, Math.PI],
    ];

    const populate = (
      key: "palm" | "sedan" | "shrub" | "shrubLow" | "fern" | "streetLamp",
      positions: number[][]
    ) => {
      positions.forEach(([x, y, z, scaleOrYaw], index) => {
        if (key === "palm") {
          if (!this.placeGltfAsset("palm", this.siteGroup, x, y, z, index * 2.1, scaleOrYaw, "y")) {
            this.addPalmTree(this.siteGroup, x, y, z, scaleOrYaw, index + 1);
          }
        } else if (key === "sedan") {
          if (!this.placeGltfAsset("sedan", this.siteGroup, x, y, z, scaleOrYaw, 1.45, "y")) {
            this.addArchitecturalCar(this.siteGroup, x, y, z, scaleOrYaw);
          }
        } else if (key === "shrub") {
          this.placeGltfAsset("shrub", this.siteGroup, x, y, z, index * 1.4, scaleOrYaw, "y");
        } else if (key === "shrubLow") {
          this.placeGltfAsset("shrubLow", this.siteGroup, x, y, z, index * 1.9, scaleOrYaw, "y");
        } else if (key === "fern") {
          this.placeGltfAsset("fern", this.siteGroup, x, y, z, index * 1.1, scaleOrYaw, "x");
        } else if (key === "streetLamp") {
          if (!this.placeGltfAsset("streetLamp", this.siteGroup, x, y, z, scaleOrYaw, 3.6, "y")) {
            this.addBox(this.siteGroup, x, y, z, 0.12, 3.4, 0.12, this.mats.slate, { castShadow: false });
          }
          this.addBox(this.siteGroup, x, 3.35, z - 0.12, 0.2, 0.06, 0.2, this.mats.warmGlow, { castShadow: false });
        }
      });
      this.renderer.shadowMap.needsUpdate = true;
    };

    const siteSpecs: Array<["palm" | "sedan" | "shrub" | "shrubLow" | "fern" | "streetLamp", number[][]]> = [
      ["palm", palms],
      ["sedan", cars],
      ["shrub", shrubSpots],
      ["shrubLow", [[-10.2, 0.35, 13.8, 0.55], [10.2, 0.35, 13.8, 0.55], [-4.8, 0.35, 13.2, 0.52], [4.8, 0.35, 13.2, 0.52]]],
      ["fern", podiumFerns],
      ["streetLamp", lamps],
    ];

    for (const [key, positions] of siteSpecs) {
      loader.load(GLTF_URLS[key], ({ scene }) => {
        if (this.disposed) {
          this.disposeAsset(scene);
          return;
        }
        scene.traverse((part) => {
          if (part instanceof THREE.Mesh) {
            part.userData.sharedAsset = true;
            part.castShadow = true;
            part.receiveShadow = true;
            if (key === "sedan" && part.material instanceof THREE.MeshStandardMaterial) {
              const matName = part.material.name.toLowerCase();
              const col = part.material.color;
              // Strip pastel baseColorTexture on body panels so sedans render in metallic obsidian coat
              if (matName.includes("body") || (col.b > 0.5 && col.r < 0.45)) {
                part.material.map = null;
                part.material.color.set("#1f232b");
                part.material.metalness = 0.78;
                part.material.roughness = 0.24;
                part.material.needsUpdate = true;
              }
            }
          }
        });
        this.gltfAssets.set(key, scene);
        populate(key, positions);
      }, undefined, () => {
        if (!this.disposed) populate(key, positions);
      });
    }
  }

  private preloadGltfFurniture() {
    if (this.assetsRequested) return;
    this.assetsRequested = true;
    const loader = new GLTFLoader();
    const skip = new Set<GlbAssetKey>(["palm", "sedan", "shrub", "shrubLow", "fern", "streetLamp"]);
    const entries = (Object.entries(GLTF_URLS) as [GlbAssetKey, string][]).filter(([key]) => !skip.has(key));
    Promise.allSettled(
      entries.map(
        ([key, url]) =>
          new Promise<void>((resolve) => {
            loader.load(
              url,
              (gltf) => {
                if (this.disposed) {
                  this.disposeAsset(gltf.scene);
                  return resolve();
                }
                const root = gltf.scene;
                root.traverse((child) => {
                  if (child instanceof THREE.Mesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    child.userData.sharedAsset = true;
                    const mat = child.material;
                    if (mat instanceof THREE.MeshStandardMaterial) {
                      mat.envMapIntensity = 0.85;
                    }
                  }
                });
                this.gltfAssets.set(key, root);
                resolve();
              },
              undefined,
              () => resolve()
            );
          })
      )
    ).then(() => {
      if (!this.disposed && this.mode >= 2) {
        this.rebuildActiveFloorGeometry();
        this.syncLighting();
      } else if (!this.disposed) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    });
  }

  private placeGltfAsset(
    key: GlbAssetKey,
    parent: THREE.Group,
    wx: number,
    yBase: number,
    wz: number,
    rotY: number,
    targetSize: number,
    fitAxis: "x" | "y" | "z" = "x"
  ): boolean {
    const template = this.gltfAssets.get(key);
    if (!template) return false;

    const clone = template.clone(true);
    // Measure unrotated local bounds first so Y rotation never swaps X/Z dimensions
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    clone.updateMatrixWorld(true);

    const localBox = new THREE.Box3().setFromObject(clone);
    const localSize = new THREE.Vector3();
    localBox.getSize(localSize);

    const refSpan = Math.max(0.01, localSize[fitAxis]);
    const scale = targetSize / refSpan;
    clone.scale.setScalar(scale);
    clone.rotation.set(0, rotY, 0);
    clone.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(clone);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    clone.position.set(
      wx - scaledCenter.x,
      yBase - scaledBox.min.y,
      wz - scaledCenter.z
    );
    parent.add(clone);
    return true;
  }

  private addBox(
    parent: THREE.Object3D,
    x: number,
    yBase: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    options?: {
      castShadow?: boolean;
      receiveShadow?: boolean;
      userData?: Record<string, unknown>;
      addWire?: boolean;
      dynamicWire?: boolean;
    }
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yBase + h * 0.5, z);
    mesh.castShadow = options?.castShadow ?? true;
    mesh.receiveShadow = options?.receiveShadow ?? true;
    if (options?.userData) Object.assign(mesh.userData, options.userData);
    if (options?.addWire) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), this.mats.cadEdge);
      edges.visible = this.renderMode === "blueprint";
      mesh.add(edges);
      if (options?.dynamicWire) {
        this.dynamicWireframeLines.push(edges);
      } else {
        this.staticWireframeLines.push(edges);
      }
    }
    parent.add(mesh);
    return mesh;
  }

  /** Renders repeated architectural boxes (mullions, louvers, rafters) in one GPU InstancedMesh batch. */
  private addInstancedBoxes(
    parent: THREE.Object3D,
    boxes: ReadonlyArray<{ x: number; yBase: number; z: number }>,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    options?: { castShadow?: boolean; receiveShadow?: boolean; floorUserData?: number }
  ): THREE.InstancedMesh | null {
    if (boxes.length === 0) return null;
    const geo = new THREE.BoxGeometry(w, h, d);
    const inst = new THREE.InstancedMesh(geo, mat, boxes.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < boxes.length; i++) {
      dummy.position.set(boxes[i].x, boxes[i].yBase + h * 0.5, boxes[i].z);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = options?.castShadow ?? true;
    inst.receiveShadow = options?.receiveShadow ?? true;
    if (options?.floorUserData !== undefined) {
      inst.userData.floor = options.floorUserData;
    }
    parent.add(inst);
    return inst;
  }

  private addRoundedBox(
    parent: THREE.Object3D,
    x: number,
    yBase: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    radius = 0.04,
    options?: { castShadow?: boolean; rotY?: number; rotX?: number; rotZ?: number }
  ): THREE.Mesh {
    const r = Math.min(radius, w * 0.4, h * 0.4, d * 0.4);
    const geo = new RoundedBoxGeometry(w, h, d, 2, r);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yBase + h * 0.5, z);
    if (options?.rotX) mesh.rotation.x = options.rotX;
    if (options?.rotY) mesh.rotation.y = options.rotY;
    if (options?.rotZ) mesh.rotation.z = options.rotZ;
    mesh.castShadow = options?.castShadow ?? true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private addPalmTree(parent: THREE.Object3D, x: number, yBase: number, z: number, height: number, seedVal: number) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#725c47", roughness: 0.92 });
    const frondMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassColor,
      color: "#4f7b42",
      roughness: 0.68,
      side: THREE.DoubleSide,
    });
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    const leanX = ((seedVal % 3) - 1) * 0.08;
    const leanZ = (((seedVal + 1) % 3) - 1) * 0.05;

    // Segmented naturally curved ringed palm trunk
    const segs = 6;
    const segH = height / segs;
    let curX = 0;
    let curY = 0;
    let curZ = 0;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const rBot = 0.2 * (1 - t0 * 0.45);
      const rTop = 0.2 * (1 - t1 * 0.45);
      const dx = leanX * (t1 * t1) * height * 0.25;
      const dz = leanZ * (t1 * t1) * height * 0.25;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.04, 10), trunkMat);
      seg.position.set(curX + dx * 0.5, curY + segH * 0.5, curZ + dz * 0.5);
      seg.rotation.z = -Math.atan2(dx, segH);
      seg.rotation.x = Math.atan2(dz, segH);
      seg.castShadow = true;
      g.add(seg);
      curX += dx;
      curY += segH;
      curZ += dz;
    }

    // 11 sculpted parabolic arching ribbon palm fronds
    const crownTop = new THREE.Group();
    crownTop.position.set(curX, curY - 0.08, curZ);
    const frondLen = height * 0.46;
    const frondGeo = new THREE.PlaneGeometry(0.42, frondLen, 2, 7);
    const pos = frondGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i) + frondLen * 0.5; // 0 .. frondLen
      const frac = vy / frondLen;
      const taper = Math.sin(frac * Math.PI) * 0.9 + 0.12;
      const archY = Math.sin(frac * Math.PI * 0.72) * 0.52 - frac * frac * 0.95;
      pos.setXYZ(i, vx * taper, archY, vy);
    }
    frondGeo.computeVertexNormals();

    for (let f = 0; f < 11; f++) {
      const tier = f % 2;
      const ang = (f / 11) * Math.PI * 2 + seedVal * 0.7;
      const frond = new THREE.Mesh(frondGeo, frondMat);
      frond.rotation.y = ang;
      frond.rotation.x = tier === 0 ? -0.18 : 0.06;
      frond.scale.setScalar(tier === 0 ? 0.92 : 1.05);
      frond.castShadow = true;
      crownTop.add(frond);
    }
    g.add(crownTop);
    parent.add(g);
  }

  private addContactShadow(parent: THREE.Object3D, x: number, y: number, z: number, w: number, d: number) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mats.contactShadow);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, y, z);
    parent.add(plane);
  }

  private addArchitecturalCar(parent: THREE.Object3D, x: number, yBase: number, z: number, rotY: number) {
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    g.rotation.y = rotY;
    this.addContactShadow(g, 0, 0.015, 0, 2.5, 5.1);
    const body = this.mats.slab;
    const cabinGlass = this.mats.slate;
    this.addRoundedBox(g, 0, 0.16, 0, 1.84, 0.5, 4.45, body, 0.16);
    this.addRoundedBox(g, 0, 0.56, -0.22, 1.48, 0.48, 2.15, cabinGlass, 0.18);
    // Crisp metallic alloy wheels & subtle LED light strip
    for (const wx of [-0.88, 0.88]) {
      for (const wz of [-1.36, 1.36]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 18), this.mats.slate);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(wx, 0.32, wz);
        tire.castShadow = true;
        g.add(tire);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.23, 14), this.mats.chrome);
        rim.rotation.z = Math.PI / 2;
        rim.position.set(wx, 0.32, wz);
        g.add(rim);
      }
    }
    this.addBox(g, 0, 0.44, 2.22, 1.56, 0.06, 0.04, this.mats.warmGlow, { castShadow: false });
    parent.add(g);
  }

  private addTree(parent: THREE.Object3D, x: number, yBase: number, z: number, height: number, seedVal: number) {
    const leafDark = new THREE.MeshStandardMaterial({
      map: this.textures.grassColor,
      color: "#384f2c",
      roughness: 0.9,
    });
    const leafLight = new THREE.MeshStandardMaterial({
      map: this.textures.grassColor,
      color: "#4a6339",
      roughness: 0.86,
    });
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#524132", roughness: 0.94 });
    const g = new THREE.Group();
    g.position.set(x, yBase, z);

    const trunkH = height * 0.46;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, trunkH, 7), trunkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2 + seedVal;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, height * 0.28, 5), trunkMat);
      limb.position.set(Math.cos(ang) * 0.18, trunkH * 0.92, Math.sin(ang) * 0.18);
      limb.rotation.z = -Math.cos(ang) * 0.55;
      limb.rotation.x = Math.sin(ang) * 0.55;
      limb.castShadow = true;
      g.add(limb);
    }

    // Layered irregular architectural foliage crown instead of spherical lollipop blobs
    for (let c = 0; c < 14; c++) {
      const a = (c / 14) * Math.PI * 2 + seedVal * 1.1;
      const tier = c % 3;
      const rad = height * (0.14 + tier * 0.1);
      const oy = height * (0.54 + (2 - tier) * 0.13);
      const leafW = height * (0.28 - tier * 0.03);
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(leafW * 0.55, 1),
        (c + seedVal) % 2 === 0 ? leafDark : leafLight
      );
      crown.position.set(Math.cos(a) * rad, oy, Math.sin(a) * rad);
      crown.scale.set(1.35, 0.58, 1.18);
      crown.rotation.set(((c * 3) % 5) * 0.15, a, ((c * 7) % 5) * 0.12);
      crown.castShadow = true;
      crown.receiveShadow = true;
      g.add(crown);
    }
    parent.add(g);
  }

  private buildSiteBlock() {
    // Sweeping Cobblestone Circular Motor-Court Forecourt + Boulevards (matching Image 2 arrival roundabout)
    const forecourtDisc = new THREE.Mesh(new THREE.CircleGeometry(30, 56), this.mats.cobble);
    forecourtDisc.rotation.x = -Math.PI / 2;
    forecourtDisc.position.set(0, -0.27, 23.5);
    forecourtDisc.receiveShadow = true;
    this.siteGroup.add(forecourtDisc);

    // Sweeping stone forecourt curb rim & central radial island border
    const driveRim = new THREE.Mesh(new THREE.RingGeometry(24.4, 25.1, 56), this.mats.stone);
    driveRim.rotation.x = -Math.PI / 2;
    driveRim.position.set(0, -0.255, 23.5);
    this.siteGroup.add(driveRim);

    const avenue = this.addBox(this.siteGroup, 0, -0.33, 25.5, 180, 0.04, 8.2, this.mats.road, { castShadow: false });
    const sideStreet = this.addBox(this.siteGroup, 29, -0.32, -2, 144, 0.04, 6.8, this.mats.road, { castShadow: false });
    sideStreet.rotation.y = Math.PI / 2;
    avenue.receiveShadow = sideStreet.receiveShadow = true;

    // Warm brass bollards glowing along curved cobblestone roundabout edge
    for (let a = -0.82; a <= 0.82; a += 0.205) {
      const bx = Math.sin(a) * 16.5;
      const bz = 14.8 + Math.cos(a) * 2.2;
      this.addBox(this.siteGroup, bx, -0.25, bz, 0.14, 0.68, 0.14, this.mats.slate);
      this.addBox(this.siteGroup, bx, 0.43, bz, 0.16, 0.08, 0.16, this.mats.warmGlow, { castShadow: false });
    }

    // Distant coastal wooded terrain rising gently beyond perimeter trees (zero floating boxy neighbors)
    const grassMap = this.textures.grassColor.clone();
    grassMap.repeat.setScalar(42);
    this.surfaceMaps.push(grassMap);
    const terrainMaterial = new THREE.MeshStandardMaterial({
      map: grassMap,
      color: "#434c3a",
      roughness: 0.96,
      envMapIntensity: 0.4,
    });
    const terrain = new THREE.PlaneGeometry(420, 420, 48, 48);
    terrain.rotateX(-Math.PI / 2);
    const position = terrain.attributes.position;
    for (let vertex = 0; vertex < position.count; vertex++) {
      const x = position.getX(vertex);
      const z = position.getZ(vertex);
      const r = Math.hypot(x, z);
      const gentle = Math.min(1, Math.max(0, (r - 65) / 55)) * (Math.sin(x * 0.04) * Math.cos(z * 0.04) * 2.8);
      position.setY(vertex, gentle - 0.36);
    }
    terrain.computeVertexNormals();
    const terrainMesh = new THREE.Mesh(terrain, terrainMaterial);
    terrainMesh.receiveShadow = true;
    this.siteGroup.add(terrainMesh);

    // Clean site plinth & landscaped travertine courtyard
    this.addContactShadow(this.siteGroup, 0, -0.326, 0, 52, 40);
    this.addBox(this.siteGroup, 0, -0.32, 0, 42.0, 0.39, 32.0, this.mats.stone, { addWire: true });
    this.addBox(this.siteGroup, 0, 0.07, 0, 40.8, 0.05, 31.2, this.mats.balconyTile, { castShadow: false });

    // Glowing Double-Height Porte-Cochère Arrival Lobby + Warm Timber Canopy
    this.addBox(this.siteGroup, 0, 0.08, 12.8, 10.6, 0.14, 5.2, this.mats.balconyTile);
    this.addBox(this.siteGroup, 0, 4.18, 12.6, 11.4, 0.34, 5.6, this.mats.slab, { addWire: true });
    this.addBox(this.siteGroup, 0, 4.52, 12.6, 11.48, 0.08, 5.68, this.mats.slate, { castShadow: false });
    this.addBox(this.siteGroup, 0, 4.12, 12.6, 10.6, 0.06, 5.0, this.mats.teak, { castShadow: false });
    const porteRibs: { x: number; yBase: number; z: number }[] = [];
    for (let rx = -4.9; rx <= 4.9; rx += 0.42) {
      porteRibs.push({ x: rx, yBase: 4.03, z: 12.6 });
    }
    this.addInstancedBoxes(this.siteGroup, porteRibs, 0.07, 0.1, 4.8, this.mats.woodLight);
    for (const cx of [-4.8, 4.8]) {
      this.addBox(this.siteGroup, cx, 0.12, 14.9, 0.48, 4.08, 0.48, this.mats.slate);
    }
    // Radiant golden-lit arrival lobby interior backdrop (clearly silhouettes drop-off car like Image 2)
    const lobbyBackGlow = new THREE.MeshStandardMaterial({
      color: "#ffe9c4",
      emissive: "#ffb862",
      emissiveIntensity: 1.85,
      roughness: 0.45,
    });
    this.addBox(this.siteGroup, 0, 0.2, 9.5, 9.8, 3.9, 0.35, lobbyBackGlow, { castShadow: false });
    this.addBox(this.siteGroup, 0, 0.2, 9.9, 9.8, 3.9, 0.12, this.mats.glass, { castShadow: false });
    const vestibuleMullions: { x: number; yBase: number; z: number }[] = [];
    for (let vx = -4.5; vx <= 4.5; vx += 1.5) {
      vestibuleMullions.push({ x: vx, yBase: 0.2, z: 10.02 });
    }
    this.addInstancedBoxes(this.siteGroup, vestibuleMullions, 0.1, 3.9, 0.18, this.mats.slate);

    // Two-Story Biophilic Clubhouse Podium Wings (Right Pavilion + Left Gallery Wing framing tower base)
    const podiumGlow = new THREE.MeshStandardMaterial({
      color: "#ffdcb0",
      emissive: "#ffa84d",
      emissiveIntensity: 1.15,
      roughness: 0.4,
    });
    // Left landscaped gallery podium wing
    this.addBox(this.siteGroup, -15.5, 0.12, 10.4, 15.6, 4.15, 6.2, this.mats.stone, { addWire: true });
    this.addBox(this.siteGroup, -15.5, 0.2, 13.55, 14.8, 3.7, 0.12, podiumGlow, { castShadow: false });
    this.addBox(this.siteGroup, -15.5, 4.25, 10.4, 16.0, 0.42, 6.6, this.mats.slate);
    const leftSlats: { x: number; yBase: number; z: number }[] = [];
    for (let lx = -22.5; lx <= -8.5; lx += 0.48) {
      leftSlats.push({ x: lx, yBase: 0.2, z: 13.68 });
    }
    this.addInstancedBoxes(this.siteGroup, leftSlats, 0.09, 4.05, 0.2, this.mats.woodLight);

    // Right double-height angled glass & concrete Clubhouse Pavilion (matching right wing silhouette in Image 2)
    const rightWing = new THREE.Group();
    rightWing.position.set(17.8, 0.12, 11.4);
    rightWing.rotation.y = -0.22;
    this.addBox(rightWing, 0, 0, 0, 16.4, 5.6, 6.8, this.mats.slate, { addWire: true });
    this.addBox(rightWing, 0, 5.6, 0.2, 17.0, 0.85, 7.2, this.mats.stone);
    this.addBox(rightWing, 0, 0.25, 3.44, 15.6, 5.1, 0.14, podiumGlow, { castShadow: false });
    this.addBox(rightWing, 0, 0.25, 3.56, 15.6, 5.1, 0.08, this.mats.glass, { castShadow: false });
    const rightSlats: { x: number; yBase: number; z: number }[] = [];
    for (let rx = -7.2; rx <= 7.2; rx += 0.65) {
      rightSlats.push({ x: rx, yBase: 0.2, z: 3.68 });
    }
    this.addInstancedBoxes(rightWing, rightSlats, 0.1, 5.4, 0.24, this.mats.teak);
    // Cascading hanging ivy curtains from right clubhouse overhang
    const vineMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassColor,
      color: "#3d5e31",
      roughness: 0.88,
    });
    const vineCurtain: { x: number; yBase: number; z: number }[] = [];
    for (let vx = -7.4; vx <= 7.4; vx += 0.72) {
      const drop = 1.4 + (Math.abs(Math.sin(vx * 1.7)) * 1.6);
      vineCurtain.push({ x: vx, yBase: 5.6 - drop, z: 3.82 });
    }
    this.addInstancedBoxes(rightWing, vineCurtain, 0.44, 1.9, 0.18, vineMat, { castShadow: false });
    this.siteGroup.add(rightWing);

    // Podium Hanging Vines across Center & Left Fascia + Lush Perimeter Screening Trees (hiding horizon)
    const frontVines: { x: number; yBase: number; z: number }[] = [];
    for (let vx = -22; vx <= -6; vx += 0.8) {
      const drop = 1.2 + Math.abs(Math.cos(vx * 1.3)) * 1.3;
      frontVines.push({ x: vx, yBase: 4.25 - drop, z: 13.78 });
    }
    this.addInstancedBoxes(this.siteGroup, frontVines, 0.52, 1.65, 0.18, vineMat, { castShadow: false });

    // Dense Podium Rooftop Garden Trees & Side Framing Botanical Masses
    for (let j = 0; j < 7; j++) {
      this.addTree(this.siteGroup, -19.5 + j * 3.1, 4.55, 11.2 + (j % 2) * 1.1, 2.8 + (j % 3) * 0.6, j);
    }
    for (let j = 0; j < 5; j++) {
      this.addTree(this.siteGroup, 9.2 + j * 3.2, 5.2, 10.6 + (j % 2) * 1.2, 3.0 + (j % 2) * 0.7, j + 2);
    }
    // Outer left & right ground trees closing the peripheral horizon cleanly
    for (const [tx, tz, h, s] of [
      [-26.5, 11.5, 6.2, 1], [-24.0, 15.8, 5.4, 2], [-28.5, 4.2, 7.0, 3], [-21.5, 6.8, 5.8, 4],
      [28.5, 11.0, 6.8, 2], [26.0, 16.5, 5.6, 1], [31.0, 5.0, 7.2, 3], [22.0, -9.0, 6.4, 4],
      [-14.8, -13.6, 5.8, 1], [-6.0, -14.0, 6.2, 2], [6.0, -14.0, 6.0, 3], [14.8, -13.6, 5.8, 4],
    ]) {
      this.addTree(this.siteGroup, tx, -0.25, tz, h, s);
    }

    // 20.8m Horizon Lap Pool (East side x = 15.47, z = -1) with Real-Time Planar Reflection
    this.addBox(this.siteGroup, 15.47, 0.12, -1.0, 4.9, 0.14, 17.5, this.mats.slab, { addWire: true });
    const poolReflector = new Reflector(new THREE.PlaneGeometry(3.86, 16.6), {
      color: 0x3b829c,
      textureWidth: 512,
      textureHeight: 512,
      clipBias: 0.003,
      multisample: 0,
    });
    poolReflector.rotation.x = -Math.PI / 2;
    poolReflector.position.set(15.47, 0.275, -1.0);
    poolReflector.visible = false;
    this.siteGroup.add(poolReflector);
    this.reflectors.push(poolReflector);
    this.addBox(this.siteGroup, 15.47, 0.262, -1.0, 3.9, 0.025, 16.7, this.mats.water, { castShadow: false });
    this.addBox(this.siteGroup, 13.56, 0.22, -1.0, 0.06, 0.06, 16.5, this.mats.warmGlow, { castShadow: false });
    for (const lz of [-6.0, -3.0, 0.0, 3.0]) {
      this.addBox(this.siteGroup, 13.0, 0.22, lz, 0.78, 0.18, 1.92, this.mats.teak);
      this.addRoundedBox(this.siteGroup, 13.0, 0.4, lz, 0.72, 0.09, 1.84, this.mats.fabricSand, 0.04);
    }

    // Ground floor arrival podium core (y = 0.2 .. 4.2m)
    this.addBox(this.siteGroup, 0, 0.2, 0, 25, 0.48, 21, this.mats.stone, { addWire: true });
    this.addBox(this.siteGroup, 0, 0.68, 0, 21, 3.52, 15.9, this.mats.slate);
    const podiumLouverPositions: { x: number; yBase: number; z: number }[] = [];
    for (const s of [-1, 1]) {
      this.addBox(this.siteGroup, 0, 3.31, s * 10.5, 8.8, 0.32, 4.4, this.mats.stone);
      for (let j = -3; j <= 3; j++) {
        this.addBox(this.siteGroup, j * 3.8, 0.68, s * 9.42, 0.62, 3.52, 0.63, this.mats.stone);
      }
      for (let j = -2; j <= 2; j++) {
        this.addBox(this.siteGroup, s * 11.37, 0.68, j * 3.5, 0.58, 3.52, 0.58, this.mats.stone);
      }
      for (let j = -9; j <= 9; j += 2) {
        podiumLouverPositions.push({ x: j, yBase: 0.68, z: s * 8.03 });
      }
    }
    this.addInstancedBoxes(this.siteGroup, podiumLouverPositions, 0.1, 3.52, 0.16, this.mats.woodLight);
  }

  private buildTowerFloors() {
    for (let i = 1; i <= PROPERTY.floors; i++) {
      const fg = new THREE.Group();
      const y = FLOOR_BASE_Y + (i - 1) * FLOOR_HEIGHT;
      fg.position.y = y;
      fg.userData.floor = i;

      // Floor slab + sleek recessed dark architectural reveal edge trim
      const slabMesh = this.addBox(fg, 0, 0, 0, 24.5, 0.24, 20.5, this.mats.slab, {
        userData: { floor: i },
        addWire: true,
      });
      this.addBox(fg, 0, 0.24, 0, 24.36, 0.05, 20.36, this.mats.slate, {
        castShadow: false,
        userData: { floor: i },
      });
      this.interactiveTowerMeshes.push(slabMesh);

      // Core dark glass volume + warm inhabited apartment glow hints behind curtain glazing
      const coreMesh = this.addBox(fg, 0, 0.29, 0, 23.98, 2.86, 16.68, this.mats.slate, {
        userData: { floor: i },
        addWire: true,
      });
      this.interactiveTowerMeshes.push(coreMesh);

      const mullionInst: { x: number; yBase: number; z: number }[] = [];
      const louverInst: { x: number; yBase: number; z: number }[] = [];
      const stanchionInst: { x: number; yBase: number; z: number }[] = [];
      const transomInst: { x: number; yBase: number; z: number }[] = [];

      for (const s of [-1, 1]) {
        // Long glass facade band + warm interior illumination glow on every inhabited residence bay
        this.addBox(fg, 0, 0.34, s * 8.53, 23.2, 2.48, 0.08, this.mats.glass, {
          castShadow: false,
          userData: { floor: i },
        });
        for (const u of [-1, 1]) {
          // Warm interior apartment lighting glow behind glass curtain wall
          this.addBox(fg, u * 6.5, 0.55, s * 8.38, 8.8, 2.05, 0.06, this.mats.facadeGlow, {
            castShadow: false,
          });
          // Monumental vertical limestone frame wing piers along outer tower corners (matching Image 2 frame)
          this.addBox(fg, u * 11.75, 0, s * 9.15, 0.92, FLOOR_HEIGHT, 2.2, this.mats.stone, {
            userData: { floor: i },
          });
        }
        transomInst.push({ x: 0, yBase: 1.56, z: s * 8.55 });
        // Instanced vertical travertine mullions
        for (let j = -7; j <= 7; j += 2) {
          mullionInst.push({ x: j * 1.48, yBase: 0.31, z: s * 8.57 });
        }
        // Corner glass balconies + brushed metal rail + instanced glass stanchions
        for (const u of [-1, 1]) {
          this.addBox(fg, u * 6.48, 0.32, s * 9.94, 10.68, 0.86, 0.1, this.mats.glass, {
            castShadow: false,
            userData: { floor: i },
          });
          this.addBox(fg, u * 6.48, 1.17, s * 9.94, 10.74, 0.055, 0.11, this.mats.chrome, {
            userData: { floor: i },
          });
          for (let px = 1.6; px <= 11.4; px += 1.95) {
            stanchionInst.push({ x: u * px, yBase: 0.29, z: s * 9.94 });
          }
          this.addBox(fg, u * 11.91, 0.32, s * 9.22, 0.1, 0.86, 1.56, this.mats.glass, {
            castShadow: false,
            userData: { floor: i },
          });
          this.addBox(fg, u * 11.91, 1.17, s * 9.22, 0.11, 0.055, 1.58, this.mats.chrome, {
            userData: { floor: i },
          });
          this.addBox(fg, u * 8.62, 0.29, s * 9.17, 0.36, 2.86, 2.02, this.mats.stone, {
            userData: { floor: i },
          });
          this.addBox(fg, u * 1.32, 0.29, s * 9.16, 0.24, 2.86, 2.04, this.mats.slab, {
            userData: { floor: i },
          });
          // Architectural balcony soffit LED strip + planter
          if (i % 2 === 0) {
            this.addBox(fg, u * 6.5, 0.28, s * 9.56, 4.2, 0.03, 0.05, this.mats.facadeGlow, {
              castShadow: false,
            });
          }
          const px = u * (i % 3 === 0 ? 9.95 : 3.04);
          this.addBox(fg, px, 0.3, s * 9.7, 2.4, 0.56, 0.65, this.mats.stone, { castShadow: false });
          this.addBox(fg, px, 0.86, s * 9.7, 2.1, 0.38, 0.45, this.mats.grass, { castShadow: false });
        }
        // Central Burma teak vertical louver spine (instanced fins)
        this.addBox(fg, 0, 0.28, s * 9.21, 2.38, 2.88, 1.45, this.mats.teak, {
          userData: { floor: i },
          addWire: true,
        });
        for (let k = -4; k <= 4; k += 2) {
          louverInst.push({ x: k * 0.25, yBase: 0.29, z: s * 10.06 });
        }
        // East/West side walls & louver spines
        this.addBox(fg, s * 12.02, 0.52, 0, 0.08, 2.24, 15.8, this.mats.glass, { castShadow: false });
        for (const u of [-1, 1]) {
          this.addBox(fg, s * 12.08, 0.29, u * 4.5, 0.3, 2.86, 1.61, this.mats.stone);
          this.addBox(fg, s * 12.08, 0.29, u * 8.07, 0.3, 2.86, 0.93, this.mats.stone);
        }
        this.addBox(fg, s * 12.08, 0.29, 0, 0.29, 2.86, 2.96, this.mats.teak);
      }

      this.addInstancedBoxes(fg, mullionInst, 0.18, 2.82, 0.1, this.mats.stone, {
        castShadow: true,
        floorUserData: i,
      });
      this.addInstancedBoxes(fg, louverInst, 0.11, 2.86, 0.24, this.mats.woodLight, {
        castShadow: true,
        floorUserData: i,
      });
      this.addInstancedBoxes(fg, stanchionInst, 0.04, 0.88, 0.04, this.mats.chrome, {
        castShadow: false,
        floorUserData: i,
      });
      this.addInstancedBoxes(fg, transomInst, 23.2, 0.06, 0.09, this.mats.slate, {
        castShadow: false,
        floorUserData: i,
      });

      this.towerFloors.push(fg);
      this.scene.add(fg);
    }
  }

  private buildRooftopPergola() {
    const y = FLOOR_BASE_Y + PROPERTY.floors * FLOOR_HEIGHT;
    this.roofGroup.position.y = y;

    this.addBox(this.roofGroup, 0, 0, 0, 24.7, 0.42, 20.7, this.mats.slab, { addWire: true });
    this.addBox(this.roofGroup, 0, 0.42, 0, 24.55, 0.06, 20.55, this.mats.slate, { castShadow: false });
    const deckY = 0.48;
    this.addBox(this.roofGroup, 0, deckY, 0, 23.4, 0.05, 19.4, this.mats.balconyTile, { castShadow: false });
    // Dark bronze monumental penthouse crown + central sky-lounge & garden pergola
    const crownBronze = new THREE.MeshStandardMaterial({
      color: "#2b221c",
      roughness: 0.46,
      metalness: 0.42,
    });
    this.addBox(this.roofGroup, 0, deckY, 0, 5.44, 3.25, 8.24, crownBronze, { addWire: true });
    this.addBox(this.roofGroup, 0, deckY + 0.3, 0, 5.52, 2.25, 7.6, this.mats.glass, { castShadow: false });
    this.addBox(this.roofGroup, 0, deckY + 3.25, 0, 6.2, 0.34, 9.2, crownBronze, { addWire: true });
    this.addBox(this.roofGroup, 0, deckY + 3.16, 0, 5.8, 0.08, 8.5, this.mats.facadeGlow, { castShadow: false });

    const rafterInst: { x: number; yBase: number; z: number }[] = [];
    for (const s of [-1, 1]) {
      this.addBox(this.roofGroup, 0, deckY, 9.96 * s, 24.45, 0.74, 0.25, crownBronze);
      this.addBox(this.roofGroup, 0, deckY + 0.74, 9.96 * s, 24.48, 0.06, 0.29, this.mats.chrome, { castShadow: false });
      this.addBox(this.roofGroup, 12 * s, deckY, 0, 0.25, 0.74, 20, crownBronze);
      this.addBox(this.roofGroup, 12 * s, deckY + 0.74, 0, 0.29, 0.06, 20.04, this.mats.chrome, { castShadow: false });
      this.addBox(this.roofGroup, 0, deckY, s * 9.22, 22.0, 0.55, 0.95, this.mats.grass);
      // Rooftop garden shrubs/trees crowning parapet silhouette
      for (const tx of [-9.4, -4.8, 4.8, 9.4]) {
        this.addTree(this.roofGroup, tx, deckY + 0.45, s * 8.4, 2.4, Math.abs(Math.round(tx)));
      }
      // Rooftop warm deck floor under pergolas + sunbeds
      this.addBox(this.roofGroup, 7.4 * s, deckY + 0.04, 0, 5.6, 0.06, 11.4, this.mats.teak, { castShadow: false });
      for (const lz of [-3.2, 0, 3.2]) {
        this.addRoundedBox(this.roofGroup, 7.4 * s, deckY + 0.1, lz, 1.85, 0.16, 0.76, this.mats.fabricSand, 0.05);
      }
      for (const u of [-1, 1]) {
        for (const k of [-1, 1]) {
          this.addBox(this.roofGroup, 7.4 * s + u * 2.85, deckY, k * 5.86, 0.23, 2.85, 0.23, crownBronze);
        }
        this.addBox(this.roofGroup, 7.4 * s + u * 2.85, deckY + 2.78, 0, 0.25, 0.23, 12.3, crownBronze);
      }
      for (let j = 0; j < 19; j++) {
        rafterInst.push({ x: 7.4 * s, yBase: deckY + 2.98, z: -5.6 + j * 0.62 });
      }
    }
    this.addInstancedBoxes(this.roofGroup, rafterInst, 6.4, 0.2, 0.26, this.mats.woodLight);
  }

  private batchOpaqueMeshes(group: THREE.Group, keep: THREE.Object3D[] = []) {
    const batches = new Map<string, THREE.Mesh[]>();
    const excluded = new Set(keep);
    group.updateMatrixWorld(true);
    const toLocal = group.matrixWorld.clone().invert();
    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh || obj.children.length ||
          excluded.has(obj) || obj.userData.sharedAsset || Object.keys(obj.userData).length ||
          Array.isArray(obj.material) || obj.material.transparent || obj.material instanceof THREE.ShaderMaterial) return;
      const format = Object.keys(obj.geometry.attributes).sort().join(",");
      const key = [obj.material.id, obj.castShadow, obj.receiveShadow, !!obj.geometry.index, format].join("/");
      const list = batches.get(key) ?? [];
      list.push(obj);
      batches.set(key, list);
    });

    for (const meshes of batches.values()) {
      if (meshes.length < 3) continue;
      const local = new THREE.Matrix4();
      const geometries = meshes.map((mesh) => mesh.geometry.clone().applyMatrix4(local.multiplyMatrices(toLocal, mesh.matrixWorld)));
      const combined = mergeGeometries(geometries);
      geometries.forEach((geometry) => geometry.dispose());
      if (!combined) continue;

      const source = meshes[0];
      combined.computeBoundsTree();
      const mesh = new THREE.Mesh(combined, source.material);
      mesh.castShadow = source.castShadow;
      mesh.receiveShadow = source.receiveShadow;
      group.add(mesh);
      meshes.forEach((original) => {
        original.removeFromParent();
        original.geometry.dispose();
      });
    }
  }

  private clearGroup(group: THREE.Group) {
    const sharedMats = new Set<THREE.Material>(Object.values(this.mats));
    group.traverse((obj) => {
      if (obj.userData.sharedAsset) return;
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => {
            if (!sharedMats.has(m)) m.dispose();
          });
        } else if (obj.material && !sharedMats.has(obj.material)) {
          obj.material.dispose();
        }
      }
    });
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  /**
   * Builds a furnished corner suite at canonical coordinates transformed by unit signs (sx, sz).
   * In Walkthrough mode (`fullHeight = true`), renders full 2.86m walls, Low-E corner windows,
   * soffit ceiling, warm architectural lights, and interactive 3D floor waypoint rings.
   */
  private populateSuite(
    parent: THREE.Group,
    unit: number,
    fullHeight: boolean,
    withCeilingAndLights: boolean,
    diorama = false
  ) {
    const { sx, sz } = unitSigns(unit);
    const wh = fullHeight ? CLEAR_WALL_H : diorama ? DIORAMA_WALL_H : CUTAWAY_WALL_H;
    const styledInterior = withCeilingAndLights || diorama;
    const B = (
      lx: number,
      lz: number,
      w: number,
      d: number,
      y: number,
      h: number,
      mat: THREE.Material,
      opts?: { castShadow?: boolean; userData?: Record<string, unknown>; addWire?: boolean }
    ) => this.addBox(parent, lx * sx, y, lz * sz, w, h, d, mat, { ...opts, dynamicWire: true });

    const W = (lx: number, lz: number, w: number, d: number, h = wh) =>
      B(lx, lz, w, d, 0.04, h, this.mats.interiorWall, { userData: { unit }, addWire: true });

    // Unit hit slab + floor finish
    const floorHit = B(6.82, 4.27, 10.4, 8.46, 0, 0.06, this.mats.oakFloor, {
      castShadow: false,
      userData: { unit },
    });
    if (!fullHeight) this.interactiveUnitMeshes.push(floorHit);

    // Wrap-around Sky Balcony terrace slab
    B(6.82, 9.27, 10.46, 1.62, 0.01, 0.06, this.mats.balconyTile, {
      castShadow: false,
      userData: { unit },
    });

    // Perimeter walls with real open doorway & window cuts
    // Corridor wall along lx = 1.54
    W(1.54, 0.51, 0.17, 1.02);
    W(1.54, 5.31, 0.17, 6.32);
    if (fullHeight) {
      // Corridor transom header above foyer door
      B(1.54, 1.62, 0.17, 1.2, 2.25, wh - 2.21, this.mats.interiorWall);
      // Warm brushed oak foyer door slightly ajar
      B(1.66, 1.12, 0.06, 0.96, 0.04, 2.2, this.mats.teak);
    }

    // North party wall lz = 0.08
    W(6.81, 0.08, 10.44, 0.16);

    // Outer corner wall lx = 11.98: sill below window + full Low-E glass above in walkthrough
    if (fullHeight) {
      W(11.98, 4.25, 0.2, 8.52, 0.56); // low travertine sill
      B(11.98, 4.25, 0.2, 8.52, CLEAR_WALL_H - 0.36, 0.4, this.mats.slab); // window lintel
      // Pillars framing bedroom corner glass
      W(11.98, 0.35, 0.22, 0.7);
      W(11.98, 4.29, 0.22, 0.95);
      W(11.98, 8.2, 0.22, 0.6);
      // Transparent Low-E window panes so user sees outside over Palghar / Pool!
      B(11.98, 2.2, 0.06, 3.0, 0.58, CLEAR_WALL_H - 0.92, this.mats.glass, { castShadow: false });
      B(11.98, 6.3, 0.06, 3.1, 0.58, CLEAR_WALL_H - 0.92, this.mats.glass, { castShadow: false });
    } else {
      W(11.98, 4.25, 0.18, 8.52);
    }

    // Interior partition lz = 4.29 with wide archways at [2.35..4.15] and [5.45..7.45]
    W(1.98, 4.29, 0.74, 0.15);
    W(4.8, 4.29, 1.3, 0.15);
    W(9.7, 4.29, 4.5, 0.15);
    if (fullHeight) {
      B(3.25, 4.29, 1.85, 0.15, 2.32, CLEAR_WALL_H - 2.28, this.mats.interiorWall);
      B(6.45, 4.29, 2.05, 0.15, 2.32, CLEAR_WALL_H - 2.28, this.mats.interiorWall);
    }

    // Interior partition lx = 8.06 with doorways to Guest (2.60..3.95) & Primary (4.65..6.00)
    W(8.06, 1.38, 0.15, 2.44);
    W(8.06, 4.3, 0.15, 0.72);
    W(8.06, 7.23, 0.15, 2.48);
    if (fullHeight) {
      B(8.06, 3.28, 0.15, 1.38, 2.24, CLEAR_WALL_H - 2.2, this.mats.interiorWall);
      B(8.06, 5.32, 0.15, 1.38, 2.24, CLEAR_WALL_H - 2.2, this.mats.interiorWall);
      // Warm teak door frames
      B(8.06, 2.62, 0.19, 0.06, 0.04, 2.2, this.mats.teak);
      B(8.06, 3.93, 0.19, 0.06, 0.04, 2.2, this.mats.teak);
      B(8.06, 4.67, 0.19, 0.06, 0.04, 2.2, this.mats.teak);
      B(8.06, 5.98, 0.19, 0.06, 0.04, 2.2, this.mats.teak);
    }

    // Kitchen divider lx = 5.04 (open walkway at lz 2.9..4.2)
    W(5.04, 1.52, 0.15, 2.76);

    // Balcony sliding glass facade along lz = 8.46 (open center slider lx 4.55..6.95!)
    W(1.82, 8.46, 0.48, 0.18);
    W(8.06, 8.46, 0.36, 0.18);
    W(11.71, 8.46, 0.58, 0.18);
    const glassH = fullHeight ? CLEAR_WALL_H - 0.18 : 0.72;
    B(3.22, 8.46, 2.5, 0.07, 0.06, glassH, this.mats.glass, { castShadow: false });
    B(9.9, 8.46, 3.3, 0.07, 0.06, glassH, this.mats.glass, { castShadow: false });
    if (fullHeight) {
      B(5.75, 8.46, 2.45, 0.18, 2.38, CLEAR_WALL_H - 2.34, this.mats.slate);
      // Side balcony mullions
      B(4.53, 8.46, 0.09, 0.14, 0.06, glassH, this.mats.slate);
      B(6.97, 8.46, 0.09, 0.14, 0.06, glassH, this.mats.slate);
    }

    // Sky Balcony glass balustrade
    B(6.83, 10.06, 10.54, 0.09, 0.06, 1.05, this.mats.glass, { castShadow: false });
    B(6.83, 10.06, 10.58, 0.13, 1.11, 0.06, this.mats.slate);
    B(11.97, 9.28, 0.1, 1.62, 0.06, 1.11, this.mats.glass, { castShadow: false });
    B(11.97, 9.28, 0.13, 1.62, 1.11, 0.06, this.mats.slate);
    B(1.66, 9.28, 0.1, 1.62, 0.06, 1.11, this.mats.glass, { castShadow: false });
    B(1.66, 9.28, 0.13, 1.62, 1.11, 0.06, this.mats.slate);

    // Beds (Primary & Guest Corner Suites — rounded plush mattresses, pillows & fluted wardrobes)
    for (const [bz, spreadMat] of [
      [2.11, this.mats.fabricSage],
      [6.49, this.mats.fabricSand],
    ] as const) {
      B(10.12, bz, 2.98, 3.14, 0.06, 0.03, this.mats.stone, { castShadow: false }); // woven rug
      this.addContactShadow(parent, 10.62 * sx, 0.095, bz * sz, 2.75, 2.35);
      this.addRoundedBox(parent, 10.62 * sx, 0.09, bz * sz, 2.35, 0.42, 1.98, this.mats.slab, 0.08);
      B(11.79, bz, 0.14, 2.25, 0.09, 1.08, this.mats.teak); // headboard
      this.addRoundedBox(parent, 10.18 * sx, 0.5, bz * sz, 1.48, 0.09, 2.02, spreadMat, 0.04); // duvet
      for (const p of [-1, 1]) {
        this.addRoundedBox(parent, 11.38 * sx, 0.5, (bz + p * 0.45) * sz, 0.52, 0.16, 0.78, this.mats.slab, 0.06);
        B(11.39, bz + p * 1.42, 0.56, 0.56, 0.06, 0.54, this.mats.woodLight); // nightstand
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 12), this.mats.teak);
        lampBase.position.set(11.39 * sx, 0.69, (bz + p * 1.42) * sz);
        parent.add(lampBase);
        const shade = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.15, 0.24, 16),
          fullHeight ? this.mats.warmGlow : this.mats.slab
        );
        shade.position.set(11.39 * sx, 0.88, (bz + p * 1.42) * sz);
        parent.add(shade);
      }
      B(8.46, bz + (bz < 3 ? -1.48 : 1.48), 0.58, 0.96, 0.06, fullHeight ? 2.15 : 0.95, this.mats.woodLight);
      if (fullHeight) {
        B(8.77, bz + (bz < 3 ? -1.48 : 1.48), 0.03, 0.04, 0.95, 0.42, this.mats.chrome, { castShadow: false });
      }
    }

    // Modular Kitchen (Statuario Marble Countertop + Zero-Overlap Peninsula) + Common Bath
    B(3.29, 0.52, 3.16, 0.64, 0.06, 0.82, this.mats.teak);
    B(3.29, 0.52, 3.22, 0.7, 0.88, 0.06, this.mats.marble); // rear counter slab (lz 0.17..0.87)
    B(4.58, 1.78, 0.62, 1.82, 0.06, 0.82, this.mats.teak); // peninsula base (starts cleanly at lz=0.87)
    B(4.58, 1.78, 0.68, 1.82, 0.88, 0.06, this.mats.marble); // marble peninsula counter
    B(2.65, 0.52, 0.91, 0.52, 0.94, 0.03, this.mats.slate); // induction hob
    if (fullHeight) {
      for (let index = 0; index < 5; index++) {
        B(2.02 + index * 0.635, 0.42, 0.621, 0.44, 1.55, 0.75, this.mats.teak);
        B(2.02 + index * 0.635, 0.646, 0.20, 0.035, 1.60, 0.025, this.mats.chrome, { castShadow: false });
        B(2.02 + index * 0.635, 0.846, 0.20, 0.035, 0.73, 0.025, this.mats.chrome, { castShadow: false });
      }
      B(3.29, 0.44, 3.0, 0.05, 1.52, 0.03, this.mats.warmGlow, { castShadow: false }); // under-cabinet LED glow
    }

    for (const [from, to] of bathroomWallSegments(unit)) W((from + to) / 2, 2.66, to - from, 0.15);

    // Guest bathroom fixtures
    B(6.54, 1.43, 2.86, 2.46, 0.06, 0.02, this.mats.balconyTile, { castShadow: false });
    B(6.54, 0.65, 2.52, 0.75, 0.24, 0.60, this.mats.teak);
    B(6.54, 0.65, 2.59, 0.81, 0.84, 0.06, this.mats.marble);
    const basin = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.044, 12, 30), this.mats.slab);
    basin.rotation.x = -Math.PI / 2;
    basin.position.set(6.35 * sx, 0.97, 0.70 * sz);
    basin.scale.y = 0.71;
    parent.add(basin);
    B(6.35, 0.40, 0.045, 0.045, 0.90, 0.25, this.mats.chrome);
    B(6.35, 0.49, 0.045, 0.20, 1.12, 0.045, this.mats.chrome);
    this.addRoundedBox(parent, 5.57 * sx, 0.08, 1.82 * sz, 0.49, 0.45, 0.64, this.mats.slab, 0.1);
    const wcSeat = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 10, 24), this.mats.slab);
    wcSeat.rotation.x = -Math.PI / 2;
    wcSeat.position.set(5.57 * sx, 0.54, 1.84 * sz);
    wcSeat.scale.y = 1.28;
    parent.add(wcSeat);
    B(7.5, 1.42, 0.77, 0.86, 0.075, 0.045, this.mats.stone);

    // Dining Table & Real CC0 Sculpted Dining Chairs (with procedural fallback)
    this.addContactShadow(parent, 3.4 * sx, 0.065, 2.82 * sz, 2.0, 1.6);
    this.addRoundedBox(parent, 3.4 * sx, 0.72, 2.82 * sz, 1.46, 0.055, 0.88, this.mats.marble, 0.02);
    B(3.4, 2.82, 0.56, 0.34, 0.06, 0.66, this.mats.teak);
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        const cx = (3.4 + dx * 0.44) * sx;
        const cz = (2.82 + dz * 0.66) * sz;
        const chairRotY = Math.atan2(0, -dz * sz);
        const placedChair = this.placeGltfAsset(
          "diningChair",
          parent,
          cx,
          0.06,
          cz,
          chairRotY,
          0.95,
          "y"
        );
        if (!placedChair) {
          this.addRoundedBox(parent, cx, 0.42, cz, 0.44, 0.075, 0.42, this.mats.fabricSage, 0.03);
          this.addRoundedBox(parent, cx, 0.48, cz + dz * 0.17 * sz, 0.42, 0.34, 0.07, this.mats.fabricSage, 0.03);
          for (const lxOff of [-0.15, 0.15]) {
            for (const lzOff of [-0.14, 0.14]) {
              const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.37, 8), this.mats.slate);
              leg.position.set(cx + lxOff, 0.245, cz + lzOff);
              leg.castShadow = true;
              parent.add(leg);
            }
          }
        }
      }
    }

    // Living Lounge (Textured Rug, CC0 Sofa + Throw Pillows, Coffee Table, Lounge Chairs, Walnut TV Credenza)
    B(4.86, 6.42, 4.5, 3.32, 0.06, 0.03, this.mats.slab, { castShadow: false });
    this.addContactShadow(parent, 3.04 * sx, 0.095, 6.48 * sz, 1.5, 3.25);
    this.addContactShadow(parent, 4.6 * sx, 0.095, 6.48 * sz, 1.55, 1.55);
    const sofaFacingY = Math.atan2(sx, 0);
    const placedSofa = this.placeGltfAsset(
      "sofa",
      parent,
      3.04 * sx,
      0.09,
      6.48 * sz,
      sofaFacingY,
      2.46,
      "x"
    );
    if (!placedSofa) {
      this.addRoundedBox(parent, 3.04 * sx, 0.09, 6.48 * sz, 0.96, 0.4, 3.04, this.mats.fabricSage, 0.07);
      this.addRoundedBox(parent, 2.52 * sx, 0.12, 6.48 * sz, 0.24, 0.78, 3.04, this.mats.fabricSage, 0.06);
      for (let j = -1; j <= 1; j++) {
        this.addRoundedBox(parent, 3.12 * sx, 0.49, (6.48 + j * 0.97) * sz, 0.84, 0.15, 0.88, this.mats.fabricSand, 0.05);
      }
    }

    // The imported sofa already has cushions. Dress the local fallback separately.
    if (styledInterior && !placedSofa) {
      for (const [pzOff, yawJitter, scaleW] of [
        [-0.86, 0.24, 0.46],
        [0.08, -0.14, 0.44],
        [0.88, -0.28, 0.48],
      ] as const) {
        this.placeGltfAsset(
          "throwPillows",
          parent,
          2.92 * sx,
          0.46,
          (6.48 + pzOff) * sz,
          sofaFacingY + yawJitter,
          scaleW,
          "x"
        );
      }
    }

    // Modern coffee table variant differentiated by wing orientation (1 & 3 smoked oak square vs 2 & 4 sculpted round stone)
    const useRoundCoffee = unit === 2 || unit === 4;
    const placedModernCoffee = useRoundCoffee
      ? false
      : this.placeGltfAsset(
          "modernCoffeeTable",
          parent,
          4.6 * sx,
          0.09,
          6.48 * sz,
          0,
          1.18,
          "x"
        );
    if (!placedModernCoffee) {
      const placedCoffee = this.placeGltfAsset(
        "coffeeTable",
        parent,
        4.6 * sx,
        0.09,
        6.48 * sz,
        0,
        1.18,
        "x"
      );
      if (!placedCoffee) {
        const coffeeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 28), this.mats.marble);
        coffeeTop.position.set(4.6 * sx, 0.41, 6.48 * sz);
        coffeeTop.castShadow = true;
        coffeeTop.receiveShadow = true;
        parent.add(coffeeTop);
        const coffeeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.32, 20), this.mats.stone);
        coffeeBase.position.set(4.6 * sx, 0.22, 6.48 * sz);
        parent.add(coffeeBase);
      }
    }
    if (styledInterior) {
      // Styled hardcover art book stack & ceramic cup resting flush on 0.45m tabletop
      B(4.56, 6.42, 0.32, 0.24, 0.453, 0.032, this.mats.slate);
      B(4.58, 6.43, 0.26, 0.2, 0.485, 0.024, this.mats.fabricSand);
      const trayCup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.08, 16), this.mats.slab);
      trayCup.position.set(4.78 * sx, 0.493, 6.62 * sz);
      trayCup.castShadow = true;
      parent.add(trayCup);
    }

    // Two sculpted CC0 mid-century lounge armchairs angled opposite the sofa
    for (const [ax, az, lookToZ] of [
      [5.96, 5.36, 0.42],
      [5.96, 7.56, -0.42],
    ] as const) {
      this.addContactShadow(parent, ax * sx, 0.095, az * sz, 1.05, 1.05);
      const chairRotY = Math.atan2(-sx, lookToZ * sz);
      const placedLounge = this.placeGltfAsset(
        "loungeChair",
        parent,
        ax * sx,
        0.09,
        az * sz,
        chairRotY,
        0.84,
        "y"
      );
      if (!placedLounge) {
        this.addRoundedBox(parent, ax * sx, 0.1, az * sz, 0.72, 0.46, 0.72, this.mats.teak, 0.06);
      }
    }

    // Walnut Credenza TV Console (CC0 modern_wooden_cabinet) + 4K OLED TV
    this.addContactShadow(parent, 7.64 * sx, 0.095, 6.65 * sz, 0.95, 2.55);
    const cabFacingY = Math.atan2(-sx, 0);
    const placedCabinet = this.placeGltfAsset(
      "cabinet",
      parent,
      7.64 * sx,
      0.06,
      6.65 * sz,
      cabFacingY,
      2.26,
      "x"
    );
    if (!placedCabinet) {
      B(7.63, 6.65, 0.52, 2.42, 0.06, 0.56, this.mats.teak);
    }
    B(7.86, 6.65, 0.05, 1.72, fullHeight ? 0.96 : 0.76, 0.78, this.mats.slate); // OLED frame
    B(7.83, 6.65, 0.02, 1.64, fullHeight ? 0.99 : 0.79, 0.71, this.mats.tvScreen, { castShadow: false }); // OLED coastal feed

    // Balcony outdoor CC0 armchairs & lush indoor/balcony plants
    for (const bs of [-1, 1]) {
      const bx = (5.25 + bs * 1.15) * sx;
      const bz = 9.28 * sz;
      const rotArm = Math.atan2(-bs * 0.48 * sx, 0.88 * sz);
      const placedArm = this.placeGltfAsset("armchair", parent, bx, 0.07, bz, rotArm, 0.86, "y");
      if (!placedArm) {
        this.addRoundedBox(parent, bx, 0.08, bz, 0.68, 0.44, 0.66, this.mats.fabricSand, 0.06);
      }
    }
    B(5.25, 9.28, 0.65, 0.65, 0.07, 0.42, this.mats.marble);

    // Tall broad-leaf plant in corner + bushy leafy plant by TV console + balcony greenery
    const plantSpecs: Array<[GlbAssetKey, number, number, number]> = [
      ["plant", 7.42, 4.82, styledInterior ? 0.92 : 0.78],
      ["plantBushy", 7.56, 8.02, styledInterior ? 0.84 : 0.74],
      ["plant", 11.2, 9.35, 0.86],
      ["plant", 2.35, 9.35, 0.78],
    ];
    for (const [assetKey, px, pz, pHeight] of plantSpecs) {
      const placedPlant = this.placeGltfAsset(assetKey, parent, px * sx, 0.07, pz * sz, px, pHeight, "y");
      if (!placedPlant) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 16), this.mats.terracotta);
        pot.position.set(px * sx, 0.28, pz * sz);
        pot.castShadow = true;
        parent.add(pot);
        const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), this.mats.grass);
        foliage.position.set(px * sx, 0.68, pz * sz);
        foliage.scale.y = 1.3;
        foliage.castShadow = true;
        parent.add(foliage);
      }
    }

    // Architectural Styling (shown in BOTH Mode 2 Suite Orbit Diorama & Mode 3 Walk Inside)
    if (styledInterior) {
      // Crisp walnut wall skirting baseboards in Living Lounge
      B(1.64, 5.4, 0.03, 6.1, 0.06, 0.09, this.mats.teak, { castShadow: false });
      B(7.98, 6.5, 0.03, 4.1, 0.06, 0.09, this.mats.teak, { castShadow: false });

      // Fluted Burma teak architectural panel strips behind TV console
      const slatH = fullHeight ? CLEAR_WALL_H - 0.12 : DIORAMA_WALL_H - 0.06;
      for (let s = 0; s < 10; s++) {
        B(7.96, 5.56 + s * 0.24, 0.04, 0.07, 0.08, slatH, this.mats.teak, {
          castShadow: false,
        });
      }

      // Tall built-in oak bookshelf alcove & architectural hearth ember strip (Image 3 warmth)
      if (fullHeight) {
        this.placeGltfAsset("shelf", parent, 7.72 * sx, 0.07, 4.92 * sz, Math.atan2(-sx, 0), 1.98, "y");
        B(7.72, 6.65, 0.06, 1.38, 0.72, 0.05, this.mats.facadeGlow, { castShadow: false });
        if (this.activeFloor >= 9) {
          // Sky Deck tier: timber pergola slats shading wrap-around sky deck balcony
          for (let px = 2.6; px <= 11.2; px += 0.75) {
            B(px, 9.25, 0.08, 1.48, CLEAR_WALL_H - 0.1, 0.08, this.mats.teak, { castShadow: false });
          }
        }
      }

      // Built-in oak bookshelf & art books in Walkthrough
      const glowHeight = fullHeight ? 2.02 : 1.05;
      if (fullHeight) {
        B(7.8, 6.65, 0.24, 1.48, glowHeight, 0.06, this.mats.teak);
        const shelfPotA = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.14, 14), this.mats.slab);
        shelfPotA.position.set(7.8 * sx, 2.15, 6.18 * sz);
        parent.add(shelfPotA);
        const shelfPotB = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.18, 14), this.mats.terracotta);
        shelfPotB.position.set(7.8 * sx, 2.17, 7.12 * sz);
        parent.add(shelfPotB);
      }

      // Glowing frosted-glass orb table lamp on the TV credenza + warm pool light
      const orbX = 7.62 * sx;
      const orbZ = 7.52 * sz;
      const orbSphere = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), this.mats.warmGlow);
      orbSphere.position.set(orbX, 0.82, orbZ);
      parent.add(orbSphere);
      const orbLight = new THREE.PointLight("#ffe0b2", fullHeight ? 1.15 : 1.45, 4.8, 1.7);
      orbLight.position.set(orbX, 0.86, orbZ);
      parent.add(orbLight);
      this.interiorLights.push(orbLight);

      // Framed geometric abstract artwork on living room wall
      B(1.66, 6.48, 0.04, 1.38, fullHeight ? 1.24 : 0.72, fullHeight ? 1.02 : 0.68, this.mats.teak);
      B(1.69, 6.48, 0.02, 1.24, fullHeight ? 1.31 : 0.78, fullHeight ? 0.88 : 0.56, this.mats.artCanvas, { castShadow: false });

      // Small round wooden side table next to sofa arm + tripod glowing Akari rice-paper lantern floor lamp
      this.placeGltfAsset("roundSideTable", parent, 2.94 * sx, 0.09, 4.82 * sz, 0, 0.45, "y");
      const lantX = 2.08 * sx;
      const lantZ = 4.92 * sz;
      const lantTopY = fullHeight ? 1.56 : 1.18;
      for (let legIdx = 0; legIdx < 3; legIdx++) {
        const ang = (legIdx * Math.PI * 2) / 3 + 0.35;
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.014, lantTopY - 0.14, 8),
          this.mats.slate
        );
        leg.position.set(lantX + Math.cos(ang) * 0.09, (lantTopY - 0.14) * 0.5 + 0.07, lantZ + Math.sin(ang) * 0.09);
        leg.rotation.z = Math.cos(ang) * 0.14;
        leg.rotation.x = -Math.sin(ang) * 0.14;
        leg.castShadow = true;
        parent.add(leg);
      }
      const lanternShade = new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 18), this.mats.warmGlow);
      lanternShade.scale.set(1.0, 0.88, 1.0);
      lanternShade.position.set(lantX, lantTopY, lantZ);
      parent.add(lanternShade);
      const lanternLight = new THREE.PointLight("#ffdfb3", fullHeight ? 1.2 : 1.55, 5.2, 1.7);
      lanternLight.position.set(lantX, lantTopY, lantZ);
      parent.add(lanternLight);
      this.interiorLights.push(lanternLight);

      // Black architectural window mullions + flowing cream sheer curtains flanking balcony glass opening
      const drapeH = (fullHeight ? CLEAR_WALL_H : DIORAMA_WALL_H) - 0.16;
      B(4.32, 8.32, 0.56, 0.11, 0.08, drapeH, this.mats.linenWhite, { castShadow: false });
      B(7.18, 8.32, 0.56, 0.11, 0.08, drapeH, this.mats.linenWhite, { castShadow: false });
      for (const mOff of [2.58, 3.22, 3.86, 8.75, 9.9, 11.05]) {
        B(mOff, 8.46, 0.045, 0.09, 0.08, drapeH, this.mats.slate);
      }
    }

    // Ceiling + Recessed Architectural Cove Lights + 3D Floor Waypoints in Walkthrough (Mode 3)
    if (withCeilingAndLights) {
      // Dining CC0 ceiling pendant (with crisp procedural fallback)
      const placedLamp = this.placeGltfAsset(
        "chandelier",
        parent,
        3.4 * sx,
        2.02,
        2.82 * sz,
        0,
        0.86,
        "y"
      );
      if (!placedLamp) {
        B(3.4, 2.82, 0.03, 0.03, 1.98, 0.88, this.mats.slate);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), this.mats.warmGlow);
        globe.position.set(3.4 * sx, 1.92, 2.82 * sz);
        parent.add(globe);
      }
      // Kitchen undermount sink, chrome faucet & sculpted bar stools
      B(4.58, 1.55, 0.46, 0.56, 0.92, 0.04, this.mats.chrome);
      B(4.78, 1.55, 0.05, 0.05, 0.95, 0.28, this.mats.chrome);
      B(4.7, 1.55, 0.18, 0.05, 1.2, 0.04, this.mats.chrome);
      for (const szOff of [1.28, 2.15]) {
        B(3.96, szOff, 0.32, 0.32, 0.06, 0.62, this.mats.teak);
      }
      // Common bath glass shower screen, rain showerhead & backlit vanity mirror
      B(7.14, 1.42, 0.04, 0.92, 0.08, 2.15, this.mats.glass, { castShadow: false });
      B(7.54, 1.38, 0.24, 0.24, 2.15, 0.04, this.mats.chrome);
      B(6.34, 0.25, 1.56, 0.04, 1.09, 0.98, this.mats.warmGlow, { castShadow: false });
      B(6.34, 0.28, 1.46, 0.02, 1.13, 0.88, this.mats.mirror, { castShadow: false });

      // Architectural coffered ceiling slab + warm cove recess over Living Lounge
      B(6.75, 4.28, 10.6, 8.6, CLEAR_WALL_H + 0.04, 0.14, this.mats.ceiling, {
        castShadow: false,
      });
      B(4.86, 6.42, 4.2, 3.2, CLEAR_WALL_H - 0.02, 0.05, this.mats.warmGlow, {
        castShadow: false,
      });
      B(4.86, 6.42, 3.85, 2.85, CLEAR_WALL_H - 0.03, 0.06, this.mats.ceiling, {
        castShadow: false,
      });

      // Recessed warm architectural ceiling cove lights
      for (const [lx, lz, intensity] of [
        [4.8, 6.3, 1.35],
        [9.8, 6.3, 1.1],
        [9.8, 2.2, 1.0],
        [3.4, 2.1, 1.05],
        [6.58, 1.35, 1.05],
      ]) {
        const [wx, wz] = canonicalToWorld(lx, lz, unit);
        const pt = new THREE.PointLight("#fff2de", intensity, 11.5, 1.5);
        pt.position.set(wx, CLEAR_WALL_H - 0.25, wz);
        parent.add(pt);
        this.interiorLights.push(pt);

        // Glowing recessed ceiling halo
        const fixture = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20),
          new THREE.MeshBasicMaterial({ color: "#fff7e6" })
        );
        fixture.position.set(wx, CLEAR_WALL_H - 0.02, wz);
        parent.add(fixture);
      }

      // Interactive 3D Glowing Floor Waypoint Rings for Click-to-Walk navigation
      this.waypointMeshes = [];
      for (const room of SUITE_ROOMS) {
        const [wx, wz] = canonicalToWorld(room.waypoint.lx, room.waypoint.lz, unit);
        const wg = new THREE.Group();
        wg.position.set(wx, 0.085, wz);

        const outerRing = new THREE.Mesh(
          new THREE.RingGeometry(0.26, 0.34, 32),
          new THREE.MeshBasicMaterial({
            color: "#95693f",
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.78,
          })
        );
        outerRing.rotation.x = -Math.PI / 2;
        outerRing.userData.waypointRoomId = room.id;

        const innerDisc = new THREE.Mesh(
          new THREE.CircleGeometry(0.18, 24),
          new THREE.MeshBasicMaterial({
            color: "#c59159",
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.32,
          })
        );
        innerDisc.rotation.x = -Math.PI / 2;
        innerDisc.position.y = 0.005;
        innerDisc.userData.waypointRoomId = room.id;

        wg.add(outerRing);
        wg.add(innerDisc);
        parent.add(wg);
        this.waypointMeshes.push({ roomId: room.id, group: wg, ring: outerRing });
      }
    }
  }

  private rebuildActiveFloorGeometry() {
    this.clearGroup(this.floorPlateGroup);
    this.clearGroup(this.interiorWalkGroup);
    this.interiorLights = [];
    this.interactiveUnitMeshes = [];
    this.waypointMeshes = [];
    this.dynamicWireframeLines = [];
    this.hoveredWaypointId = null;

    const y = FLOOR_BASE_Y + (this.activeFloor - 1) * FLOOR_HEIGHT;
    this.floorPlateGroup.position.y = y;
    this.interiorWalkGroup.position.y = y;

    // Shared Floor Core + Slab for Mode 1 / Mode 2 / Mode 3
    const buildCorridorAndSlab = (target: THREE.Group, wallH: number) => {
      this.addBox(target, 0, -0.45, 0, 24.45, 0.45, 20.5, this.mats.stone, {
        addWire: true,
        dynamicWire: true,
      });
      this.addBox(target, 0, 0, 0, 3.03, 0.05, 20.26, this.mats.balconyTile, { castShadow: false });
      for (const s of [-1, 1]) {
        this.addBox(target, s * 0.71, 0.05, -7.32, 1.38, Math.min(wallH + 0.4, 2.2), 2.94, this.mats.slate);
      }
    };

    if (this.mode === 1) {
      buildCorridorAndSlab(this.floorPlateGroup, CUTAWAY_WALL_H);
      for (let u = 1; u <= 4; u++) {
        this.populateSuite(this.floorPlateGroup, u, false, false, false);
      }
    } else if (this.mode === 2) {
      buildCorridorAndSlab(this.floorPlateGroup, DIORAMA_WALL_H);
      this.populateSuite(this.floorPlateGroup, this.activeUnit, false, false, true);
    } else if (this.mode === 3) {
      buildCorridorAndSlab(this.interiorWalkGroup, CLEAR_WALL_H);
      this.populateSuite(this.interiorWalkGroup, this.activeUnit, true, true, true);
    }

    if (this.mode === 1 || this.mode === 2) this.batchOpaqueMeshes(this.floorPlateGroup, this.interactiveUnitMeshes);
    if (this.mode === 3) this.batchOpaqueMeshes(this.interiorWalkGroup);
    this.syncVisibility();
    this.renderer.shadowMap.needsUpdate = true;
  }

  private syncVisibility() {
    const isFullBlock = this.mode === 0;
    this.roofGroup.visible = isFullBlock;
    this.floorPlateGroup.visible = this.mode === 1 || this.mode === 2;
    this.interiorWalkGroup.visible = this.mode === 3;

    // Keep all floors BELOW activeFloor visible so looking out apartment windows shows true height!
    for (let i = 0; i < this.towerFloors.length; i++) {
      const fNum = i + 1;
      if (isFullBlock) {
        this.towerFloors[i].visible = true;
      } else {
        this.towerFloors[i].visible = fNum < this.activeFloor;
      }
    }

    // Highlight active/hovered floor ring in Full Block mode
    if (isFullBlock) {
      const hovering = this.hoverFloor > 0;
      const targetFloor = this.hoverFloor || this.activeFloor;
      this.floorHighlightMesh.visible = hovering;
      this.floorHighlightMesh.position.y =
        FLOOR_BASE_Y + (targetFloor - 1) * FLOOR_HEIGHT + 0.16;
      const fillMat = this.floorHighlightMesh.material;
      if (fillMat instanceof THREE.MeshBasicMaterial) {
        fillMat.opacity = hovering ? 0.24 : 0.06;
      }
      const wireChild = this.floorHighlightMesh.children[0];
      if (wireChild instanceof THREE.LineSegments && wireChild.material instanceof THREE.LineBasicMaterial) {
        wireChild.material.opacity = hovering ? 0.92 : 0.28;
      }
    } else {
      this.floorHighlightMesh.visible = false;
    }
  }

  public setSunPreset(preset: SolarPresetKey) {
    this.sunPreset = preset;
    this.loadEnvironment(preset);
    this.syncLighting();
  }

  private syncLighting() {
    const key = this.sunPreset;
    const p = SUN_PRESETS[key];
    const light = LIGHTING[key];
    const indoor = this.mode >= 2;
    const altitude = key === "golden" ? 0.095 : key === "dusk" ? 0.42 : p.e;
    const azimuth = key === "golden" ? -0.74 : p.a;
    const offset = new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(altitude),
      Math.sin(altitude),
      Math.cos(azimuth) * Math.cos(altitude)
    );
    this.sunLight.position.copy(this.sunLight.target.position).addScaledVector(offset, 72);
    this.sunLight.color.set(light.sun);
    this.sunLight.intensity = light.sunPower;
    this.hemiLight.color.set(key === "dusk" ? "#8ca2d8" : key === "golden" ? "#f4c9a4" : "#e0ebf7");
    this.hemiLight.groundColor.set(indoor ? "#d6be9b" : key === "golden" ? "#6d5742" : "#757863");
    this.hemiLight.intensity = light.skyPower + (indoor ? 0.24 : 0);
    this.fillLight.intensity = indoor ? 0.22 : key === "dusk" ? 0.1 : 0.16;
    this.bounceLight.intensity = indoor ? 0.2 : key === "golden" ? 0.22 : 0.1;
    this.renderer.toneMappingExposure = light.exposure;

    const outdoorHdr = this.environments.get(key);
    const activeEnv = (indoor ? this.environments.get("interior") : outdoorHdr) ?? outdoorHdr ?? this.envRT.texture;
    this.scene.environment = activeEnv;
    this.scene.environmentIntensity = indoor ? (key === "dusk" ? 0.36 : 0.56) : light.envPower;

    // Render crisp high-resolution GLSL volumetric sunset cloud sky while keeping HDRI IBL reflections
    this.scene.background = new THREE.Color(light.horizon);
    this.skyDome.visible = this.renderMode !== "blueprint";

    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(key === "dusk" ? "#1e273d" : light.horizon);
      this.scene.fog.near = indoor ? 120 : 96;
      this.scene.fog.far = 230;
    }
    this.skyUniforms.uSunDir.value.copy(offset);
    this.skyUniforms.uSkyTop.value.set(light.sky);
    this.skyUniforms.uSkyMid.value.set(light.sky).lerp(new THREE.Color(light.horizon), 0.56);
    this.skyUniforms.uHorizon.value.set(light.horizon);
    this.skyUniforms.uCloudTint.value.set(key === "dusk" ? "#3b4358" : key === "golden" ? "#f9d29c" : "#f1eee4");
    this.skyUniforms.uSunColor.value.set(light.sun).multiplyScalar(key === "dusk" ? 0.12 : key === "golden" ? 1.15 : 0.72);
    this.mats.facadeGlow.emissiveIntensity = light.facade;
    this.mats.warmGlow.emissiveIntensity = key === "dusk" ? 2.6 : key === "golden" ? 2.3 : 0.72;
    this.interiorLights.forEach((lamp) => {
      lamp.intensity = light.fixtures;
    });
    this.renderer.shadowMap.needsUpdate = true;
  }

  public setInteriorTheme(theme: InteriorTheme) {
    this.interiorTheme = theme;
    if (theme === "oak-sage") {
      this.mats.oakFloor.map = this.textures.oakColor;
      this.mats.oakFloor.normalMap = this.textures.oakNormal;
      this.mats.oakFloor.normalScale.set(0.62, 0.62);
      this.mats.oakFloor.roughness = 0.34;
      this.mats.interiorWall.color.set(this.renderMode === "blueprint" ? "#f4f8ff" : "#ece3d4");
      this.mats.teak.color.set("#ffffff");
      this.mats.fabricSage.color.set("#6b887a");
    } else if (theme === "marble-charcoal") {
      this.mats.oakFloor.map = this.textures.marbleColor;
      this.mats.oakFloor.normalMap = null;
      this.mats.oakFloor.roughness = 0.14;
      this.mats.interiorWall.color.set(this.renderMode === "blueprint" ? "#f4f8ff" : "#f1f4f8");
      this.mats.teak.color.set("#4a4542");
      this.mats.fabricSage.color.set("#4f5d6b");
    } else {
      this.mats.oakFloor.map = this.textures.travertineColor;
      this.mats.oakFloor.normalMap = this.textures.travertineNormal;
      this.mats.oakFloor.normalScale.set(0.55, 0.55);
      this.mats.oakFloor.roughness = 0.6;
      this.mats.interiorWall.color.set(this.renderMode === "blueprint" ? "#f4f8ff" : "#efe8da");
      this.mats.teak.color.set("#cf9668");
      this.mats.fabricSage.color.set("#5d7d95");
    }
    this.mats.oakFloor.needsUpdate = true;
  }

  public setRenderMode(mode: RenderMode) {
    this.renderMode = mode;
    const isCad = mode === "blueprint";
    this.staticWireframeLines.forEach((l) => {
      l.visible = isCad;
    });
    this.dynamicWireframeLines.forEach((l) => {
      l.visible = isCad;
    });
    this.mats.slate.color.set(isCad ? "#1e3a8a" : "#29353c");
    this.mats.slab.color.set(isCad ? "#f8fbff" : "#ffffff");
    this.setInteriorTheme(this.interiorTheme);
  }

  public setHoveredWaypoint(roomId: string | null) {
    this.hoveredWaypointId = roomId;
  }

  public focusBlockAngle(angle: BlockCameraAngle) {
    if (this.mode !== 0) return;
    const narrow = this.camera.aspect < 1.15;
    const presets: Record<
      BlockCameraAngle,
      { az: number; el: number; dist: number; target: THREE.Vector3 }
    > = {
      aerial: {
        az: 0.34,
        el: -0.21,
        dist: this.overviewDistance(),
        target: new THREE.Vector3(0, 18.2, 5),
      },
      podium: {
        az: 0.28,
        el: 0.16,
        dist: narrow ? 40 : 31,
        target: new THREE.Vector3(0, 3.2, 10.5),
      },
      pool: {
        az: 1.48,
        el: 0.28,
        dist: narrow ? 38 : 28,
        target: new THREE.Vector3(14.5, 1.8, 2.0),
      },
      roof: {
        az: -0.62,
        el: 0.42,
        dist: narrow ? 37 : 30,
        target: new THREE.Vector3(0, FLOOR_BASE_Y + PROPERTY.floors * FLOOR_HEIGHT + 1.5, 0),
      },
    };
    this.poolAngle = angle === "pool";
    this.syncReflection();
    const p = presets[angle];
    let toAz = p.az;
    const fromAz = this.orbit.azimuth;
    while (toAz - fromAz > Math.PI) toAz -= Math.PI * 2;
    while (toAz - fromAz < -Math.PI) toAz += Math.PI * 2;

    this.spin = false;
    this.orbitTransition = {
      startTime: performance.now(),
      duration: 760,
      from: {
        azimuth: this.orbit.azimuth,
        elevation: this.orbit.elevation,
        distance: this.orbit.distance,
        target: this.orbit.target.clone(),
      },
      to: {
        azimuth: toAz,
        elevation: p.el,
        distance: p.dist,
        target: p.target,
      },
    };
  }

  public setSpin(enabled: boolean) {
    this.spin = enabled;
  }

  public setHover(floor: number, unit: number) {
    this.hoverFloor = floor;
    this.hoverUnit = unit;
    if (this.mode === 0) this.syncVisibility();
    this.unitHighlightMesh.visible = this.mode === 1 && unit > 0;
    if (this.unitHighlightMesh.visible) {
      const [x, z] = SUITE_CENTERS[unit];
      this.unitHighlightMesh.position.set(x, FLOOR_BASE_Y + (this.activeFloor - 1) * FLOOR_HEIGHT + 0.084, z);
    }
  }

  public getState(): { mode: ExplorerMode; floor: number; unit: number } {
    return { mode: this.mode, floor: this.activeFloor, unit: this.activeUnit };
  }

  public setView(
    mode: ExplorerMode,
    floor: number,
    unit = 1,
    options?: { immediate?: boolean; roomId?: string }
  ) {
    this.clearInputs();
    this.velFwd = 0;
    this.velStr = 0;
    this.poolAngle = false;
    this.syncReflection();
    if (mode >= 2) {
      this.preloadGltfFurniture();
      this.loadEnvironment("interior");
    }
    const floorChanged = floor !== this.activeFloor;
    const unitChanged = unit !== this.activeUnit;
    const modeChanged = mode !== this.mode;

    this.mode = mode;
    this.unitHighlightMesh.visible = false;
    this.activeFloor = floor;
    this.activeUnit = unit;

    if (mode === 3) {
      this.camera.fov = this.camera.aspect < 1 ? 68 : 59;
      this.camera.updateProjectionMatrix();
    } else {
      this.camera.fov = mode === 0 ? 48 : 42;
      this.camera.updateProjectionMatrix();
    }

    if (modeChanged || floorChanged || unitChanged) {
      this.rebuildActiveFloorGeometry();
    } else {
      this.syncVisibility();
    }

    const floorY = FLOOR_BASE_Y + (floor - 1) * FLOOR_HEIGHT;

    // Tighten Directional Shadow Map frustum around active suite for crisp interior sunlight shadows
    const sunDirOffset = this.sunLight.position.clone().sub(this.sunLight.target.position);
    if (mode >= 2) {
      const [scx, scz] = SUITE_CENTERS[unit] ?? SUITE_CENTERS[1];
      this.sunLight.target.position.set(scx, floorY + 0.5, scz);
      const sd = 15;
      this.sunLight.shadow.camera.left = -sd;
      this.sunLight.shadow.camera.right = sd;
      this.sunLight.shadow.camera.top = sd;
      this.sunLight.shadow.camera.bottom = -sd;
    } else {
      this.sunLight.target.position.set(0, mode === 1 ? floorY : 16, 0);
      const sd = 54;
      this.sunLight.shadow.camera.left = -sd;
      this.sunLight.shadow.camera.right = sd;
      this.sunLight.shadow.camera.top = sd + 16;
      this.sunLight.shadow.camera.bottom = -sd;
    }
    this.sunLight.position.copy(this.sunLight.target.position).add(sunDirOffset);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.syncLighting();
    if (this.n8aoPass) this.n8aoPass.configuration.aoRadius = mode >= 2 ? 0.65 : 1.2;


    if (mode === 3) {
      // Spawn inside selected room (defaults to Living Lounge facing window/balcony)
      const room =
        SUITE_ROOMS.find((r) => r.id === (options?.roomId ?? "living")) ?? SUITE_ROOMS[1];
      this.playerLx = room.waypoint.lx;
      this.playerLz = room.waypoint.lz;
      const { sx, sz } = unitSigns(unit);
      const lookWx = room.waypoint.lookLx * sx;
      const lookWz = room.waypoint.lookLz * sz;
      this.playerYaw = Math.atan2(-lookWx, -lookWz);
      this.playerPitch = room.waypoint.pitch ?? -0.05;
      this.walkGlide = null;
      this.orbitTransition = null;
      this.updateWalkCamera(0);
      this.emitTelemetry(true, 0);
      return;
    }

    let destTarget: THREE.Vector3;
    let destAz: number;
    let destEl: number;
    let destDist: number;

    if (mode === 0) {
      destTarget = new THREE.Vector3(0, 18.2, 5);
      destAz = 0.34;
      destEl = -0.21;
      destDist = this.overviewDistance();
    } else if (mode === 1) {
      destTarget = new THREE.Vector3(0, floorY + 0.5, 0);
      destAz = 0.25;
      destEl = 0.94;
      destDist = this.camera.aspect < 1.15 ? 44 : 34;
    } else {
      const [cx, cz] = SUITE_CENTERS[unit] ?? SUITE_CENTERS[1];
      destTarget = new THREE.Vector3(cx, floorY + 0.65, cz);
      destAz = cx > 0 ? 0.56 : -0.56;
      destEl = 0.72;
      destDist = this.camera.aspect < 1.15 ? 26 : 20;
    }

    if (options?.immediate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.orbit = { azimuth: destAz, elevation: destEl, distance: destDist, target: destTarget };
      this.orbitTransition = null;
      this.updateOrbitCamera(0);
    } else {
      let toAz = destAz;
      const fromAz = this.orbit.azimuth;
      while (toAz - fromAz > Math.PI) toAz -= Math.PI * 2;
      while (toAz - fromAz < -Math.PI) toAz += Math.PI * 2;

      this.orbitTransition = {
        startTime: performance.now(),
        duration: 720,
        from: {
          azimuth: this.orbit.azimuth,
          elevation: this.orbit.elevation,
          distance: this.orbit.distance,
          target: this.orbit.target.clone(),
        },
        to: {
          azimuth: toAz,
          elevation: destEl,
          distance: destDist,
          target: destTarget,
        },
      };
    }
  }

  public orbitBy(dAz: number, dEl: number) {
    if (this.mode === 3) {
      this.lookBy(dAz, dEl);
      return;
    }
    this.orbitTransition = null;
    this.orbit.azimuth += dAz;
    this.orbit.elevation = clamp(
      this.orbit.elevation + dEl,
      this.mode === 0 ? -0.26 : 0.32,
      this.mode === 0 ? 1.18 : 1.48
    );
    this.updateOrbitCamera(0);
  }

  public zoomBy(factor: number) {
    if (this.mode === 3) return;
    this.orbitTransition = null;
    const minD = this.mode === 0 ? 22 : this.mode === 1 ? 14 : 7.5;
    const maxD = this.mode === 0 ? 84 : this.mode === 1 ? 48 : 28;
    this.orbit.distance = clamp(this.orbit.distance / factor, minD, maxD);
    this.updateOrbitCamera(0);
  }

  public lookBy(dYaw: number, dPitch: number) {
    if (this.mode !== 3) return;
    this.walkGlide = null;
    this.playerYaw = normalizeAngle(this.playerYaw + dYaw);
    this.playerPitch = clamp(this.playerPitch + dPitch, -1.08, 1.05);
  }

  public walkToRoom(roomId: string) {
    if (this.mode !== 3) return;
    const room = SUITE_ROOMS.find((r) => r.id === roomId);
    if (!room) return;
    const { sx, sz } = unitSigns(this.activeUnit);
    const toYaw = Math.atan2(-(room.waypoint.lookLx * sx), -(room.waypoint.lookLz * sz));
    let targetYaw = toYaw;
    const curYaw = this.playerYaw;
    while (targetYaw - curYaw > Math.PI) targetYaw -= Math.PI * 2;
    while (targetYaw - curYaw < -Math.PI) targetYaw += Math.PI * 2;

    const route = routeThroughSuite([this.playerLx, this.playerLz], [room.waypoint.lx, room.waypoint.lz], this.activeUnit);
    if (route.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.playerLx = room.waypoint.lx;
      this.playerLz = room.waypoint.lz;
      this.playerYaw = toYaw;
      this.playerPitch = room.waypoint.pitch ?? -0.05;
      this.walkGlide = null;
      this.updateWalkCamera(0);
      this.emitTelemetry(true, 0);
      return;
    }
    let distance = 0;
    const points = route.map(([lx, lz], index) => {
      if (index > 0) distance += Math.hypot(lx - route[index - 1][0], lz - route[index - 1][1]);
      return { lx, lz, distance };
    });

    this.velFwd = this.velStr = 0;
    this.walkGlide = {
      startTime: performance.now(),
      duration: clamp(distance * 240, 480, 3400),
      distance,
      points,
      fromYaw: curYaw,
      fromPitch: this.playerPitch,
      toYaw: targetYaw,
      toPitch: room.waypoint.pitch ?? -0.05,
    };
  }

  public setKeyState(code: string, down: boolean) {
    if (down) {
      this.keys.add(code);
      if (this.walkGlide) this.walkGlide = null;
    } else {
      this.keys.delete(code);
    }
  }

  public setVirtualInput(input: Partial<{ forward: number; strafe: number; yaw: number; pitch: number }>) {
    Object.assign(this.virtualInput, input);
    if (this.walkGlide && (input.forward || input.strafe)) {
      this.walkGlide = null;
    }
  }

  public clearInputs() {
    this.keys.clear();
    this.virtualInput = { forward: 0, strafe: 0, yaw: 0, pitch: 0 };
  }

  public hitTest(clientX: number, clientY: number): {
    onModel: boolean;
    floor: number;
    unit: number;
    waypointRoomId: string | null;
  } {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    if (this.mode === 3) {
      const wpTargets = this.waypointMeshes.map((w) => w.group);
      const hits = this.raycaster.intersectObjects(wpTargets, true);
      const roomId = (hits[0]?.object.userData.waypointRoomId as string | undefined) ?? null;
      return { onModel: true, floor: this.activeFloor, unit: this.activeUnit, waypointRoomId: roomId };
    }

    if (this.mode === 0) {
      const targets = [...this.interactiveTowerMeshes, this.roofGroup, this.siteGroup];
      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length === 0) return { onModel: false, floor: 0, unit: 0, waypointRoomId: null };
      const floor = (hits[0].object.userData.floor as number | undefined) ?? 0;
      return { onModel: true, floor, unit: 0, waypointRoomId: null };
    }

    if (this.mode === 1) {
      const hits = this.raycaster.intersectObjects(this.interactiveUnitMeshes, false);
      const unit = (hits[0]?.object.userData.unit as number | undefined) ?? 0;
      return { onModel: hits.length > 0, floor: this.activeFloor, unit, waypointRoomId: null };
    }

    return { onModel: true, floor: this.activeFloor, unit: this.activeUnit, waypointRoomId: null };
  }

  public projectWorld(wx: number, wy: number, wz: number): [number, number] {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.camera);
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h];
  }

  public getUnitCenter(unit: number): [number, number, number] {
    const [cx, cz] = SUITE_CENTERS[unit] ?? SUITE_CENTERS[1];
    const y = FLOOR_BASE_Y + (this.activeFloor - 1) * FLOOR_HEIGHT + 1.3;
    return [cx, y, cz];
  }

  public getFloorEdgePoint(floor: number): [number, number, number] {
    const y = FLOOR_BASE_Y + (floor - 1) * FLOOR_HEIGHT + 1.4;
    const sx = -Math.sign(Math.cos(this.orbit.azimuth)) || -1;
    const sz = Math.sign(Math.sin(this.orbit.azimuth)) || 1;
    return [sx * 11.4, y, sz * 10.1];
  }

  private overviewDistance() {
    return 52 * Math.max(1, 0.96 / this.camera.aspect);
  }

  private updateOrbitCamera(dtSec: number) {
    if (this.orbitTransition) {
      const u = clamp(
        (performance.now() - this.orbitTransition.startTime) / this.orbitTransition.duration,
        0,
        1
      );
      const ease = 1 - Math.pow(1 - u, 3);
      const { from, to } = this.orbitTransition;
      this.orbit.azimuth = from.azimuth + (to.azimuth - from.azimuth) * ease;
      this.orbit.elevation = from.elevation + (to.elevation - from.elevation) * ease;
      this.orbit.distance = from.distance + (to.distance - from.distance) * ease;
      this.orbit.target.lerpVectors(from.target, to.target, ease);
      if (u === 1) {
        const cb = this.orbitTransition.onArrive;
        this.orbitTransition = null;
        cb?.();
      }
    } else if (this.spin && this.mode === 0) {
      this.orbit.azimuth += dtSec * 0.32;
    }

    const { azimuth, elevation, distance, target } = this.orbit;
    const cx = target.x + Math.sin(azimuth) * Math.cos(elevation) * distance;
    let cy = target.y + Math.sin(elevation) * distance;
    if (this.mode === 0) cy = Math.max(2.2, cy);
    const cz = target.z + Math.cos(azimuth) * Math.cos(elevation) * distance;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(target);

    this.onOrbitChange?.({
      azimuth: this.orbit.azimuth,
      elevation: this.orbit.elevation,
      zoom: (this.mode === 0 ? this.overviewDistance() : this.mode === 1 ? 34 : 20) / this.orbit.distance,
    });
  }

  private updateWalkCamera(dtSec: number) {
    this.camera.clearViewOffset();
    let moveSpeed = 0;

    if (this.walkGlide) {
      const u = clamp((performance.now() - this.walkGlide.startTime) / this.walkGlide.duration, 0, 1);
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const progress = this.walkGlide.distance * ease;
      const points = this.walkGlide.points;
      const segmentEnd = Math.max(1, points.findIndex((point) => point.distance >= progress));
      const a = points[segmentEnd - 1];
      const b = points[segmentEnd];
      const ratio = (progress - a.distance) / Math.max(0.0001, b.distance - a.distance);
      this.playerLx = a.lx + (b.lx - a.lx) * ratio;
      this.playerLz = a.lz + (b.lz - a.lz) * ratio;
      this.playerYaw = normalizeAngle(
        this.walkGlide.fromYaw + (this.walkGlide.toYaw - this.walkGlide.fromYaw) * ease
      );
      this.playerPitch =
        this.walkGlide.fromPitch + (this.walkGlide.toPitch - this.walkGlide.fromPitch) * ease;
      moveSpeed = u < 1 ? 2.4 : 0;
      if (u === 1) this.walkGlide = null;
    } else {
      let fwd = this.virtualInput.forward;
      let str = this.virtualInput.strafe;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) fwd += 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) fwd -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) str += 1;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) str -= 1;

      if (this.keys.has("KeyQ")) this.playerYaw = normalizeAngle(this.playerYaw + dtSec * 1.8);
      if (this.keys.has("KeyE")) this.playerYaw = normalizeAngle(this.playerYaw - dtSec * 1.8);

      if (this.virtualInput.yaw) {
        this.playerYaw = normalizeAngle(this.playerYaw + this.virtualInput.yaw * dtSec * 1.9);
      }

      const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? 1.65 : 1.0;
      const baseSpeed = 2.85 * sprint;
      const mag = Math.hypot(fwd, str);
      const targetFwd = mag > 0.02 ? (fwd / Math.max(1, mag)) * baseSpeed : 0;
      const targetStr = mag > 0.02 ? (str / Math.max(1, mag)) * baseSpeed : 0;

      // Smooth Unreal-style acceleration/deceleration damping
      const lerpAlpha = 1 - Math.exp(-12 * dtSec);
      this.velFwd += (targetFwd - this.velFwd) * lerpAlpha;
      this.velStr += (targetStr - this.velStr) * lerpAlpha;

      const curSpeed = Math.hypot(this.velFwd, this.velStr);
      if (curSpeed > 0.03) {
        const sinY = Math.sin(this.playerYaw);
        const cosY = Math.cos(this.playerYaw);
        const worldDx = (-sinY * this.velFwd + cosY * this.velStr) * dtSec;
        const worldDz = (-cosY * this.velFwd - sinY * this.velStr) * dtSec;

        const [curWx, curWz] = canonicalToWorld(this.playerLx, this.playerLz, this.activeUnit);
        const [candLx, candLz] = worldToCanonical(curWx + worldDx, curWz + worldDz, this.activeUnit);
        const [resolvedLx, resolvedLz] = resolveSuiteCollision(candLx, candLz, 0.28, this.activeUnit);

        this.playerLx = resolvedLx;
        this.playerLz = resolvedLz;
        moveSpeed = curSpeed;
        this.walkBobPhase += dtSec * (sprint > 1 ? 11 : 8.2);
      }
    }

    const [wx, wz] = canonicalToWorld(this.playerLx, this.playerLz, this.activeUnit);
    const floorY = FLOOR_BASE_Y + (this.activeFloor - 1) * FLOOR_HEIGHT;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bob = !reduced && moveSpeed > 0.1 ? Math.sin(this.walkBobPhase) * 0.009 : 0;

    this.camera.position.set(wx, floorY + 1.62 + bob, wz);
    const euler = new THREE.Euler(this.playerPitch, this.playerYaw, 0, "YXZ");
    this.camera.quaternion.setFromEuler(euler);

    this.emitTelemetry(false, moveSpeed);
  }

  private emitTelemetry(force: boolean, speed: number) {
    const now = performance.now();
    if (!force && now - this.lastTelemetryTime < 45) return;
    this.lastTelemetryTime = now;
    const room = detectRoomAtCanonical(this.playerLx, this.playerLz);
    this.onWalkTelemetry?.({
      room,
      lx: this.playerLx,
      lz: this.playerLz,
      yawRad: this.playerYaw,
      speed,
    });
  }

  private startLoop() {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dtSec = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      if (!this.visible || document.hidden) {
        this.sampleAt = now;
        this.frameCount = 0;
        return;
      }
      this.frameCount++;
      const elapsed = now - this.sampleAt;
      if (elapsed >= 2500) {
        const fps = Math.round((this.frameCount * 1000) / elapsed);
        this.onPerformance?.({ fps, quality: this.quality });
        this.frameCount = 0;
        this.sampleAt = now;
        this.lowSamples = fps < 35 ? this.lowSamples + 1 : 0;
        if (this.requestedQuality === "auto" && this.quality === "balanced" && this.lowSamples >= 2) {
          this.applyQuality("low");
        }
      }

      // Animate the sky and ripples while the showroom is visible.
      const tSec = now * 0.001;
      this.skyUniforms.uTime.value = tSec;
      this.textures.poolTex.offset.y = (this.textures.poolTex.offset.y + dtSec * 0.045) % 1;
      this.textures.poolTex.offset.x = Math.sin(now * 0.0005) * 0.02;
      this.textures.poolNormal.offset.y = (this.textures.poolNormal.offset.y - dtSec * 0.03) % 1;
      this.textures.poolNormal.offset.x = (this.textures.poolNormal.offset.x + dtSec * 0.015) % 1;

      // Pulse 3D floor waypoint rings when in walkthrough
      if (this.mode === 3 && this.waypointMeshes.length > 0) {
        const pulse = 1 + Math.sin(now * 0.004) * 0.11;
        for (const wp of this.waypointMeshes) {
          const hovered = wp.roomId === this.hoveredWaypointId;
          const s = hovered ? pulse * 1.24 : pulse;
          wp.ring.scale.set(s, s, 1);
          const ringMat = wp.ring.material;
          if (ringMat instanceof THREE.MeshBasicMaterial) {
            ringMat.color.set(hovered ? "#e7b77f" : "#95693f");
            ringMat.opacity = hovered ? 0.86 : 0.42;
          }
        }
      }

      if (this.mode === 3) {
        this.updateWalkCamera(dtSec);
      } else {
        this.updateOrbitCamera(dtSec);
      }

      if (this.composer && (this.quality === "high" || this.quality === "ultra") && this.renderMode !== "blueprint") {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private lastSize = { width: 0, height: 0 };

  public resize() {
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    if (this.lastSize.width === w && this.lastSize.height === h) return;
    this.lastSize = { width: w, height: h };
    const oldOverviewDistance = this.overviewDistance();
    this.camera.aspect = w / h;
    if (this.mode === 0 && !this.orbitTransition && Math.abs(this.orbit.distance - oldOverviewDistance) < 0.01) {
      this.orbit.distance = this.overviewDistance();
    }
    if (this.mode === 3) this.camera.fov = this.camera.aspect < 1 ? 68 : 59;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
  }

  private disposeAsset(group: THREE.Group) {
    const materials = new Set<THREE.Material>();
    const geometries = new Set<THREE.BufferGeometry>();
    const textures = new Set<THREE.Texture>();
    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      geometries.add(obj.geometry);
      for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(material);
    });
    materials.forEach((material) => {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
      material.dispose();
    });
    geometries.forEach((geometry) => geometry.dispose());
    textures.forEach((texture) => {
      if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close();
      texture.dispose();
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.reflectors.forEach((r) => { r.removeFromParent(); r.dispose(); r.geometry.dispose(); });
    this.reflectors = [];
    this.clearGroup(this.floorPlateGroup);
    this.clearGroup(this.interiorWalkGroup);
    this.clearGroup(this.siteGroup);
    this.clearGroup(this.roofGroup);
    this.towerFloors.forEach((fg) => this.clearGroup(fg));
    this.gltfAssets.forEach((group) => this.disposeAsset(group));
    this.gltfAssets.clear();
    this.n8aoPass?.dispose();
    this.bloomPass?.dispose();
    this.outputPass?.dispose();
    this.smaaPass?.dispose();
    this.composer?.dispose();
    this.unitHighlightMesh.geometry.dispose();
    (this.unitHighlightMesh.material as THREE.Material).dispose();
    this.floorHighlightMesh.geometry.dispose();
    const outline = this.floorHighlightMesh.children[0] as THREE.LineSegments<THREE.BufferGeometry, THREE.Material>;
    outline.geometry.dispose();
    outline.material.dispose();
    if (this.floorHighlightMesh.material instanceof THREE.Material) {
      this.floorHighlightMesh.material.dispose();
    }
    this.skyDome.geometry.dispose();
    if (this.skyDome.material instanceof THREE.Material) {
      this.skyDome.material.dispose();
    }
    this.envRT.dispose();
    this.environments.forEach((texture) => texture.dispose());
    this.surfaceMaps.forEach((texture) => texture.dispose());
    this.sunLight.shadow.dispose();
    this.textures.dispose();
    Object.values(this.mats).forEach((m) => m.dispose());
    this.renderer.dispose();
  }
}
