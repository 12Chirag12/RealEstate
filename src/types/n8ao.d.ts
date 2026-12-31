declare module "n8ao" {
  import type * as THREE from "three";
  import type { Pass as JsmPass } from "three/examples/jsm/postprocessing/Pass.js";
  import type { Pass as PmndrsPass } from "postprocessing";

  export interface N8AOConfiguration {
    aoSamples: number;
    aoRadius: number;
    denoiseSamples: number;
    denoiseRadius: number;
    distanceFalloff: number;
    intensity: number;
    denoiseIterations: number;
    renderMode: 0 | 1 | 2 | 3 | 4;
    color: THREE.Color;
    gammaCorrection: boolean;
    screenSpaceRadius: boolean;
    halfRes: boolean;
    autoRenderBeauty: boolean;
    colorMultiply: boolean;
    transparencyAware: boolean;
  }

  export class N8AOPass extends JsmPass {
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number
    );
    public configuration: N8AOConfiguration;
    public setSize(width: number, height: number): void;
    public dispose(): void;
  }

  export class N8AOPostPass extends PmndrsPass {
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number
    );
    public configuration: N8AOConfiguration;
    public setSize(width: number, height: number): void;
    public setDepthTexture(depthTexture: THREE.Texture): void;
    public dispose(): void;
  }
}
