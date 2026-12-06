import * as THREE from 'three';
import { BRAND_CONFIG, drawPenguinEmblem } from '../core/BrandConfig';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTexture(c: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFloorTileTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  // Warm cream-ivory porcelain convenience store tiles
  ctx.fillStyle = '#ddd7c8';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 520; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 2.2;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(255,252,244,0.18)' : 'rgba(128,122,110,0.09)';
    ctx.fillRect(x, y, r, r);
  }

  ctx.strokeStyle = '#9a9588';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);

  return toTexture(c, 10, 12, true);
}

export function createFloorRoughnessTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = 'rgb(74, 74, 74)';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const v = 54 + Math.floor(Math.random() * 58);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 5, 5);
  }
  ctx.strokeStyle = 'rgb(228, 228, 228)';
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  return toTexture(c, 10, 12, false);
}

export function createWallTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#b9c4be';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#5c726c';
  ctx.fillRect(0, 170, 256, 86);
  ctx.fillStyle = '#3c4c47';
  ctx.fillRect(0, 166, 256, 6);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = 'rgba(20,30,28,0.06)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 2);
  }
  return toTexture(c, 4, 1, true);
}

export function createCeilingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d3dbd9';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#8b9998';
  ctx.lineWidth = 4;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return toTexture(c, 8, 10, true);
}

export function createNeonSignTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  ctx.fillStyle = '#07141c';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#6ce6f2';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 1000, 232);

  // Retro-neon Penguin Mart emblem on left & right of fascia sign
  drawPenguinEmblem(ctx, 118, 128, 68);
  drawPenguinEmblem(ctx, 906, 128, 68);

  ctx.shadowColor = '#5ae8f5';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#d8fbff';
  ctx.font = '900 66px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${BRAND_CONFIG.nameZh} · ${BRAND_CONFIG.nameEn}`, 512, 116);

  ctx.shadowColor = '#ff6b6b';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#ff9a9a';
  ctx.font = '700 34px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(`${BRAND_CONFIG.branchZh} · 24H`, 512, 192);

  return toTexture(c, 1, 1, true);
}

export function createRainGlassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(130, 195, 215, 0.14)';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 95; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const h = 14 + Math.random() * 38;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(200,245,255,0)');
    grad.addColorStop(1, 'rgba(210,245,255,0.45)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 2, y + h);
    ctx.stroke();
  }
  return toTexture(c, 3, 2, true);
}

export function createStaffPhotoTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#e7e4d9';
  ctx.fillRect(0, 0, 256, 320);
  ctx.fillStyle = '#182c32';
  ctx.fillRect(16, 16, 224, 232);

  ctx.fillStyle = '#2d6870';
  ctx.fillRect(46, 128, 62, 110);
  ctx.fillRect(142, 124, 62, 114);
  ctx.fillStyle = '#d9c5b2';
  ctx.beginPath();
  ctx.arc(77, 98, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(173, 94, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#090909';
  ctx.lineWidth = 5;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo(146 + Math.random() * 54, 68 + Math.random() * 50);
    ctx.lineTo(146 + Math.random() * 54, 68 + Math.random() * 50);
    ctx.stroke();
  }

  ctx.fillStyle = '#333';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NIGHT SHIFT 2019', 128, 286);

  return toTexture(c, 1, 1, true);
}

export function createFootprintTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(18, 28, 36, 0.78)';
  ctx.beginPath();
  ctx.ellipse(42, 54, 14, 26, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(45, 92, 11, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(84, 38, 14, 26, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(81, 76, 11, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  return toTexture(c, 1, 1, true);
}

export function createProductLabelTexture(name: string, accent: string, barcode = true): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#f2efe6';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 44);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name.slice(0, 18), 128, 29);

  if (barcode) {
    ctx.fillStyle = '#111111';
    for (let x = 52; x < 204; x += 6) {
      const w = (x * 7) % 3 === 0 ? 3 : 1.5;
      ctx.fillRect(x, 62, w, 46);
    }
  } else {
    ctx.strokeStyle = '#999';
    ctx.strokeRect(52, 62, 152, 46);
    ctx.fillStyle = '#999';
    ctx.font = '14px monospace';
    ctx.fillText('NO BARCODE', 128, 90);
  }
  return toTexture(c, 1, 1, true);
}

export function createAisleSignTexture(
  title: string,
  subtitle: string,
  accent = '#72e0eb'
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#0c1822';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = accent;
  ctx.font = '800 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 58);
  ctx.fillStyle = '#d4e2ea';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 98);
  return toTexture(c, 1, 1, true);
}

export function createWallClockSurface(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  return createDynamicScreenSurface(256, 128);
}

export function createDynamicScreenSurface(
  width = 256,
  height = 128
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, ctx, texture };
}

export function createAntiFatigueMatTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#1b1f23';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle molded rubber beveled edge
  ctx.strokeStyle = '#2a3036';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  // Raised anti-fatigue circular grip domes
  for (let y = 18; y <= 110; y += 14) {
    for (let x = 18; x <= 238; x += 14) {
      ctx.fillStyle = '#121518';
      ctx.beginPath();
      ctx.arc(x + 1, y + 1, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#252b30';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return toTexture(c, 2, 1, true);
}

export function createStickyNoteTexture(lines: string[], paperColor = '#f4e67c'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = paperColor;
  ctx.fillRect(0, 0, 256, 256);

  // Top adhesive strip shadow
  ctx.fillStyle = 'rgba(135, 118, 34, 0.18)';
  ctx.fillRect(0, 0, 256, 30);

  // Subtle paper grain & bottom curl shadow
  const curl = ctx.createLinearGradient(0, 210, 0, 256);
  curl.addColorStop(0, 'rgba(0,0,0,0)');
  curl.addColorStop(1, 'rgba(60,48,12,0.16)');
  ctx.fillStyle = curl;
  ctx.fillRect(0, 210, 256, 46);

  // Handwritten dark-ink reminder lines
  ctx.save();
  ctx.translate(128, 134);
  ctx.rotate(-0.035);
  ctx.fillStyle = '#1b1d22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fontSize = lines.length >= 3 ? 28 : 34;
  ctx.font = `italic 700 ${fontSize}px "Comic Sans MS", "Segoe Print", cursive, sans-serif`;
  const lineGap = fontSize * 1.28;
  const startY = -((lines.length - 1) * lineGap) / 2;

  lines.forEach((line, i) => {
    ctx.fillText(line, 0, startY + i * lineGap, 224);
  });

  // Hand-drawn underline under last line
  ctx.strokeStyle = 'rgba(165, 28, 28, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-78, startY + (lines.length - 1) * lineGap + fontSize * 0.56);
  ctx.lineTo(78, startY + (lines.length - 1) * lineGap + fontSize * 0.52);
  ctx.stroke();
  ctx.restore();

  return toTexture(c, 1, 1, true);
}

export interface KonbiniPackSpec {
  brand: string;
  subtitle: string;
  baseColor: string;
  bandColor: string;
  accentColor: string;
  textColor?: string;
  tagText?: string;
  style?: 'grocery' | 'tobacco' | 'meds' | 'carton';
}

export function createKonbiniPackTexture(spec: KonbiniPackSpec): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const style = spec.style ?? 'grocery';

  // Muted retail paperboard base with subtle grain
  ctx.fillStyle = spec.baseColor;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 380; i++) {
    const gx = (i * 73) % 256;
    const gy = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(gx, gy, 3, 2);
  }

  // Top & bottom trim bands
  ctx.fillStyle = spec.bandColor;
  ctx.fillRect(0, 0, 256, style === 'tobacco' ? 78 : 66);
  ctx.fillStyle = spec.accentColor;
  ctx.fillRect(0, style === 'tobacco' ? 78 : 66, 256, 12);
  ctx.fillRect(0, 232, 256, 24);

  // Subtle decorative emblem / geometric motif in center
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  if (style === 'meds') {
    // Clean pharmacy cross emblem
    ctx.fillStyle = spec.accentColor;
    ctx.fillRect(184, 108, 40, 12);
    ctx.fillRect(198, 94, 12, 40);
  } else if (style === 'carton') {
    // Vertical fresh beverage panel border
    ctx.strokeStyle = spec.bandColor;
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 90, 228, 130);
  } else {
    ctx.beginPath();
    ctx.arc(204, 134, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brand headline
  ctx.fillStyle = spec.textColor ?? '#f7f5ef';
  ctx.textAlign = 'left';
  ctx.font = '800 30px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(spec.brand, 18, 46, 220);

  // Mid label panel
  ctx.fillStyle = style === 'tobacco' ? '#f5f3ec' : '#1b2329';
  ctx.font = '700 22px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(spec.subtitle, 18, 126, 160);

  // Small nutrition / warning box & crisp barcode
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(16, 152, 134, 62);
  ctx.strokeStyle = 'rgba(20,26,30,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 152, 134, 62);
  ctx.fillStyle = '#181c20';
  for (let bx = 26; bx < 138; bx += 6) {
    const bw = (bx * 5) % 4 === 0 ? 3.5 : 1.5;
    ctx.fillRect(bx, 162, bw, 36);
  }
  ctx.font = '600 11px monospace';
  ctx.fillText(spec.tagText ?? '04-8921-10', 26, 208);

  if (style === 'tobacco') {
    // Realistic muted tobacco health-notice band on lower panel
    ctx.fillStyle = '#ece9df';
    ctx.fillRect(158, 152, 82, 62);
    ctx.strokeStyle = '#333';
    ctx.strokeRect(158, 152, 82, 62);
    ctx.fillStyle = '#222';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('20 PACK', 168, 178);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('ID REQ', 168, 198);
  }

  return toTexture(c, 1, 1, true);
}

export interface DrinkWrapSpec {
  brand: string;
  subtitle: string;
  bodyColor: string;
  bandColor: string;
  accentColor: string;
  metallicTop?: boolean;
}

export function createDrinkWrapTexture(spec: DrinkWrapSpec): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);

  ctx.fillStyle = spec.bodyColor;
  ctx.fillRect(0, 0, 256, 128);

  if (spec.metallicTop !== false) {
    // Top & bottom aluminum can rims
    const rimGrad = ctx.createLinearGradient(0, 0, 0, 14);
    rimGrad.addColorStop(0, '#bfc7cc');
    rimGrad.addColorStop(1, '#8c969c');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, 256, 14);
    ctx.fillRect(0, 116, 256, 12);
  }

  // Brand wrap band
  ctx.fillStyle = spec.bandColor;
  ctx.fillRect(0, 34, 256, 52);
  ctx.fillStyle = spec.accentColor;
  ctx.fillRect(0, 86, 256, 8);

  ctx.fillStyle = '#f8f7f2';
  ctx.textAlign = 'center';
  ctx.font = '800 24px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(spec.brand, 128, 62, 224);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = '#e5eef0';
  ctx.fillText(spec.subtitle, 128, 80, 224);

  // Micro barcode on back side of wrap
  ctx.fillStyle = '#f4f3ee';
  ctx.fillRect(10, 96, 56, 18);
  ctx.fillStyle = '#15181c';
  for (let x = 14; x < 62; x += 4) {
    ctx.fillRect(x, 99, (x % 8 === 0) ? 2 : 1, 12);
  }

  return toTexture(c, 1, 1, true);
}
