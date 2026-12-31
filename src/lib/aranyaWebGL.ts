import * as THREE from "three";
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from "three-mesh-bvh";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import { N8AOPostPass } from "n8ao";

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;
import { type RenderMode, type SolarPresetKey } from "@/data/residences";
import { SUN_PRESETS } from "@/lib/aranyaEngine";
import { createPbrTextureSet, type AranyaTextureSet } from "@/lib/aranyaTextures";
import {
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

export type BlockCameraAngle = "aerial" | "podium" | "pool" | "roof" | "reference";
export type InteriorTheme = "oak-sage" | "marble-charcoal" | "coastal-travertine";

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
  | "roundSideTable";

const GLTF_URLS: Record<GlbAssetKey, string> = {
  sofa: "/models/sofa_03/sofa_03_1k.gltf",
  coffeeTable: "/models/coffee_table_round_01/coffee_table_round_01_1k.gltf",
  modernCoffeeTable: "/models/coffee_table_round_01/coffee_table_round_01_1k.gltf",
  diningChair: "/models/dining_chair_02/dining_chair_02_1k.gltf",
  chandelier: "/models/modern_ceiling_lamp_01/modern_ceiling_lamp_01_1k.gltf",
  armchair: "/models/modern_arm_chair_01/modern_arm_chair_01_1k.gltf",
  loungeChair: "/models/modern_arm_chair_01/modern_arm_chair_01_1k.gltf",
  cabinet: "/models/coffee_table_round_01/coffee_table_round_01_1k.gltf",
  throwPillows: "/models/sofa_03/sofa_03_1k.gltf",
  plant: "/models/potted_plant_02/potted_plant_02_1k.gltf",
  plantBushy: "/models/potted_plant_02/potted_plant_02_1k.gltf",
  roundSideTable: "/models/coffee_table_round_01/coffee_table_round_01_1k.gltf",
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
  fromLx: number;
  fromLz: number;
  fromYaw: number;
  fromPitch: number;
  toLx: number;
  toLz: number;
  toYaw: number;
  toPitch: number;
}

const FLOOR_BASE_Y = 5.2;
const FLOOR_HEIGHT = 3.14;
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
  private n8aoPass: N8AOPostPass | null = null;
  private bloomEffect: BloomEffect | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uSkyTop: { value: THREE.Color };
    uSkyMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uCloudTint: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uTime: { value: number };
  };
  private windUniforms = { uTime: { value: 0 } };
  private siteGrassTextures: THREE.Texture[] = [];
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private interiorLights: THREE.PointLight[] = [];

  private dracoLoader: DRACOLoader;
  private environments = new Map<SolarPresetKey, THREE.DataTexture>();
  private loadingEnvironments = new Set<SolarPresetKey>();
  private sunPreset: SolarPresetKey = "noon";
  private glowMaterials: THREE.MeshStandardMaterial[] = [];
  private glbMaterials = new Set<THREE.Material>();
  private glbGeometries = new Set<THREE.BufferGeometry>();
  private groundApronMat: THREE.MeshStandardMaterial | null = null;
  private gltfAssets = new Map<GlbAssetKey, THREE.Group>();
  private interiorTheme: InteriorTheme = "oak-sage";

  private siteGroup = new THREE.Group();
  private towerFloors: THREE.Group[] = [];
  private roofGroup = new THREE.Group();
  private floorPlateGroup = new THREE.Group();
  private interiorWalkGroup = new THREE.Group();
  private floorHighlightMesh: THREE.Mesh;

  private waypointMeshes: { roomId: string; group: THREE.Group; ring: THREE.Mesh }[] = [];
  private interactiveTowerMeshes: THREE.Object3D[] = [];
  private podiumBuildingMeshes: THREE.Object3D[] = [];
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
  private isReferenceView = false;

  private orbit: OrbitState = {
    azimuth: 0.48,
    elevation: 0.16,
    distance: 62,
    target: new THREE.Vector3(0, 23.0, 0),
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
  private disposed = false;
  private lastTelemetryTime = 0;

  public onOrbitChange?: (snap: CameraSnapshot) => void;
  public onWalkTelemetry?: (telemetry: WalkTelemetry) => void;
  public onWaypointClick?: (roomId: string) => void;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#c8dcf2");
    this.scene.fog = new THREE.Fog("#c8dcf2", 130, 320);

    // Physical Image-Based Lighting (IBL) for crisp sky reflections on Low-E glass & water
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 1.25;
    roomEnv.dispose();
    pmrem.dispose();

    const w = canvas.clientWidth || 1200;
    const h = canvas.clientHeight || 800;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.18, 520);

    this.textures = createPbrTextureSet();

    // Volumetric atmospheric cloud dome rendered cleanly behind the Blender tower
    this.skyUniforms = {
      uSkyTop: { value: new THREE.Color("#dbeafe") },
      uSkyMid: { value: new THREE.Color("#edf2fa") },
      uHorizon: { value: new THREE.Color("#f3f6fc") },
      uCloudTint: { value: new THREE.Color("#ffffff") },
      uSunColor: { value: new THREE.Color("#fff5df") },
      uSunDir: { value: new THREE.Vector3(-0.4, 0.5, 0.7).normalize() },
      uTime: { value: 0 },
    };
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(285, 36, 24),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uSkyTop;
          uniform vec3 uSkyMid;
          uniform vec3 uHorizon;
          uniform vec3 uCloudTint;
          uniform vec3 uSunColor;
          uniform vec3 uSunDir;
          uniform float uTime;
          varying vec3 vDir;

          float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }
          float noise2(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                       mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float fbm(vec2 p) {
            float v = 0.0; float a = 0.5;
            mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
            for (int i = 0; i < 4; i++) { v += a * noise2(p); p = m * p * 2.03 + vec2(11.3, 7.1); a *= 0.5; }
            return v;
          }
          void main() {
            vec3 dir = normalize(vDir);
            float h = clamp(dir.y, 0.0, 1.0);
            vec3 sunDir = normalize(uSunDir);
            float sunAmt = max(dot(dir, sunDir), 0.0);
            vec3 col = mix(uHorizon, uSkyMid, smoothstep(0.0, 0.28, h));
            col = mix(col, uSkyTop, smoothstep(0.22, 0.82, h));
            col += uSunColor * (pow(sunAmt, 5.0) * 0.25 + pow(sunAmt, 36.0) * 0.35 + pow(sunAmt, 240.0) * 0.7);
            if (dir.y > 0.06) {
              vec2 uv = dir.xz / (dir.y + 0.18);
              vec2 drift1 = vec2(uTime * 0.0085, uTime * 0.0032);
              vec2 drift2 = vec2(uTime * 0.014, -uTime * 0.004);
              float d = smoothstep(0.45, 0.82, fbm(uv * 0.45 + drift1) * 0.66 + fbm(uv * 1.1 + drift2) * 0.44);
              vec3 cCol = mix(uSkyMid * 0.96, uCloudTint, 0.65) + uSunColor * pow(sunAmt, 3.5) * 0.22;
              col = mix(col, cCol, d * smoothstep(0.06, 0.24, dir.y) * 0.48);
            }
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      })
    );
    this.scene.add(this.skyDome);

    this.mats = {
      stone: new THREE.MeshStandardMaterial({
        map: this.textures.travertineColor,
        bumpMap: this.textures.travertineBump,
        bumpScale: 0.015,
        roughness: 0.78,
        metalness: 0.03,
      }),
      whiteWall: new THREE.MeshStandardMaterial({
        color: "#fdfaf4",
        roughness: 0.72,
        metalness: 0.02,
      }),
      interiorWall: new THREE.MeshStandardMaterial({
        color: "#ece7de",
        bumpMap: this.textures.travertineBump,
        bumpScale: 0.004,
        roughness: 0.8,
        metalness: 0.02,
      }),
      slab: new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.58,
        metalness: 0.04,
      }),
      marble: new THREE.MeshStandardMaterial({
        map: this.textures.marbleColor,
        roughness: 0.16,
        metalness: 0.04,
      }),
      slate: new THREE.MeshStandardMaterial({
        color: "#29353c",
        roughness: 0.34,
        metalness: 0.65,
      }),
      chrome: new THREE.MeshStandardMaterial({
        color: "#e2e8f0",
        roughness: 0.16,
        metalness: 0.92,
      }),
      teak: new THREE.MeshStandardMaterial({
        map: this.textures.teakColor,
        bumpMap: this.textures.teakBump,
        bumpScale: 0.014,
        roughness: 0.52,
        metalness: 0.05,
      }),
      woodLight: new THREE.MeshStandardMaterial({
        map: this.textures.teakColor,
        bumpMap: this.textures.teakBump,
        bumpScale: 0.01,
        color: "#d49a6a",
        roughness: 0.46,
        metalness: 0.04,
      }),
      oakFloor: new THREE.MeshStandardMaterial({
        map: this.textures.oakColor,
        bumpMap: this.textures.oakBump,
        bumpScale: 0.018,
        roughness: 0.36,
        metalness: 0.04,
      }),
      balconyTile: new THREE.MeshStandardMaterial({
        map: this.textures.paverColor,
        bumpMap: this.textures.paverBump,
        bumpScale: 0.018,
        roughness: 0.82,
        metalness: 0.03,
      }),
      grass: new THREE.MeshStandardMaterial({
        map: this.textures.grassColor,
        roughness: 0.92,
        metalness: 0.0,
      }),
      road: new THREE.MeshStandardMaterial({
        color: "#e5ebf3",
        roughness: 0.88,
        metalness: 0.02,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: "#a5d8e6",
        transparent: true,
        opacity: 0.3,
        roughness: 0.05,
        metalness: 0.08,
        reflectivity: 0.94,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.45,
        depthWrite: false,
      }),
      water: new THREE.MeshPhysicalMaterial({
        map: this.textures.poolTex,
        roughness: 0.09,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      }),
      fabricSage: new THREE.MeshStandardMaterial({
        map: this.textures.fabricColor,
        bumpMap: this.textures.fabricBump,
        bumpScale: 0.004,
        color: "#6b887a",
        roughness: 0.9,
        metalness: 0.01,
      }),
      fabricSand: new THREE.MeshStandardMaterial({
        map: this.textures.fabricColor,
        bumpMap: this.textures.fabricBump,
        bumpScale: 0.004,
        color: "#dfd4c3",
        roughness: 0.88,
        metalness: 0.01,
      }),
      linenWhite: new THREE.MeshStandardMaterial({
        map: this.textures.fabricColor,
        bumpMap: this.textures.fabricBump,
        bumpScale: 0.003,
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
        color: "#2563eb",
        emissive: "#1d4ed8",
        emissiveIntensity: 0.35,
        roughness: 0.35,
      }),
      tvScreen: new THREE.MeshStandardMaterial({
        map: this.textures.tvScreenTex,
        emissive: "#ffffff",
        emissiveMap: this.textures.tvScreenTex,
        emissiveIntensity: 0.72,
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
        emissiveIntensity: 1.55,
        roughness: 0.25,
      }),
      mirror: new THREE.MeshStandardMaterial({
        color: "#dce8f5",
        metalness: 0.94,
        roughness: 0.06,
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
        color: "#2563eb",
        transparent: true,
        opacity: 0.48,
      }),
    };

    // Balanced Architectural Studio Sunlight Rig
    this.hemiLight = new THREE.HemisphereLight("#e8f2ff", "#5c6d56", 0.56);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight("#fffbf2", 2.15);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 260;
    const d = 105;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d + 24;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.032;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight("#dbeafe", 0.28);
    this.fillLight.position.set(-45, 32, -40);
    this.scene.add(this.fillLight);

    // Highlight ring for hovered/selected floor in Full Block mode
    const ringGeo = new THREE.BoxGeometry(25.95, 0.30, 18.35);
    const ringMat = new THREE.MeshBasicMaterial({
      color: "#2563eb",
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.floorHighlightMesh = new THREE.Mesh(ringGeo, ringMat);
    const ringWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(ringGeo),
      new THREE.LineBasicMaterial({ color: "#06b6d4" })
    );
    this.floorHighlightMesh.add(ringWire);
    this.scene.add(this.floorHighlightMesh);

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath("/draco/");

    // Pre-allocate clickable floor containers & load architectural Blender GLB model
    for (let i = 1; i <= 12; i++) {
      const fg = new THREE.Group();
      fg.userData.floor = i;
      this.towerFloors.push(fg);
      this.scene.add(fg);
    }

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const texLoader = new THREE.TextureLoader();
    const prepGroundTex = (url: string, isSRGB: boolean) => {
      const t = texLoader.load(url);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(92, 92);
      t.anisotropy = maxAniso;
      if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
      this.siteGrassTextures.push(t);
      return t;
    };
    const gDiff = prepGroundTex("/grass_ground_diff.jpg", true);
    const gNor = prepGroundTex("/grass_ground_nor_gl.jpg", false);
    const gArm = prepGroundTex("/grass_ground_arm.jpg", false);

    this.groundApronMat = new THREE.MeshStandardMaterial({
      color: "#88a46e",
      map: gDiff,
      normalMap: gNor,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: gArm,
      aoMap: gArm,
      aoMapIntensity: 0.78,
      roughness: 0.96,
      metalness: 0.0,
    });
    const apronGeo = new THREE.CircleGeometry(420, 64);
    if (apronGeo.attributes.uv) {
      apronGeo.setAttribute("uv1", apronGeo.attributes.uv);
    }
    const apron = new THREE.Mesh(apronGeo, this.groundApronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.35;
    apron.receiveShadow = true;
    this.siteGroup.add(apron);

    this.scene.add(this.siteGroup);
    this.scene.add(this.roofGroup);
    this.scene.add(this.floorPlateGroup);
    this.scene.add(this.interiorWalkGroup);

    this.loadBlenderBuilding("/models/aranya_building.glb");
    this.loadInstancedGrassMeadow();
    this.rebuildActiveFloorGeometry();
    this.setSunPreset("noon");
    this.setupPostProcessing(w, h);
    this.preloadGltfFurniture();
    this.updateOrbitCamera(0);
    this.resize();
    this.startLoop();
  }

  private setupPostProcessing(w: number, h: number) {
    try {
      this.renderer.toneMapping = THREE.NoToneMapping;
      const composer = new EffectComposer(this.renderer, {
        frameBufferType: THREE.HalfFloatType,
        multisampling: 0,
      });

      const renderPass = new RenderPass(this.scene, this.camera);
      const n8ao = new N8AOPostPass(this.scene, this.camera, w, h);
      n8ao.configuration.aoSamples = 10;
      n8ao.configuration.denoiseSamples = 6;
      n8ao.configuration.aoRadius = 1.25;
      n8ao.configuration.distanceFalloff = 1.0;
      n8ao.configuration.intensity = 1.85;
      n8ao.configuration.gammaCorrection = false;
      n8ao.configuration.halfRes = true;

      const bloomEffect = new BloomEffect({
        luminanceThreshold: 1.45,
        luminanceSmoothing: 0.35,
        intensity: 0.14,
        mipmapBlur: true,
      });
      const toneMappingEffect = new ToneMappingEffect({
        mode: ToneMappingMode.AGX,
      });
      const smaaEffect = new SMAAEffect({ preset: SMAAPreset.MEDIUM });

      const mainPass = new EffectPass(this.camera, bloomEffect, toneMappingEffect);
      const aaPass = new EffectPass(this.camera, smaaEffect);

      composer.addPass(renderPass);
      composer.addPass(n8ao);
      composer.addPass(mainPass);
      composer.addPass(aaPass);

      this.composer = composer;
      this.n8aoPass = n8ao;
      this.bloomEffect = bloomEffect;
    } catch {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.composer = null;
      this.n8aoPass = null;
      this.bloomEffect = null;
    }
  }

  private preloadGltfFurniture() {
    const loader = new GLTFLoader();
    const entries = Object.entries(GLTF_URLS) as [GlbAssetKey, string][];
    Promise.allSettled(
      entries.map(
        ([key, url]) =>
          new Promise<void>((resolve) => {
            loader.load(
              url,
              (gltf) => {
                if (this.disposed) return resolve();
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
      if (!this.disposed && this.mode > 0) {
        this.rebuildActiveFloorGeometry();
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
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#78624d", roughness: 0.9 });
    const frondMat = new THREE.MeshStandardMaterial({ color: "#5c864b", roughness: 0.72, side: THREE.DoubleSide });
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    const lean = ((seedVal % 3) - 1) * 0.06;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, height, 8), trunkMat);
    trunk.position.y = height * 0.5;
    trunk.rotation.z = lean;
    trunk.castShadow = true;
    g.add(trunk);

    const crownTop = new THREE.Group();
    crownTop.position.set(-Math.sin(lean) * height * 0.5, height * 0.98, 0);
    for (let f = 0; f < 7; f++) {
      const ang = (f / 7) * Math.PI * 2 + seedVal;
      const frond = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, height * 0.48), frondMat);
      frond.position.set(Math.sin(ang) * height * 0.22, -0.1, Math.cos(ang) * height * 0.22);
      frond.rotation.y = ang;
      frond.rotation.x = 0.34;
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
    this.addRoundedBox(g, 0, 0.14, 0, 1.85, 0.62, 4.35, body, 0.14);
    this.addRoundedBox(g, 0, 0.72, -0.18, 1.56, 0.54, 2.15, cabinGlass, 0.16);
    for (const wx of [-0.88, 0.88]) {
      for (const wz of [-1.35, 1.35]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16), this.mats.slate);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.32, wz);
        wheel.castShadow = true;
        g.add(wheel);
      }
    }
    parent.add(g);
  }

  private addTree(parent: THREE.Object3D, x: number, yBase: number, z: number, height: number, seedVal: number) {
    const treeMat = new THREE.MeshStandardMaterial({
      color: seedVal % 2 === 0 ? "#557a46" : "#6c8f53",
      roughness: 0.9,
    });
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#6b5540", roughness: 0.92 });
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, height * 0.52, 6), trunkMat);
    trunk.position.y = height * 0.26;
    trunk.castShadow = true;
    g.add(trunk);

    const offsets = [
      [0, height * 0.68, 0, height * 0.27],
      [height * 0.13, height * 0.58, height * 0.08, height * 0.21],
      [-height * 0.12, height * 0.6, -height * 0.09, height * 0.2],
    ];
    for (const [ox, oy, oz, r] of offsets) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), treeMat);
      crown.position.set(ox, oy, oz);
      crown.scale.y = 1.15;
      crown.castShadow = true;
      crown.receiveShadow = true;
      g.add(crown);
    }
    parent.add(g);
  }

  private applyActiveSkybox(preset: SolarPresetKey, envTex?: THREE.DataTexture) {
    if (this.renderMode === "blueprint") {
      this.scene.background = new THREE.Color("#f3f6fc");
      this.scene.backgroundBlurriness = 0;
      this.scene.backgroundIntensity = 1;
      this.skyDome.visible = false;
      return;
    }
    const tex = envTex ?? this.environments.get(preset);
    if (tex) {
      this.scene.environment = tex;
      this.scene.environmentIntensity = preset === "dusk" ? 0.55 : preset === "golden" ? 1.15 : 1.35;
      this.scene.background = tex;
      this.scene.backgroundBlurriness = 0.005;
      this.scene.backgroundIntensity = preset === "dusk" ? 0.72 : preset === "golden" ? 1.05 : 1.02;
      if ("environmentRotation" in this.scene && "backgroundRotation" in this.scene) {
        const yaw = preset === "noon" ? 0.35 : 0.0;
        this.scene.environmentRotation.y = yaw;
        this.scene.backgroundRotation.y = yaw;
      }
      this.skyDome.visible = false;
    } else {
      this.skyDome.visible = true;
    }
  }

  private loadEnvironment(preset: SolarPresetKey) {
    if (this.environments.has(preset) || this.loadingEnvironments.has(preset)) return;
    this.loadingEnvironments.add(preset);
    const hdrMap: Record<SolarPresetKey, string> = {
      morning: "/aranya-morning.hdr",
      noon: "/aranya-daylight.hdr",
      golden: "/aranya-golden.hdr",
      dusk: "/aranya-night.hdr",
    };
    new HDRLoader().load(hdrMap[preset], (texture) => {
      if (this.disposed) {
        texture.dispose();
        return;
      }
      texture.mapping = THREE.EquirectangularReflectionMapping;
      this.environments.set(preset, texture);
      if (this.sunPreset === preset) {
        this.applyActiveSkybox(preset, texture);
      }
    });
  }

  private loadInstancedGrassMeadow() {
    const loader = new GLTFLoader();
    loader.load(
      "/models/grass_medium_01/grass_medium_01_1k.gltf",
      (gltf) => {
        if (this.disposed) return;
        const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        const variants: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[] = [];
        const picked = new Set<string>();
        const targetNames = [
          "grass_medium_01_small_a_LOD0",
          "grass_medium_01_mid_a_LOD0",
          "grass_medium_01_large_a_LOD0",
        ];

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || picked.has(obj.name)) return;
          if (!targetNames.includes(obj.name)) return;
          const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (!(srcMat instanceof THREE.MeshStandardMaterial)) return;
          picked.add(obj.name);

          const mat = srcMat.clone();
          mat.side = THREE.DoubleSide;
          mat.alphaTest = 0.35;
          mat.roughness = 0.78;
          mat.envMapIntensity = 0.85;
          for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap]) {
            if (tex) {
              tex.anisotropy = maxAniso;
              tex.needsUpdate = true;
            }
          }
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uWindTime = this.windUniforms.uTime;
            shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`.replace(
              "#include <begin_vertex>",
              `
              #include <begin_vertex>
              float gSway = smoothstep(0.03, 0.32, position.y);
              #ifdef USE_INSTANCING
                vec4 gWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
              #else
                vec4 gWp = modelMatrix * vec4(transformed, 1.0);
              #endif
              float gPhase = gWp.x * 0.55 + gWp.z * 0.48;
              float gGust = sin(uWindTime * 1.9 + gPhase) * 0.042 + cos(uWindTime * 2.8 + gPhase * 1.4) * 0.018;
              transformed.x += gGust * gSway;
              transformed.z += cos(uWindTime * 1.55 + gPhase * 1.2) * 0.026 * gSway;
              `
            );
          };
          mat.customProgramCacheKey = () => "aranya_instanced_grass_wind";
          mat.needsUpdate = true;

          const geo = obj.geometry.clone();
          this.glbGeometries.add(geo);
          this.glbMaterials.add(mat);
          variants.push({ geo, mat });
        });

        if (variants.length === 0) return;

        // Seeded deterministic PRNG for dense, natural Poly Haven grass distribution
        let seed = 918273;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const isExcluded = (x: number, z: number) => {
          if (Math.abs(x) < 22.5 && Math.abs(z) < 17.5) return true; // Site plinth footprint
          if (Math.abs(x) < 58 && z > 10.5 && z < 42.0) return true; // Compound fence, sidewalk, curb & front asphalt boulevard
          if (x > 26.8 && x < 35.4) return true; // East side street & curbs
          const dx = x;
          const dz = z - 16.8;
          if (dx * dx + dz * dz < 18.0 * 18.0) return true; // Entry porte-cochère apron
          return false;
        };

        const perVariant = 1650;
        const dummy = new THREE.Object3D();
        for (const v of variants) {
          const imesh = new THREE.InstancedMesh(v.geo, v.mat, perVariant);
          imesh.castShadow = false;
          imesh.receiveShadow = true;
          let placed = 0;
          let tries = 0;
          while (placed < perVariant && tries < perVariant * 8) {
            tries++;
            const angle = rand() * Math.PI * 2;
            const radius = 16.5 + Math.pow(rand(), 0.78) * 44;
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;
            if (isExcluded(x, z)) continue;
            const sc = 1.85 + rand() * 1.45;
            dummy.position.set(x, -0.35, z);
            dummy.rotation.set(0, rand() * Math.PI * 2, 0);
            dummy.scale.set(sc, sc * (0.85 + rand() * 0.45), sc);
            dummy.updateMatrix();
            imesh.setMatrixAt(placed, dummy.matrix);
            placed++;
          }
          imesh.count = placed;
          imesh.instanceMatrix.needsUpdate = true;
          this.siteGroup.add(imesh);
        }
      },
      undefined,
      () => {}
    );
  }

  private loadBlenderBuilding(url: string) {
    const loader = new GLTFLoader();
    loader.setDRACOLoader(this.dracoLoader);
    loader.load(url, (gltf) => {
      if (this.disposed) {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m?.dispose());
          }
        });
        return;
      }

      const root = gltf.scene;
      root.updateMatrixWorld(true);

      const siteNode = root.getObjectByName("Site_Podium_Group");
      const roofNode = root.getObjectByName("Roof_Penthouse_Group");
      const floorNodes: { idx: number; node: THREE.Object3D }[] = [];
      for (let i = 1; i <= 12; i++) {
        const name = `Floor_${String(i).padStart(2, "0")}`;
        const node = root.getObjectByName(name);
        if (node) floorNodes.push({ idx: i, node });
      }

      const configureSubtree = (node: THREE.Object3D, floorIdx?: number) => {
        node.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          if (obj.geometry) {
            this.glbGeometries.add(obj.geometry);
            obj.geometry.computeBoundsTree?.();
          }

          const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          let isGlassOrWater = false;
          let isGlow = false;

          for (const mat of mats) {
            if (!(mat instanceof THREE.Material)) continue;
            this.glbMaterials.add(mat);
            const mName = mat.name || "";

            if (mat instanceof THREE.MeshStandardMaterial) {
              for (const tex of [
                mat.map,
                mat.normalMap,
                mat.roughnessMap,
                mat.metalnessMap,
                mat.aoMap,
                mat.emissiveMap,
              ]) {
                if (tex) {
                  tex.anisotropy = maxAniso;
                  tex.needsUpdate = true;
                }
              }
            }

            if (mName.includes("Water") && mat instanceof THREE.MeshStandardMaterial) {
              isGlassOrWater = true;
              mat.transparent = true;
              mat.depthWrite = false;
              mat.color.set("#0d94b8");
              mat.roughness = 0.08;
              mat.metalness = 0.14;
              mat.opacity = 0.86;
              mat.envMapIntensity = 2.05;
              mat.normalMap = this.textures.poolTex;
              mat.normalScale.set(0.55, 0.55);
              mat.bumpMap = this.textures.poolTex;
              mat.bumpScale = 0.04;
              mat.needsUpdate = true;
            } else if (mName.includes("Glass") || mName.includes("window_glass")) {
              isGlassOrWater = true;
              const isDoor = mName.includes("Glass_Door") || mName.includes("LowE_CurtainGlass");
              const isLobby = mName.includes("Glass_Lobby");
              if (mat instanceof THREE.MeshStandardMaterial) {
                const phys = new THREE.MeshPhysicalMaterial({
                  name: mat.name,
                  color: isDoor ? "#141b22" : isLobby ? "#1e262b" : "#6b91a8",
                  roughness: isDoor ? 0.045 : 0.035,
                  metalness: isDoor ? 0.14 : isLobby ? 0.10 : 0.08,
                  clearcoat: 1.0,
                  clearcoatRoughness: 0.025,
                  ior: 1.52,
                  reflectivity: 0.85,
                  envMapIntensity: isDoor ? 1.35 : isLobby ? 1.20 : 1.28,
                  transparent: true,
                  opacity: isDoor ? 0.56 : isLobby ? 0.30 : 0.28,
                  depthWrite: false,
                });
                obj.material = phys;
                this.glbMaterials.add(phys);
              }
            }

            if ((mName.includes("Glow") || mName.includes("bulb") || mName.includes("Warm_Light")) && mat instanceof THREE.MeshStandardMaterial) {
              isGlow = true;
              if (!this.glowMaterials.includes(mat)) {
                this.glowMaterials.push(mat);
              }
            }

            const lowName = mName.toLowerCase();
            if (
              (lowName.includes("palm") || lowName.includes("shrub") || lowName.includes("fern")) &&
              !mat.userData.windPatched
            ) {
              mat.userData.windPatched = true;
              const isPalm = lowName.includes("palm");
              mat.onBeforeCompile = (shader) => {
                shader.uniforms.uWindTime = this.windUniforms.uTime;
                shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`.replace(
                  "#include <begin_vertex>",
                  `
                  #include <begin_vertex>
                  float swayMask = smoothstep(${isPalm ? "1.1" : "0.18"}, ${isPalm ? "4.6" : "1.1"}, position.y);
                  vec4 wp = modelMatrix * vec4(transformed, 1.0);
                  float phase = wp.x * 0.45 + wp.z * 0.38;
                  float gust = sin(uWindTime * 1.45 + phase) * 0.045 + cos(uWindTime * 2.2 + phase * 1.7) * 0.018;
                  transformed.x += gust * swayMask * ${isPalm ? "1.8" : "0.9"};
                  transformed.z += cos(uWindTime * 1.25 + phase * 1.1) * 0.028 * swayMask;
                  `
                );
              };
              mat.customProgramCacheKey = () => (isPalm ? "aranya_wind_palm" : "aranya_wind_foliage");
              mat.needsUpdate = true;
            }
          }

          obj.castShadow = !isGlassOrWater && !isGlow;
          obj.receiveShadow = !isGlow;

          if (floorIdx !== undefined) {
            obj.userData.floor = floorIdx;
            if (!isGlassOrWater && !isGlow) {
              this.interactiveTowerMeshes.push(obj);
            }
            if (
              obj.geometry &&
              (obj.name.endsWith("_Slab") || obj.name.endsWith("_Core"))
            ) {
              const edges = new THREE.LineSegments(
                new THREE.EdgesGeometry(obj.geometry),
                this.mats.cadEdge
              );
              edges.visible = this.renderMode === "blueprint";
              obj.add(edges);
              this.staticWireframeLines.push(edges);
            }
          } else {
            if (
              obj.name.startsWith("Podium_") ||
              obj.name.startsWith("Porte_") ||
              obj.name.startsWith("Lobby_") ||
              obj.name.startsWith("Left_") ||
              obj.name.startsWith("Right_") ||
              obj.name === "Site_Plinth" ||
              obj.name === "Site_Deck"
            ) {
              this.podiumBuildingMeshes.push(obj);
            }
            if (
              obj.geometry &&
              (obj.name === "Site_Plinth" || obj.name === "Roof_Main_Slab")
            ) {
              const edges = new THREE.LineSegments(
                new THREE.EdgesGeometry(obj.geometry),
                this.mats.cadEdge
              );
              edges.visible = this.renderMode === "blueprint";
              obj.add(edges);
              this.staticWireframeLines.push(edges);
            }
          }
        });
      };

      if (siteNode) {
        this.siteGroup.attach(siteNode);
        configureSubtree(siteNode);
        this.createPerimeterCanopyBelt(siteNode);
      }
      if (roofNode) {
        this.roofGroup.attach(roofNode);
        configureSubtree(roofNode);
      }
      for (const { idx, node } of floorNodes) {
        const fg = this.towerFloors[idx - 1];
        if (fg) {
          fg.attach(node);
          configureSubtree(node, idx);
        }
      }

      this.syncVisibility();
      this.setSunPreset(this.sunPreset);
      this.renderer.shadowMap.needsUpdate = true;
    });
  }

  private createPerimeterCanopyBelt(siteNode: THREE.Object3D) {
    const shrubSrc = siteNode.getObjectByName("Shrub_0");
    let canopyGeo: THREE.BufferGeometry;
    let srcMat: THREE.Material;

    if (shrubSrc instanceof THREE.Mesh && shrubSrc.geometry) {
      const rawGeo = shrubSrc.geometry;
      rawGeo.computeBoundingBox();
      const bb = rawGeo.boundingBox ?? new THREE.Box3();
      const sizeY = Math.max(0.2, bb.max.y - bb.min.y);
      const center = new THREE.Vector3();
      bb.getCenter(center);

      canopyGeo = rawGeo.clone();
      canopyGeo.translate(-center.x, -bb.min.y, -center.z);
      canopyGeo.scale(1 / sizeY, 1 / sizeY, 1 / sizeY);
      const m = Array.isArray(shrubSrc.material) ? shrubSrc.material[0] : shrubSrc.material;
      srcMat = m instanceof THREE.Material ? m : new THREE.MeshStandardMaterial({ color: "#3b592c", roughness: 0.85 });
    } else {
      // Feathered multi-plane botanical leaf-spray crown (eliminates faceted dodecahedron blobs!)
      const leafCanvas = document.createElement("canvas");
      leafCanvas.width = 256;
      leafCanvas.height = 256;
      const ctx = leafCanvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 256, 256);
        let lSeed = 7731;
        const lRand = () => {
          lSeed = (lSeed * 1664525 + 1013904223) >>> 0;
          return lSeed / 4294967296;
        };
        const greens = ["#243d18", "#2f4e20", "#3a5c27", "#486b31", "#577a3c"];
        for (let k = 0; k < 210; k++) {
          const ang = lRand() * Math.PI * 2;
          const dist = Math.pow(lRand(), 0.6) * 102;
          const cx = 128 + Math.cos(ang) * dist;
          const cy = 132 + Math.sin(ang) * dist * 0.88 - 8;
          const rx = 10 + lRand() * 14;
          const ry = 5 + lRand() * 7;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(lRand() * Math.PI);
          ctx.fillStyle = greens[k % greens.length];
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      const leafTex = new THREE.CanvasTexture(leafCanvas);
      leafTex.colorSpace = THREE.SRGBColorSpace;
      this.siteGrassTextures.push(leafTex);

      // Combine 5 intersecting angled cards into a dense 3D leafy crown mesh
      const cardPositions: number[] = [];
      const cardNormals: number[] = [];
      const cardUvs: number[] = [];
      const cardIndices: number[] = [];
      let vOffset = 0;
      const addCard = (ry: number, tilt: number, sx: number, sy: number, py: number) => {
        const g = new THREE.PlaneGeometry(sx, sy);
        g.rotateX(tilt);
        g.rotateY(ry);
        g.translate(0, py, 0);
        const p = g.attributes.position;
        const n = g.attributes.normal;
        const u = g.attributes.uv;
        const idx = g.index!;
        for (let i = 0; i < p.count; i++) {
          cardPositions.push(p.getX(i), p.getY(i), p.getZ(i));
          cardNormals.push(n.getX(i), n.getY(i), n.getZ(i));
          cardUvs.push(u.getX(i), u.getY(i));
        }
        for (let i = 0; i < idx.count; i++) {
          cardIndices.push(idx.getX(i) + vOffset);
        }
        vOffset += p.count;
        g.dispose();
      };
      addCard(0, 0.12, 1.15, 0.98, 0.48);
      addCard(Math.PI / 3, -0.1, 1.15, 0.98, 0.48);
      addCard((2 * Math.PI) / 3, 0.08, 1.15, 0.98, 0.48);
      addCard(Math.PI / 6, Math.PI / 3, 1.05, 0.92, 0.56);
      addCard(-Math.PI / 6, -Math.PI / 3, 1.05, 0.92, 0.56);

      canopyGeo = new THREE.BufferGeometry();
      canopyGeo.setAttribute("position", new THREE.Float32BufferAttribute(cardPositions, 3));
      canopyGeo.setAttribute("normal", new THREE.Float32BufferAttribute(cardNormals, 3));
      canopyGeo.setAttribute("uv", new THREE.Float32BufferAttribute(cardUvs, 2));
      canopyGeo.setIndex(cardIndices);

      srcMat = new THREE.MeshStandardMaterial({
        map: leafTex,
        alphaTest: 0.4,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.0,
      });
      this.glbMaterials.add(srcMat);
    }
    this.glbGeometries.add(canopyGeo);

    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.30, 1.0, 7);
    trunkGeo.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: "#4a3b2c",
      roughness: 0.92,
      metalness: 0.0,
    });
    this.glbGeometries.add(trunkGeo);
    this.glbMaterials.add(trunkMat);

    // Seeded deterministic PRNG for dense flanking, rear & distant coastal tree belt (keeps immediate front compound/camera clear!)
    let seed = 442917;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const isBlocked = (x: number, z: number) => {
      if (Math.abs(x) < 16.0 && Math.abs(z) < 16.0) return true; // Main Aranya tower footprint
      if (z > 10.5 && z < 98.0 && Math.abs(x) < 54) return true; // Keep compound fence frontage, sidewalk, street & portrait camera clear!
      if (x > 26.5 && x < 36.8 && z > 0 && z < 98) return true;
      return false;
    };

    const treeCount = 320;
    const bushCount = 280;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const treeCrowns = new THREE.InstancedMesh(canopyGeo, srcMat, treeCount);
    const bushes = new THREE.InstancedMesh(canopyGeo, srcMat, bushCount);
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    treeCrowns.castShadow = true;
    treeCrowns.receiveShadow = true;
    bushes.castShadow = false;
    bushes.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let tPlaced = 0;
    let tries = 0;
    while (tPlaced < treeCount && tries < treeCount * 12) {
      tries++;
      const angle = rand() * Math.PI * 2;
      const r = 28 + Math.pow(rand(), 0.72) * 145;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      if (isBlocked(x, z)) continue;

      const totalH = 6.2 + rand() * 5.8;
      const trunkH = totalH * 0.42;
      const crownW = totalH * (0.76 + rand() * 0.28);

      dummy.position.set(x, -0.35, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(1, trunkH, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(tPlaced, dummy.matrix);

      dummy.position.set(x, -0.35 + trunkH * 0.74, z);
      dummy.scale.set(crownW, totalH * 0.76, crownW);
      dummy.updateMatrix();
      treeCrowns.setMatrixAt(tPlaced, dummy.matrix);
      tPlaced++;
    }
    trunks.count = tPlaced;
    treeCrowns.count = tPlaced;
    trunks.instanceMatrix.needsUpdate = true;
    treeCrowns.instanceMatrix.needsUpdate = true;

    let bPlaced = 0;
    tries = 0;
    while (bPlaced < bushCount && tries < bushCount * 12) {
      tries++;
      const angle = rand() * Math.PI * 2;
      const r = 24 + Math.pow(rand(), 0.75) * 115;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      if (isBlocked(x, z)) continue;

      const h = 1.6 + rand() * 2.2;
      dummy.position.set(x, -0.35, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(h * 1.4, h, h * 1.4);
      dummy.updateMatrix();
      bushes.setMatrixAt(bPlaced, dummy.matrix);
      bPlaced++;
    }
    bushes.count = bPlaced;
    bushes.instanceMatrix.needsUpdate = true;

    this.siteGroup.add(trunks);
    this.siteGroup.add(treeCrowns);
    this.siteGroup.add(bushes);

    // Subtle distant low-rise coastal residential skyline past the tree canopy (far enough not to crowd portrait or cutaway!)
    const ctxMat = new THREE.MeshStandardMaterial({ color: "#ddd9ce", roughness: 0.9, metalness: 0.0 });
    const ctxWinMat = new THREE.MeshStandardMaterial({ color: "#3d474d", roughness: 0.35, metalness: 0.1 });
    this.glbMaterials.add(ctxMat);
    this.glbMaterials.add(ctxWinMat);

    for (const [bx, bz, bw, bh, bd] of [
      [-64, -36, 15.0, 14.5, 10.0],
      [62, -32, 14.0, 13.0, 9.5],
      [-56, 118, 16.0, 15.5, 10.5],
      [48, 126, 15.0, 14.0, 10.0],
    ]) {
      const geo = new THREE.BoxGeometry(bw, bh, bd);
      this.glbGeometries.add(geo);
      const bldg = new THREE.Mesh(geo, ctxMat);
      bldg.position.set(bx, bh * 0.5 - 0.35, bz);
      bldg.receiveShadow = true;
      for (let fl = 2.4; fl < bh - 1.5; fl += 3.0) {
        const wGeo = new THREE.BoxGeometry(bw + 0.12, 1.05, bd * 0.72);
        this.glbGeometries.add(wGeo);
        const wm = new THREE.Mesh(wGeo, ctxWinMat);
        wm.position.set(0, fl - bh * 0.5, 0);
        bldg.add(wm);
      }
      this.siteGroup.add(bldg);
    }
  }

  private clearGroup(group: THREE.Group) {
    const sharedMats = new Set<THREE.Material>(Object.values(this.mats));
    group.traverse((obj) => {
      if (obj.userData.sharedAsset) return;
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
      B(3.29, 0.42, 3.2, 0.44, 1.55, 0.75, this.mats.teak); // upper wall cabinets
      B(3.29, 0.44, 3.0, 0.05, 1.52, 0.03, this.mats.warmGlow, { castShadow: false }); // under-cabinet LED glow
    }

    // Common bath vanity
    B(6.54, 2.14, 2.86, 3.9, 0.06, 0.02, this.mats.balconyTile, { castShadow: false });
    B(6.54, 0.72, 2.52, 0.96, 0.08, 0.44, this.mats.marble);
    B(5.62, 2.06, 0.75, 0.96, 0.08, 0.68, this.mats.slab);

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

    // Real CC0 sculpted throw pillows along the sofa backrest
    if (styledInterior) {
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

    // Modern square oak & black-frame coffee table (or round fallback) + art books
    const placedModernCoffee = this.placeGltfAsset(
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

      // Floating walnut wall shelf above TV + decorative vases (placed cleanly on wall in Walk Inside)
      if (fullHeight) {
        B(7.8, 6.65, 0.24, 1.48, 2.02, 0.06, this.mats.teak);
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
      B(6.18, 1.85, 0.04, 1.28, 0.08, 2.15, this.mats.glass, { castShadow: false });
      B(5.32, 2.05, 0.24, 0.24, 2.15, 0.04, this.mats.chrome);
      B(6.54, 0.25, 1.56, 0.04, 1.09, 0.98, this.mats.warmGlow, { castShadow: false });
      B(6.54, 0.28, 1.46, 0.02, 1.13, 0.88, this.mats.mirror, { castShadow: false });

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
            color: "#2563eb",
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
            color: "#38bdf8",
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

    // Highlight active/hovered floor ring in Full Block mode (hidden in clean reference/capture framing)
    if (isFullBlock && !this.isReferenceView) {
      const targetFloor = this.hoverFloor || this.activeFloor;
      this.floorHighlightMesh.visible = true;
      this.floorHighlightMesh.position.y =
        FLOOR_BASE_Y + (targetFloor - 1) * FLOOR_HEIGHT + 0.16;
    } else {
      this.floorHighlightMesh.visible = false;
    }
  }

  public setSunPreset(preset: SolarPresetKey) {
    this.sunPreset = preset;
    this.loadEnvironment(preset);
    const p = SUN_PRESETS[preset];
    const radius = 64;
    const x = -Math.sin(p.a) * Math.cos(p.e) * radius;
    const y = Math.max(12, Math.sin(p.e) * radius);
    const z = Math.cos(p.a) * Math.cos(p.e) * radius;
    this.sunLight.position.set(x, y, z);

    const tint = new THREE.Color(p.tint[0], p.tint[1], p.tint[2]);
    this.sunLight.color.copy(tint);
    this.sunLight.intensity = preset === "dusk" ? 0.65 : preset === "golden" ? 2.35 : preset === "morning" ? 1.95 : 2.15;
    this.hemiLight.intensity = preset === "dusk" ? 0.28 : preset === "golden" ? 0.46 : 0.56;
    this.fillLight.intensity = 0.28;
    this.renderer.toneMappingExposure = preset === "dusk" ? 0.92 : preset === "golden" ? 1.06 : 1.03;

    const palette: Record<SolarPresetKey, { top: string; mid: string; horizon: string; cloud: string; sun: string; ground: string }> = {
      morning: { top: "#5389c9", mid: "#a7c6e4", horizon: "#dce8f5", cloud: "#ffffff", sun: "#ffdfb4", ground: "#8da678" },
      noon: { top: "#3d7ec7", mid: "#9ec4ea", horizon: "#c8dcf2", cloud: "#ffffff", sun: "#fff5df", ground: "#8ba672" },
      golden: { top: "#384862", mid: "#997663", horizon: "#e2a86b", cloud: "#ffd6a0", sun: "#ffbe73", ground: "#948464" },
      dusk: { top: "#0c1324", mid: "#1d263d", horizon: "#1c263b", cloud: "#3b455f", sun: "#96b0f0", ground: "#3d4a44" },
    };
    const pal = palette[preset];
    this.scene.background = new THREE.Color(pal.horizon);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(pal.horizon);
    }
    this.skyUniforms.uSkyTop.value.set(pal.top);
    this.skyUniforms.uSkyMid.value.set(pal.mid);
    this.skyUniforms.uHorizon.value.set(pal.horizon);
    this.skyUniforms.uCloudTint.value.set(pal.cloud);
    this.skyUniforms.uSunColor.value.set(pal.sun);
    this.skyUniforms.uSunDir.value.set(x, y, z).normalize();
    if (this.groundApronMat) {
      this.groundApronMat.color.set(pal.ground);
    }
    if (this.bloomEffect) {
      this.bloomEffect.intensity = preset === "dusk" ? 0.22 : preset === "golden" ? 0.16 : 0.12;
    }

    this.applyActiveSkybox(preset);

    const facadeGlowBoost = preset === "dusk" ? 2.6 : preset === "golden" ? 1.85 : preset === "morning" ? 0.70 : 0.45;
    this.glowMaterials.forEach((m) => {
      m.emissiveIntensity = facadeGlowBoost;
    });

    // Boost warm indoor lights at Dusk / Golden hour
    const indoorBoost = preset === "dusk" ? 1.7 : preset === "golden" ? 1.35 : 0.9;
    this.interiorLights.forEach((l) => {
      l.intensity = indoorBoost;
    });
    this.renderer.shadowMap.needsUpdate = true;
  }

  public setInteriorTheme(theme: InteriorTheme) {
    this.interiorTheme = theme;
    if (theme === "oak-sage") {
      this.mats.oakFloor.map = this.textures.oakColor;
      this.mats.oakFloor.bumpMap = this.textures.oakBump;
      this.mats.oakFloor.roughness = 0.36;
      this.mats.interiorWall.color.set(this.renderMode === "blueprint" ? "#f4f8ff" : "#ece3d4");
      this.mats.teak.color.set("#ffffff");
      this.mats.fabricSage.color.set("#6b887a");
    } else if (theme === "marble-charcoal") {
      this.mats.oakFloor.map = this.textures.marbleColor;
      this.mats.oakFloor.bumpMap = null;
      this.mats.oakFloor.roughness = 0.16;
      this.mats.interiorWall.color.set(this.renderMode === "blueprint" ? "#f4f8ff" : "#f1f4f8");
      this.mats.teak.color.set("#4a4542");
      this.mats.fabricSage.color.set("#4f5d6b");
    } else {
      this.mats.oakFloor.map = this.textures.travertineColor;
      this.mats.oakFloor.bumpMap = this.textures.travertineBump;
      this.mats.oakFloor.roughness = 0.62;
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
    this.applyActiveSkybox(this.sunPreset);
    this.setInteriorTheme(this.interiorTheme);
  }

  public setHoveredWaypoint(roomId: string | null) {
    this.hoveredWaypointId = roomId;
  }

  public focusBlockAngle(angle: BlockCameraAngle, immediate = false) {
    if (this.mode !== 0) return;
    this.isReferenceView = angle === "reference";
    this.camera.fov = this.isReferenceView ? 42.06 : 42;
    this.camera.updateProjectionMatrix();
    this.syncVisibility();

    const mobile = typeof window !== "undefined" && window.innerWidth < 1024;
    const presets: Record<
      BlockCameraAngle,
      { az: number; el: number; dist: number; target: THREE.Vector3 }
    > = {
      aerial: {
        az: 0.36,
        el: 0.10,
        dist: mobile ? 90 : 75,
        target: new THREE.Vector3(0, mobile ? 20.5 : 22.0, 0),
      },
      podium: {
        az: 0.24,
        el: 0.12,
        dist: mobile ? 36 : 29,
        target: new THREE.Vector3(-1.2, 3.2, 12.5),
      },
      pool: {
        az: 1.48,
        el: 0.28,
        dist: mobile ? 34 : 26,
        target: new THREE.Vector3(14.5, 1.8, 2.0),
      },
      roof: {
        az: -0.62,
        el: 0.42,
        dist: mobile ? 36 : 29,
        target: new THREE.Vector3(0, FLOOR_BASE_Y + 12 * FLOOR_HEIGHT + 1.5, 0),
      },
      reference: {
        az: 0.195,
        el: 0.0,
        dist: 84.5,
        target: new THREE.Vector3(0.45, 13.8, 0),
      },
    };
    const p = presets[angle];
    let toAz = p.az;
    const fromAz = this.orbit.azimuth;
    while (toAz - fromAz > Math.PI) toAz -= Math.PI * 2;
    while (toAz - fromAz < -Math.PI) toAz += Math.PI * 2;

    this.spin = false;
    if (immediate) {
      this.orbitTransition = null;
      this.orbit = {
        azimuth: toAz,
        elevation: p.el,
        distance: p.dist,
        target: p.target.clone(),
      };
      this.updateOrbitCamera(0);
      return;
    }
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
    const floorChanged = floor !== this.activeFloor;
    const unitChanged = unit !== this.activeUnit;
    const modeChanged = mode !== this.mode;

    this.mode = mode;
    this.activeFloor = floor;
    this.activeUnit = unit;
    if (mode !== 0) {
      this.isReferenceView = false;
    }

    if (mode === 3) {
      this.camera.fov = 62;
      this.camera.updateProjectionMatrix();
    } else {
      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();
    }

    if (modeChanged || floorChanged || unitChanged) {
      this.rebuildActiveFloorGeometry();
    } else {
      this.syncVisibility();
    }

    const floorY = FLOOR_BASE_Y + (floor - 1) * FLOOR_HEIGHT;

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
      this.playerPitch = -0.05;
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
      const mobile = typeof window !== "undefined" && window.innerWidth < 1024;
      destTarget = new THREE.Vector3(0, mobile ? 20.5 : 22.0, 0);
      destAz = 0.36;
      destEl = 0.10;
      destDist = mobile ? 90 : 75;
    } else if (mode === 1) {
      destTarget = new THREE.Vector3(0, floorY + 0.5, 0);
      destAz = 0.25;
      destEl = 0.94;
      destDist = typeof window !== "undefined" && window.innerWidth < 1024 ? 36 : 30;
    } else {
      const [cx, cz] = SUITE_CENTERS[unit] ?? SUITE_CENTERS[1];
      destTarget = new THREE.Vector3(cx, floorY + 0.65, cz);
      destAz = cx > 0 ? 0.56 : -0.56;
      destEl = 0.72;
      destDist = typeof window !== "undefined" && window.innerWidth < 1024 ? 19.0 : 15.6;
    }

    if (options?.immediate) {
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
      this.mode === 0 ? 0.08 : 0.32,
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

    this.walkGlide = {
      startTime: performance.now(),
      duration: 620,
      fromLx: this.playerLx,
      fromLz: this.playerLz,
      fromYaw: curYaw,
      fromPitch: this.playerPitch,
      toLx: room.waypoint.lx,
      toLz: room.waypoint.lz,
      toYaw: targetYaw,
      toPitch: -0.05,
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
      const targets = [...this.interactiveTowerMeshes, this.roofGroup, ...this.podiumBuildingMeshes];
      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length === 0) return { onModel: false, floor: 0, unit: 0, waypointRoomId: null };
      const floor = (hits[0].object.userData.floor as number | undefined) ?? 0;
      return { onModel: true, floor, unit: 0, waypointRoomId: null };
    }

    if (this.mode === 1) {
      const targets = [...this.interactiveUnitMeshes, this.floorPlateGroup];
      const hits = this.raycaster.intersectObjects(targets, true);
      const unit = (hits[0]?.object.userData.unit as number | undefined) ?? 0;
      return { onModel: hits.length > 0, floor: this.activeFloor, unit, waypointRoomId: null };
    }

    const flatHits = this.raycaster.intersectObjects([this.floorPlateGroup], true);
    return { onModel: flatHits.length > 0, floor: this.activeFloor, unit: this.activeUnit, waypointRoomId: null };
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
    const desktop = typeof window !== "undefined" && window.innerWidth >= 1024;
    const cx = target.x + Math.sin(azimuth) * Math.cos(elevation) * distance;
    const cy = target.y + Math.sin(elevation) * distance;
    const cz = target.z + Math.cos(azimuth) * Math.cos(elevation) * distance;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(target);

    // Subtle left screen offset on desktop Mode 0 (unless tilt-shift reference framing is active)
    const w = this.canvas.clientWidth || 1200;
    const h = this.canvas.clientHeight || 800;
    if (this.isReferenceView && this.mode === 0) {
      const refDim = Math.max(w, h);
      this.camera.setViewOffset(w, h, 0.012 * refDim, -0.145 * refDim, w, h);
    } else if (desktop && this.mode === 0) {
      this.camera.setViewOffset(w, h, -w * 0.08, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }

    this.onOrbitChange?.({
      azimuth: this.orbit.azimuth,
      elevation: this.orbit.elevation,
      zoom: (this.mode === 0 ? 48 : this.mode === 1 ? 30 : 16.2) / this.orbit.distance,
    });
  }

  private updateWalkCamera(dtSec: number) {
    this.camera.clearViewOffset();
    let moveSpeed = 0;

    if (this.walkGlide) {
      const u = clamp((performance.now() - this.walkGlide.startTime) / this.walkGlide.duration, 0, 1);
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      this.playerLx = this.walkGlide.fromLx + (this.walkGlide.toLx - this.walkGlide.fromLx) * ease;
      this.playerLz = this.walkGlide.fromLz + (this.walkGlide.toLz - this.walkGlide.fromLz) * ease;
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
        const [resolvedLx, resolvedLz] = resolveSuiteCollision(candLx, candLz);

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
    const bob = !reduced && moveSpeed > 0.1 ? Math.sin(this.walkBobPhase) * 0.022 : 0;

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
      const elapsedSec = now * 0.001;
      this.skyUniforms.uTime.value = elapsedSec;
      this.windUniforms.uTime.value = elapsedSec;

      // Animate lap pool shimmer
      this.textures.poolTex.offset.y = (this.textures.poolTex.offset.y + dtSec * 0.045) % 1;
      this.textures.poolTex.offset.x = Math.sin(now * 0.0005) * 0.02;

      // Pulse 3D floor waypoint rings when in walkthrough
      if (this.mode === 3 && this.waypointMeshes.length > 0) {
        const pulse = 1 + Math.sin(now * 0.004) * 0.11;
        for (const wp of this.waypointMeshes) {
          const hovered = wp.roomId === this.hoveredWaypointId;
          const s = hovered ? pulse * 1.24 : pulse;
          wp.ring.scale.set(s, s, 1);
          const ringMat = wp.ring.material;
          if (ringMat instanceof THREE.MeshBasicMaterial) {
            ringMat.color.set(hovered ? "#06b6d4" : "#2563eb");
            ringMat.opacity = hovered ? 1.0 : 0.78;
          }
        }
      }

      if (this.mode === 3) {
        this.updateWalkCamera(dtSec);
      } else {
        this.updateOrbitCamera(dtSec);
      }

      if (this.composer && this.renderMode !== "blueprint") {
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.composer.render(dtSec);
      } else {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public resize() {
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h, false);
    this.n8aoPass?.setSize(w, h);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.clearGroup(this.floorPlateGroup);
    this.clearGroup(this.interiorWalkGroup);
    this.clearGroup(this.siteGroup);
    this.clearGroup(this.roofGroup);
    this.towerFloors.forEach((fg) => this.clearGroup(fg));
    this.gltfAssets.forEach((group) => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    });
    this.gltfAssets.clear();
    this.n8aoPass?.dispose();
    this.bloomEffect?.dispose();
    this.composer?.dispose();
    this.siteGrassTextures.forEach((t) => t.dispose());
    this.siteGrassTextures = [];
    this.floorHighlightMesh.geometry.dispose();
    if (this.floorHighlightMesh.material instanceof THREE.Material) {
      this.floorHighlightMesh.material.dispose();
    }
    this.skyDome.geometry.dispose();
    if (this.skyDome.material instanceof THREE.Material) {
      this.skyDome.material.dispose();
    }
    this.dracoLoader.dispose();
    this.environments.forEach((tex) => tex.dispose());
    this.environments.clear();
    this.glbGeometries.forEach((geom) => {
      geom.disposeBoundsTree?.();
      geom.dispose();
    });
    this.glbGeometries.clear();
    this.glbMaterials.forEach((mat) => mat.dispose());
    this.glbMaterials.clear();
    this.groundApronMat?.dispose();
    this.envRT.dispose();
    this.textures.dispose();
    Object.values(this.mats).forEach((m) => m.dispose());
    this.renderer.dispose();
  }
}
