import * as THREE from 'three';
import { CctvCameraDef } from './StoreWorld';

export interface CctvRenderHooks {
  onBeforeCctvRender?: (camIndex: number, cctvCamera: THREE.PerspectiveCamera, nightVision: boolean) => void;
  onAfterCctvRender?: () => void;
}

export class CCTVRenderer {
  private cam: THREE.PerspectiveCamera;
  private rt: THREE.WebGLRenderTarget;
  private pixelBuf: Uint8Array;
  private width = 256;
  private height = 144;
  private imageData: ImageData | null = null;
  private vignetteLut: Float32Array;
  private nvToneLut: Float32Array;
  private stdToneLut: Float32Array;
  private rngState = 0x5a17c9e3;

  constructor() {
    this.cam = new THREE.PerspectiveCamera(64, this.width / this.height, 0.1, 42);
    this.rt = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.pixelBuf = new Uint8Array(this.width * this.height * 4);

    // Precompute smooth CRT corner vignette for 384x216
    this.vignetteLut = new Float32Array(this.width * this.height);
    for (let y = 0; y < this.height; y++) {
      const ny = (y / (this.height - 1)) * 2 - 1;
      for (let x = 0; x < this.width; x++) {
        const nx = (x / (this.width - 1)) * 2 - 1;
        const r2 = nx * nx * 0.82 + ny * ny * 0.92;
        const vig = Math.max(0.62, Math.min(1.0, 1.03 - r2 * 0.24));
        this.vignetteLut[y * this.width + x] = vig;
      }
    }

    // Precompute highlight-compressed tone curves (eliminates harsh specular / lamp green blocks)
    this.nvToneLut = new Float32Array(1024);
    this.stdToneLut = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const u = i / 1023;
      // Smooth Reinhard shoulder roll-off clamps bright ceiling tubes & glints gracefully
      const compressedNv = (u * 1.55) / (1.0 + u * 0.92);
      this.nvToneLut[i] = 8.0 + Math.pow(Math.min(1.0, compressedNv), 0.78) * 214.0;

      const compressedStd = (u * 1.24) / (1.0 + u * 0.34);
      this.stdToneLut[i] = Math.pow(Math.min(1.0, compressedStd), 0.92) * 236.0;
    }
  }

  public getWidth(): number {
    return this.width;
  }

  public getHeight(): number {
    return this.height;
  }

  public getRenderTargetTexture(): THREE.Texture {
    return this.rt.texture;
  }

  public renderToTarget(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camDef: CctvCameraDef,
    camIndex: number,
    hooks?: CctvRenderHooks,
    nightVision = false
  ): THREE.Texture {
    this.cam.position.copy(camDef.pos);
    this.cam.lookAt(camDef.lookAt);

    const rainObj = scene.getObjectByName('exterior_rain_streaks');
    const prevRainVis = rainObj ? rainObj.visible : false;
    if (rainObj) rainObj.visible = false;

    hooks?.onBeforeCctvRender?.(camIndex, this.cam, nightVision);

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, this.cam);
    renderer.setRenderTarget(prevTarget);

    hooks?.onAfterCctvRender?.();
    if (rainObj) rainObj.visible = prevRainVis;
    return this.rt.texture;
  }

  public renderToCanvas(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camDef: CctvCameraDef,
    camIndex: number,
    targetCanvas: HTMLCanvasElement,
    overlayText: string,
    delayedGlitch: boolean,
    hooks?: CctvRenderHooks,
    statusTag?: string,
    nightVision = false
  ): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    if (targetCanvas.width !== this.width || targetCanvas.height !== this.height) {
      targetCanvas.width = this.width;
      targetCanvas.height = this.height;
      this.imageData = ctx.createImageData(this.width, this.height);
    }
    if (!this.imageData || this.imageData.width !== this.width || this.imageData.height !== this.height) {
      this.imageData = ctx.createImageData(this.width, this.height);
    }

    this.cam.position.copy(camDef.pos);
    this.cam.lookAt(camDef.lookAt);

    // Hide exterior 3D rain streaks during low-res CCTV capture so rain never bloats pixels
    const rainObj = scene.getObjectByName('exterior_rain_streaks');
    const prevRainVis = rainObj ? rainObj.visible : false;
    if (rainObj) rainObj.visible = false;

    hooks?.onBeforeCctvRender?.(camIndex, this.cam, nightVision);

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, this.cam);
    renderer.readRenderTargetPixels(this.rt, 0, 0, this.width, this.height, this.pixelBuf);
    renderer.setRenderTarget(prevTarget);

    hooks?.onAfterCctvRender?.();
    if (rainObj) rainObj.visible = prevRainVis;

    const dst = this.imageData.data;
    const w = this.width;
    const h = this.height;
    const noiseAmp = delayedGlitch ? 36 : nightVision ? 13 : 7;
    let seed = (this.rngState ^ ((performance.now() * 17) | 0)) >>> 0;
    if (seed === 0) seed = 0x5a17c9e3;

    for (let y = 0; y < h; y++) {
      const srcRow = (h - 1 - y) * w * 4;
      const dstRow = y * w * 4;
      const vigRow = y * w;
      const scanline = y % 2 === 0 ? 0.91 : 1.03;
      const glitchShift =
        delayedGlitch && (y >> 3) % 7 === ((seed >> 4) & 7) ? (((seed & 15) - 7) * 4) | 0 : 0;

      for (let x = 0; x < w; x++) {
        const sx = Math.max(0, Math.min(w - 1, x + glitchShift));
        const si = srcRow + sx * 4;
        const di = dstRow + x * 4;

        // Fast xorshift32 PRNG for fine analog sensor grain
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const noise = (((seed & 0xff) / 255) - 0.5) * noiseAmp;

        const r0 = this.pixelBuf[si];
        const g0 = this.pixelBuf[si + 1];
        const b0 = this.pixelBuf[si + 2];

        // Desaturated luma with clamped highlight contribution
        const rawLum = r0 * 0.27 + g0 * 0.59 + b0 * 0.14;
        const lutIdx = Math.max(0, Math.min(1023, (rawLum * 4.0117) | 0));
        const vig = this.vignetteLut[vigRow + x] * scanline;

        if (nightVision) {
          const phos = this.nvToneLut[lutIdx] * vig;
          dst[di] = Math.max(0, Math.min(255, phos * 0.21 + noise * 0.55));
          dst[di + 1] = Math.max(0, Math.min(255, phos * 0.97 + noise));
          dst[di + 2] = Math.max(0, Math.min(255, phos * 0.34 + noise * 0.65));
        } else {
          const base = this.stdToneLut[lutIdx] * vig;
          dst[di] = Math.max(0, Math.min(255, base * 0.77 + r0 * 0.06 + noise));
          dst[di + 1] = Math.max(0, Math.min(255, base * 0.99 + g0 * 0.05 + noise));
          dst[di + 2] = Math.max(0, Math.min(255, base * 0.94 + b0 * 0.06 + noise));
        }
        dst[di + 3] = 255;
      }
    }
    this.rngState = seed >>> 0;

    ctx.putImageData(this.imageData, 0, 0);

    // Subtle analog corner framing brackets
    ctx.strokeStyle = nightVision ? 'rgba(115, 255, 152, 0.34)' : 'rgba(114, 224, 235, 0.28)';
    ctx.lineWidth = 1.5;
    const m = 6;
    const bl = 12;
    ctx.beginPath();
    ctx.moveTo(m, m + bl);
    ctx.lineTo(m, m);
    ctx.lineTo(m + bl, m);
    ctx.moveTo(w - m - bl, m);
    ctx.lineTo(w - m, m);
    ctx.lineTo(w - m, m + bl);
    ctx.moveTo(m, h - m - bl);
    ctx.lineTo(m, h - m);
    ctx.lineTo(m + bl, h - m);
    ctx.moveTo(w - m - bl, h - m);
    ctx.lineTo(w - m, h - m);
    ctx.lineTo(w - m, h - m - bl);
    ctx.stroke();

    const modeTag = nightVision ? 'NV-IR' : statusTag || (delayedGlitch ? '[DELAYED]' : '[LIVE]');
    const label = `REC ● ${camDef.id} ${modeTag}`;
    ctx.font = 'bold 12px ui-monospace, monospace';
    const boxW = Math.max(182, ctx.measureText(label).width + 20);
    ctx.fillStyle = 'rgba(4, 10, 12, 0.68)';
    ctx.fillRect(8, 8, boxW, 22);
    ctx.fillStyle = delayedGlitch ? '#ff7b7b' : nightVision ? '#74ff98' : '#72e0eb';
    ctx.fillText(label, 14, 23);

    if (overlayText) {
      ctx.fillStyle = 'rgba(4, 10, 12, 0.72)';
      ctx.fillRect(8, h - 30, w - 16, 22);
      ctx.fillStyle = nightVision ? '#a6ffba' : '#eccb77';
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillText(overlayText.slice(0, 52), 14, h - 15);
    }
  }
}
