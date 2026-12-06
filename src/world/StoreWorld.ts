import * as THREE from 'three';
import { BRAND_CONFIG, drawPenguinEmblem } from '../core/BrandConfig';
import type { CCTVRenderer, CctvRenderHooks } from './CCTVRenderer';
import {
  CursedMaskVariant,
  preloadAllProps,
  PropId,
  spawnCursedMaskSubmesh,
  spawnProp,
} from './PropCatalog';

export { spawnCursedMaskSubmesh };
export type { CursedMaskVariant };

export type CounterPaymentKind = 'none' | 'cash' | 'leaf' | 'blood_leaf';
import {
  createAisleSignTexture,
  createAntiFatigueMatTexture,
  createCeilingTexture,
  createDrinkWrapTexture,
  createDynamicScreenSurface,
  createFloorRoughnessTexture,
  createFloorTileTexture,
  createFootprintTexture,
  createKonbiniPackTexture,
  createNeonSignTexture,
  createStaffPhotoTexture,
  createStickyNoteTexture,
  createWallClockSurface,
  createWallTexture,
} from './TextureFactory';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  id?: string;
  active?: boolean;
}

export interface PickableItem {
  id: string;
  nameKey: string;
  barcode: string | null;
  price: number;
  mesh: THREE.Object3D;
  homePos: THREE.Vector3;
  scanned: boolean;
  held: boolean;
}

export type InteractableKind =
  | 'item'
  | 'scanner'
  | 'register'
  | 'receipt_printer'
  | 'service_bell'
  | 'reject_bell'
  | 'bag_stand'
  | 'cash_tray'
  | 'counter_cctv'
  | 'hide_alcove'
  | 'vintage_radio'
  | 'restock_crate'
  | 'shelf_slot'
  | 'flying_goods'
  | 'store_phone'
  | 'rulebook_prop'
  | 'employee_badge'
  | 'manager_terminal'
  | 'time_clock'
  | 'front_door'
  | 'microwave'
  | 'fridge_door'
  | 'aisle_gate'
  | 'staff_door'
  | 'stock_light_switch'
  | 'delivery_manifest'
  | 'unlisted_package'
  | 'quarantine_cage'
  | 'mop_bucket'
  | 'staff_sink'
  | 'staff_photo'
  | 'wet_footprints'
  | 'cctv_desk'
  | 'fuse_breaker'
  | 'blackout_flashlight'
  | 'entrance_sensor'
  | 'npc';

export interface StoreInteractable {
  id: string;
  object: THREE.Object3D;
  range: number;
  kind: InteractableKind;
}

export interface CctvCameraDef {
  id: string;
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
}

// ============================================================================
// V3 PROCEDURAL CANVAS TEXTURES (STRICTLY ZERO EM DASHES)
// ============================================================================
function makeLocalCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeCanvasTex(
  c: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createV3RainGlassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // Cool midnight blue-cyan window tint
  ctx.fillStyle = 'rgba(110, 178, 204, 0.14)';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle exterior cyan & crimson neon wash along top/bottom glass edges
  const topGlow = ctx.createLinearGradient(0, 0, 0, 130);
  topGlow.addColorStop(0, 'rgba(98, 226, 245, 0.22)');
  topGlow.addColorStop(0.55, 'rgba(255, 108, 120, 0.06)');
  topGlow.addColorStop(1, 'rgba(98, 226, 245, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, 512, 130);

  // Misty bottom-edge interior condensation gradient
  const mist = ctx.createLinearGradient(0, 340, 0, 512);
  mist.addColorStop(0, 'rgba(175, 222, 236, 0)');
  mist.addColorStop(0.55, 'rgba(182, 228, 240, 0.20)');
  mist.addColorStop(1, 'rgba(198, 236, 246, 0.42)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 340, 512, 172);

  // Deterministic pseudo-random helper for crisp repeatable rivulets
  let s = 49127;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s & 0xffff) / 65535;
  };

  // Vertical meandering rainwater rivulets
  for (let i = 0; i < 42; i++) {
    let rx = rnd() * 512;
    const startY = rnd() * 260;
    const len = 110 + rnd() * 230;
    const grad = ctx.createLinearGradient(rx, startY, rx, startY + len);
    grad.addColorStop(0, 'rgba(210, 248, 255, 0)');
    grad.addColorStop(0.35, 'rgba(205, 245, 255, 0.30)');
    grad.addColorStop(0.88, 'rgba(225, 252, 255, 0.52)');
    grad.addColorStop(1, 'rgba(235, 255, 255, 0.12)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.2 + rnd() * 1.4;
    ctx.beginPath();
    ctx.moveTo(rx, startY);
    const steps = 8;
    for (let k = 1; k <= steps; k++) {
      rx += (rnd() - 0.48) * 5.5;
      ctx.lineTo(rx, startY + (len * k) / steps);
    }
    ctx.stroke();

    // Terminal water bead at bottom of rivulet
    ctx.fillStyle = 'rgba(232, 252, 255, 0.62)';
    ctx.beginPath();
    ctx.ellipse(rx, startY + len, 1.8, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny scattered water droplets & micro-beads across the pane
  for (let i = 0; i < 380; i++) {
    const dx = rnd() * 512;
    const dy = rnd() * 512;
    const r = 0.8 + rnd() * 2.2;
    ctx.fillStyle = 'rgba(18, 38, 48, 0.24)';
    ctx.beginPath();
    ctx.arc(dx, dy + 0.8, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rnd() > 0.18 ? 'rgba(224, 250, 255, 0.52)' : 'rgba(255, 168, 178, 0.36)';
    ctx.beginPath();
    ctx.arc(dx - 0.3, dy - 0.4, r * 0.82, 0, Math.PI * 2);
    ctx.fill();
  }

  return makeCanvasTex(c, 2, 1, true);
}

function createHazardBeltTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(256, 64);
  ctx.fillStyle = '#d9ae26';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#14181c';
  for (let x = -64; x < 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 0);
    ctx.lineTo(x - 10, 64);
    ctx.lineTo(x - 28, 64);
    ctx.closePath();
    ctx.fill();
  }

  // Woven nylon edge stitching
  ctx.fillStyle = 'rgba(10, 12, 14, 0.65)';
  ctx.fillRect(0, 0, 256, 6);
  ctx.fillRect(0, 58, 256, 6);
  return makeCanvasTex(c, 5, 1, true);
}

function createShelfPriceRailTexture(accent = '#1fb6c9', promoBg = '#f2cf46'): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(512, 64);
  ctx.fillStyle = '#e9ebe4';
  ctx.fillRect(0, 0, 512, 64);

  // Top cyan brand trim rail
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 15);
  ctx.fillStyle = '#18242b';
  ctx.fillRect(0, 58, 512, 6);

  // Individual shelf price tags along the strip
  for (let i = 0; i < 8; i++) {
    const x = 10 + i * 62;
    const isPromo = i % 3 === 1;
    ctx.fillStyle = isPromo ? promoBg : '#ffffff';
    ctx.fillRect(x, 18, 50, 36);
    ctx.strokeStyle = '#9aa6ab';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, 18, 50, 36);

    if (isPromo) {
      ctx.fillStyle = '#c92626';
      ctx.fillRect(x, 18, 50, 11);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SALE', x + 25, 26);
    }

    ctx.fillStyle = '#141c20';
    ctx.font = 'bold 14px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('$5.00', x + 25, 44);

    // Tiny barcode ticks
    ctx.fillStyle = '#263036';
    for (let bx = x + 6; bx < x + 44; bx += 4) {
      ctx.fillRect(bx, 47, 1.5, 5);
    }
  }

  return makeCanvasTex(c, 3, 1, true);
}

function createManagerLedgerScreenTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(512, 288);
  ctx.fillStyle = '#071016';
  ctx.fillRect(0, 0, 512, 288);

  // Top amber/slate OS title bar
  ctx.fillStyle = '#132632';
  ctx.fillRect(8, 8, 496, 42);
  ctx.strokeStyle = '#38687a';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, 496, 272);

  ctx.fillStyle = '#ffbe55';
  ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('PENGUIN MART OS v4.0 // 企鹅便利店', 22, 35);

  // Crisp cyan/amber ledger table rows
  ctx.fillStyle = '#6fe3f2';
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.fillText('SHIFT WINDOW : 00:00 - 06:00 WIB', 22, 82);
  ctx.fillText('INVENTORY    : SYNCED [3 AISLES]', 22, 112);
  ctx.fillText('CASH AUDIT   : WATERMARK CHECK ON', 22, 142);
  ctx.fillText('STAFF AUTH   : VERIFIED LEDGER', 22, 172);

  ctx.strokeStyle = 'rgba(111, 227, 242, 0.25)';
  ctx.beginPath();
  ctx.moveTo(22, 196);
  ctx.lineTo(490, 196);
  ctx.stroke();

  ctx.fillStyle = '#eccb77';
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.fillText('> PRESS [E] TO OPEN MANAGER TERMINAL', 22, 228);

  ctx.fillStyle = '#88b4c2';
  ctx.font = '13px ui-monospace, monospace';
  ctx.fillText('NODE: MGR-WEST-01   LINK: ENCRYPTED', 22, 258);

  return makeCanvasTex(c, 1, 1, true);
}

function createHeaderBannerTexture(text: string, sub: string, bg: string, fg: string): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(512, 96);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.fillStyle = fg;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 44, 480);
  ctx.fillStyle = '#e8f4f8';
  ctx.font = '700 18px ui-monospace, monospace';
  ctx.fillText(sub, 256, 74, 480);
  return makeCanvasTex(c, 1, 1, true);
}

function createExitSignTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(256, 96);
  ctx.fillStyle = '#b8141c';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#f7f9fa';
  ctx.fillRect(10, 10, 236, 76);
  ctx.fillStyle = '#c8161e';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', 128, 67);
  return makeCanvasTex(c, 1, 1, true);
}

function createEntranceMatTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(256, 256);
  ctx.fillStyle = '#181d22';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#2a323a';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 244);

  // Ribbed carpet-rubber scraper channels
  for (let y = 18; y < 238; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#12161a' : '#212830';
    ctx.fillRect(16, y, 224, 4);
  }

  // Damp dark wet center patch from rainy shoes
  const damp = ctx.createRadialGradient(128, 138, 12, 128, 138, 98);
  damp.addColorStop(0, 'rgba(6, 12, 18, 0.65)');
  damp.addColorStop(1, 'rgba(6, 12, 18, 0)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, 0, 256, 256);

  return makeCanvasTex(c, 1, 1, true);
}

function createWetPuddleTexture(tintRgb = '120, 218, 240'): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 120);
  g.addColorStop(0, `rgba(${tintRgb}, 0.55)`);
  g.addColorStop(0.55, `rgba(${tintRgb}, 0.24)`);
  g.addColorStop(1, `rgba(${tintRgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  return makeCanvasTex(c, 1, 1, true);
}

function createConvexMirrorTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(256, 256);
  const g = ctx.createRadialGradient(104, 92, 10, 128, 128, 126);
  g.addColorStop(0, '#c8f6ff');
  g.addColorStop(0.22, '#4d7c8a');
  g.addColorStop(0.62, '#1a2c36');
  g.addColorStop(0.92, '#0c151b');
  g.addColorStop(1, '#222b30');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Curved fisheye fluorescent light streak reflections
  ctx.strokeStyle = 'rgba(205, 248, 255, 0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 146, 74, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  return makeCanvasTex(c, 1, 1, true);
}

function createWetSidewalkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(256, 256);
  ctx.fillStyle = '#242f38';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 360; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(12, 18, 24, 0.22)' : 'rgba(130, 175, 195, 0.08)';
    ctx.fillRect(x, y, 6, 4);
  }

  ctx.strokeStyle = '#151d24';
  ctx.lineWidth = 3;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }
  return makeCanvasTex(c, 12, 2, true);
}

function createWetAsphaltRoadTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(1024, 512);
  ctx.fillStyle = '#0e151c';
  ctx.fillRect(0, 0, 1024, 512);

  // Damp asphalt aggregate grain & tire-track sheen bands
  const track1 = ctx.createLinearGradient(0, 90, 0, 210);
  track1.addColorStop(0, 'rgba(0,0,0,0)');
  track1.addColorStop(0.5, 'rgba(5, 9, 14, 0.45)');
  track1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = track1;
  ctx.fillRect(0, 90, 1024, 120);
  ctx.fillRect(0, 290, 1024, 120);

  let s = 1337;
  for (let i = 0; i < 1800; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    const x = (s >>> 6) % 1024;
    const y = (s >>> 16) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(145, 190, 210, 0.06)' : 'rgba(4, 7, 10, 0.25)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Painted white road shoulder lines
  ctx.fillStyle = 'rgba(214, 226, 232, 0.72)';
  ctx.fillRect(0, 22, 1024, 8);
  ctx.fillRect(0, 482, 1024, 8);

  // Center dashed lane divider line
  ctx.fillStyle = 'rgba(232, 202, 98, 0.78)';
  for (let x = 18; x < 1024; x += 76) {
    if (x > 520 && x < 650) continue; // Gap at crosswalk
    ctx.fillRect(x, 251, 44, 10);
  }

  // Crisp pedestrian zebra crosswalk stripes (slightly right of center so entrance view frames it!)
  ctx.fillStyle = 'rgba(222, 234, 240, 0.76)';
  for (let y = 48; y <= 444; y += 38) {
    ctx.fillRect(542, y, 92, 22);
  }

  return makeCanvasTex(c, 1, 1, true);
}

function createBuildingFacadeTexture(seedOffset: number): THREE.CanvasTexture {
  const [c, ctx] = makeLocalCanvas(256, 512);
  ctx.fillStyle = '#0a1219';
  ctx.fillRect(0, 0, 256, 512);

  // Horizontal concrete floor ledges
  ctx.fillStyle = '#111d27';
  for (let y = 40; y < 430; y += 56) {
    ctx.fillRect(0, y, 256, 6);
  }

  // Apartment windows (mostly dark, a few warm amber or cool TV-blue)
  let s = 9187 + seedOffset * 7919;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const roll = (s & 0xff) / 255;
      const wx = 20 + col * 58;
      const wy = 56 + row * 56;
      if (roll > 0.84) {
        ctx.fillStyle = roll > 0.93 ? '#68b8d8' : '#d9a45b';
      } else {
        ctx.fillStyle = '#060b10';
      }
      ctx.fillRect(wx, wy, 36, 34);
      ctx.strokeStyle = '#172531';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, 36, 34);
    }
  }

  // Ground-floor closed corrugated shopfront shutter
  ctx.fillStyle = '#13202a';
  ctx.fillRect(16, 412, 224, 96);
  ctx.fillStyle = '#0c151c';
  for (let sy = 418; sy < 504; sy += 8) {
    ctx.fillRect(20, sy, 216, 3);
  }

  return makeCanvasTex(c, 1, 1, true);
}

export class StoreWorld {
  public readonly scene: THREE.Scene;
  public readonly colliders: AABB[] = [];
  public readonly interactables: StoreInteractable[] = [];
  public readonly items = new Map<string, PickableItem>();
  public readonly cctvCameras: CctvCameraDef[] = [];

  // Dynamic visual references (100% preserved + V3 additions)
  public ceilingLights: THREE.PointLight[] = [];
  public ceilingPanels: THREE.MeshStandardMaterial[] = [];
  public stockLight!: THREE.PointLight;
  public emergencyLights: THREE.PointLight[] = [];
  public slidingDoorL!: THREE.Mesh;
  public slidingDoorR!: THREE.Mesh;
  public doorLockLed!: THREE.MeshStandardMaterial;
  public registerLed!: THREE.MeshStandardMaterial;
  public microwaveLed!: THREE.MeshStandardMaterial;
  public fridgeDoorPivot!: THREE.Group;
  public fridgeFingers!: THREE.Group;
  public receiptHand!: THREE.Group;
  public reflectionGhost!: THREE.Group;
  public aisleGateMesh!: THREE.Mesh;
  public aisleGateCollider!: AABB;
  public staffDoorMesh!: THREE.Mesh;
  public staffDoorCollider!: AABB;
  public footprintsGroup!: THREE.Group;
  public unlistedBoxMesh!: THREE.Object3D;
  public rainLines!: THREE.LineSegments;
  public rainParticles!: THREE.LineSegments;
  public neonSignMat!: THREE.MeshStandardMaterial;
  public lightningSilhouette!: THREE.Group;

  // V2/V4/V5 physical props & visual states
  public counterBasketGroup!: THREE.Group;
  public counterWetClumpProp!: THREE.Group;
  public blackoutFlashlightProp!: THREE.Group;
  public fuseBreakerProp!: THREE.Group;
  public plasticBagGroup!: THREE.Group;
  public cashTrayGroup!: THREE.Group;
  public cashNotesMesh!: THREE.Group;
  public leafMoneyMesh!: THREE.Group;
  public uvCashGlowMesh!: THREE.Mesh;
  public maintenancePlacardGroup!: THREE.Group;
  public tutorialGuideDots: THREE.Mesh[] = [];
  public flyingGoodsGroup!: THREE.Group;
  public radioDialLight?: THREE.PointLight;
  private radioDialMat?: THREE.MeshStandardMaterial;
  public shelfStockVisuals: Record<string, THREE.Object3D[]> = {
    aisle1: [],
    aisle2: [],
    aisle3: [],
  };

  // V3 Live 3D Countertop CRT Monitor surface (100% GPU render-target shader, zero readPixels stalls!)
  public readonly counterCctvCanvas: HTMLCanvasElement;
  private counterCctvTexture: THREE.CanvasTexture;
  private counterCctvMaterial: THREE.ShaderMaterial;
  private lastCrtOverlayKey = '';

  private aisleBeltBuckle!: THREE.Mesh;
  private stormTreeCanopies: THREE.Group[] = [];
  private neonRoadReflections: THREE.MeshBasicMaterial[] = [];
  private rainUserVisible = true;
  private rainCctvHidden = false;

  private hemiLight!: THREE.HemisphereLight;
  private counterSpotLight!: THREE.PointLight;
  // V4.5 Subtle 3D Object Rim Highlight (no artificial 3D cone)
  private highlightedObject: THREE.Object3D | null = null;
  private highlightedSavedEmissive = new Map<
    THREE.MeshStandardMaterial,
    { color: number; intensity: number }
  >();
  private highlightBox = new THREE.Box3();
  private highlightCenter = new THREE.Vector3();

  private ceilingBaseMultipliers: number[] = [];
  private ceilingLightForPanel: (THREE.PointLight | null)[] = [];
  private anomalyPresent = false;
  private lightningLight!: THREE.PointLight;
  private lightningSkyMat!: THREE.MeshBasicMaterial;
  private lightningMistMat!: THREE.MeshBasicMaterial;
  private lightningTimer = -1;
  private nextAutoLightningSec = 22.0;
  private wallClockSurface!: ReturnType<typeof createWallClockSurface>;
  private registerScreenSurface!: ReturnType<typeof createDynamicScreenSurface>;
  private microwaveScreenSurface!: ReturnType<typeof createDynamicScreenSurface>;
  private lastClockText = '';
  private lastRegisterText = '';
  private lastMicrowaveText = '';

  private doorOpenAmount = 0;
  private targetDoorOpen = 0;
  private placardUpAmount = 0;
  private targetPlacardUp = 0;
  private fridgeOpenAmount = 0;
  private fridgeTremble = 0;
  private receiptHandAnim = 0;
  private lockdownMode = false;
  private midShiftBlackoutActive = false;
  private blackoutFlashlightTaken = false;
  private stockLightDesiredOn = true;
  private breakerLeverAmount = 0;
  private currentPaymentKind: CounterPaymentKind = 'none';
  private uvHighlightState = { uvOn: false, isLeaf: false };
  private emergencyPulse = false;
  private microwaveActive = false;
  private flyingAnomalyActive = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.scene.background = new THREE.Color(0x050b11);
    this.scene.fog = new THREE.FogExp2(0x050b11, 0.031);

    // Initialize live 256x144 3D Countertop CRT overlay canvas + GPU ShaderMaterial
    this.counterCctvCanvas = document.createElement('canvas');
    this.counterCctvCanvas.width = 256;
    this.counterCctvCanvas.height = 144;
    this.paintInitialCounterCctvScreen();

    this.counterCctvTexture = new THREE.CanvasTexture(this.counterCctvCanvas);
    this.counterCctvTexture.colorSpace = THREE.SRGBColorSpace;
    this.counterCctvTexture.minFilter = THREE.LinearFilter;
    this.counterCctvTexture.magFilter = THREE.LinearFilter;
    this.counterCctvTexture.anisotropy = 4;

    this.counterCctvMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uFeedTex: { value: null },
        uOverlayTex: { value: this.counterCctvTexture },
        uHasFeed: { value: 0.0 },
        uNightVision: { value: 0.0 },
        uDelayed: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uFeedTex;
        uniform sampler2D uOverlayTex;
        uniform float uHasFeed;
        uniform float uNightVision;
        uniform float uDelayed;
        uniform float uTime;
        varying vec2 vUv;

        void main() {
          vec4 ov = texture2D(uOverlayTex, vUv);
          if (uHasFeed < 0.5) {
            gl_FragColor = vec4(ov.rgb, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            return;
          }

          vec2 sampleUv = vUv;
          if (uDelayed > 0.5) {
            float band = floor(vUv.y * 18.0);
            float tStep = floor(uTime * 10.0);
            float h = fract(sin(band * 91.7 + tStep * 37.3) * 43758.5453);
            if (h > 0.84) {
              sampleUv.x = clamp(sampleUv.x + (h - 0.92) * 0.14, 0.0, 1.0);
            }
          }

          vec3 raw = texture2D(uFeedTex, sampleUv).rgb;
          float rawLum = dot(raw, vec3(0.27, 0.59, 0.14));

          vec2 centered = vUv * 2.0 - 1.0;
          float r2 = centered.x * centered.x * 0.82 + centered.y * centered.y * 0.92;
          float vig = clamp(1.03 - r2 * 0.24, 0.62, 1.0);
          float scan = mod(floor(vUv.y * 144.0), 2.0) < 0.5 ? 0.91 : 1.03;

          float grain = fract(sin(dot(vUv * 128.0 + uTime * 3.1, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          float gAmp = uDelayed > 0.5 ? 0.08 : (uNightVision > 0.5 ? 0.032 : 0.018);

          vec3 col;
          if (uNightVision > 0.5) {
            float comp = (rawLum * 1.55) / (1.0 + rawLum * 0.92);
            float phos = (0.03 + pow(clamp(comp, 0.0, 1.0), 0.78) * 0.84) * vig * scan;
            col = vec3(phos * 0.21, phos * 0.97, phos * 0.34) + grain * vec3(0.55, 1.0, 0.65) * gAmp;
          } else {
            float comp = (rawLum * 1.24) / (1.0 + rawLum * 0.34);
            float base = pow(clamp(comp, 0.0, 1.0), 0.92) * 0.92 * vig * scan;
            col = vec3(base * 0.77, base * 0.99, base * 0.94) + raw * vec3(0.06, 0.05, 0.06) + grain * gAmp;
          }
          col = clamp(col, 0.0, 1.0);
          col = mix(col, ov.rgb, ov.a);

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    preloadAllProps();

    this.buildShell();
    this.buildLighting();
    this.buildFrontEntrance();
    this.buildCheckoutCounter();
    this.buildBackCounterAndWallDetails();
    this.buildCeilingHvacAndMirrors();
    this.buildCentralAisles();
    this.buildColdMicrowaveZone();
    this.buildStockRoom();
    this.buildSecurityNook();
    this.buildMidnightStreetDiorama();
    this.buildRainVfx();
    this.setupCctvCameras();
  }

  public getInteractableObject(id: string): THREE.Object3D | null {
    for (const entry of this.interactables) {
      if (entry.id === id) return entry.object;
    }
    const item = this.items.get(id);
    return item ? item.mesh : null;
  }

  public getObjectTopWorldPos(obj: THREE.Object3D, out = new THREE.Vector3()): THREE.Vector3 {
    obj.updateMatrixWorld(true);
    this.highlightBox.setFromObject(obj);
    if (this.highlightBox.isEmpty()) {
      obj.getWorldPosition(out);
      out.y += 0.35;
      return out;
    }
    this.highlightBox.getCenter(this.highlightCenter);
    out.set(this.highlightCenter.x, this.highlightBox.max.y + 0.12, this.highlightCenter.z);
    return out;
  }

  private clearObjectEmissiveHighlight(): void {
    for (const [mat, saved] of this.highlightedSavedEmissive.entries()) {
      mat.emissive.setHex(saved.color);
      mat.emissiveIntensity = saved.intensity;
    }
    this.highlightedSavedEmissive.clear();
    this.highlightedObject = null;
  }

  public updateTargetHighlight(
    targetObj: THREE.Object3D | null,
    elapsed: number,
    colorHex = 0x52ffca
  ): THREE.Vector3 | null {
    if (this.highlightedObject !== targetObj) {
      this.clearObjectEmissiveHighlight();
      if (targetObj) {
        this.highlightedObject = targetObj;
        targetObj.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial && !this.highlightedSavedEmissive.has(m)) {
              this.highlightedSavedEmissive.set(m, {
                color: m.emissive.getHex(),
                intensity: m.emissiveIntensity,
              });
            }
          }
        });
      }
    }

    if (!targetObj || !targetObj.visible) {
      return null;
    }

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
    for (const mat of this.highlightedSavedEmissive.keys()) {
      mat.emissive.setHex(colorHex);
      mat.emissiveIntensity = 0.055 + pulse * 0.095;
    }

    return this.getObjectTopWorldPos(targetObj);
  }

  private paintInitialCounterCctvScreen(): void {
    const ctx = this.counterCctvCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#071714';
    ctx.fillRect(0, 0, 256, 144);

    for (let y = 0; y < 144; y += 2) {
      ctx.fillStyle = 'rgba(110, 255, 165, 0.06)';
      ctx.fillRect(0, y, 256, 1);
    }

    ctx.strokeStyle = 'rgba(114, 224, 235, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, 6, 244, 132);

    ctx.fillStyle = '#72e0eb';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.fillText('REC - CAM02 [COUNTER]', 12, 22);

    ctx.fillStyle = '#6bff95';
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CCTV FEED STANDBY', 128, 74);

    ctx.fillStyle = '#a8e6cf';
    ctx.font = '9px ui-monospace, monospace';
    ctx.fillText('PRESS [E] OR [C] FOR LIVE FEED', 128, 94);
    ctx.textAlign = 'left';
  }

  private createCurvedCrtScreenMesh(width: number, height: number): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(width, height, 10, 8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const hw = width * 0.5;
    const hh = height * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i) / hw;
      const ny = pos.getY(i) / hh;
      const bulge = Math.max(0, 1 - (nx * nx * 0.55 + ny * ny * 0.55)) * 0.0055;
      pos.setZ(i, bulge);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, this.counterCctvMaterial);
  }

  public getCounterCctvCanvas(): HTMLCanvasElement {
    return this.counterCctvCanvas;
  }

  public markCounterCctvDirty(): void {
    this.counterCctvTexture.needsUpdate = true;
  }

  public setDeskCrtFeed(
    feedTex: THREE.Texture,
    camId: string,
    overlayText: string,
    delayedGlitch: boolean,
    statusTag: string,
    nightVision: boolean
  ): void {
    this.counterCctvMaterial.uniforms.uFeedTex.value = feedTex;
    this.counterCctvMaterial.uniforms.uHasFeed.value = 1.0;
    this.counterCctvMaterial.uniforms.uNightVision.value = nightVision ? 1.0 : 0.0;
    this.counterCctvMaterial.uniforms.uDelayed.value = delayedGlitch ? 1.0 : 0.0;

    const key = `${camId}|${overlayText}|${delayedGlitch ? 1 : 0}|${statusTag}|${nightVision ? 1 : 0}`;
    if (key === this.lastCrtOverlayKey) return;
    this.lastCrtOverlayKey = key;

    const ctx = this.counterCctvCanvas.getContext('2d');
    if (!ctx) return;
    const w = 256;
    const h = 144;
    ctx.clearRect(0, 0, w, h);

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
    const label = `REC ● ${camId} ${modeTag}`;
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

    this.counterCctvTexture.needsUpdate = true;
  }

  public updateCounterCctvLive(
    renderer: THREE.WebGLRenderer,
    cctvRenderer: CCTVRenderer,
    camIndex = 1,
    nightVision = false,
    overlayText = '',
    delayedGlitch = false,
    hooks?: CctvRenderHooks,
    statusTag?: string
  ): void {
    const camDef = this.cctvCameras[camIndex] || this.cctvCameras[0];
    if (!camDef) return;
    cctvRenderer.renderToCanvas(
      renderer,
      this.scene,
      camDef,
      camIndex,
      this.counterCctvCanvas,
      overlayText,
      delayedGlitch,
      hooks,
      statusTag,
      nightVision
    );
    this.markCounterCctvDirty();
  }

  public setRainCctvHidden(hidden: boolean): void {
    this.rainCctvHidden = hidden;
    if (this.rainLines) {
      this.rainLines.visible = this.rainUserVisible && !this.rainCctvHidden;
    }
  }

  private addCollider(minX: number, maxX: number, minZ: number, maxZ: number, id?: string): AABB {
    const box: AABB = { minX, maxX, minZ, maxZ, id, active: true };
    this.colliders.push(box);
    return box;
  }

  private readonly invisibleHitMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    depthTest: false,
  });

  public registerInteractable(entry: StoreInteractable): void {
    const padSpecs: Partial<Record<StoreInteractable['kind'], [number, number, number, number]>> = {
      item: [0.3, 0.3, 0.3, 0.09],
      cash_tray: [0.42, 0.22, 0.36, 0.06],
      scanner: [0.38, 0.26, 0.34, 0.08],
      bag_stand: [0.44, 0.38, 0.38, 0.16],
      reject_bell: [0.26, 0.22, 0.26, 0.06],
      rulebook_prop: [0.38, 0.16, 0.44, 0.03],
      blackout_flashlight: [0.32, 0.2, 0.32, 0.05],
    };
    const pad = padSpecs[entry.kind];
    if (pad) {
      const hitProxy = new THREE.Mesh(
        new THREE.BoxGeometry(pad[0], pad[1], pad[2]),
        this.invisibleHitMat
      );
      hitProxy.position.set(0, pad[3], 0);
      hitProxy.name = `__hit_proxy_${entry.id}`;
      entry.object.add(hitProxy);
    }

    entry.object.userData.interactableId = entry.id;
    entry.object.traverse((child) => {
      child.userData.interactableId = entry.id;
    });
    this.interactables.push(entry);
  }

  private buildShell(): void {
    // Glossy warm cream-ivory porcelain floor tiles reflecting neon rain & chiller LEDs
    const floorMat = new THREE.MeshStandardMaterial({
      map: createFloorTileTexture(),
      roughnessMap: createFloorRoughnessTexture(),
      roughness: 0.32,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 22), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 22),
      new THREE.MeshStandardMaterial({ map: createCeilingTexture(), roughness: 0.85, metalness: 0.02 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3.6;
    this.scene.add(ceiling);

    const wallMat = new THREE.MeshStandardMaterial({
      map: createWallTexture(),
      roughness: 0.78,
      metalness: 0.04,
    });

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 22), wallMat);
    westWall.position.set(-9, 1.8, 0);
    this.scene.add(westWall);
    this.addCollider(-9.3, -8.85, -11, 11, 'wall_west');

    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 22), wallMat);
    eastWall.position.set(9, 1.8, 0);
    this.scene.add(eastWall);
    this.addCollider(8.85, 9.3, -11, 11, 'wall_east');

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(18, 3.6, 0.3), wallMat);
    northWall.position.set(0, 1.8, -11);
    this.scene.add(northWall);
    this.addCollider(-9, 9, -11.3, -10.85, 'wall_north');

    // Exterior storefront fascia & side brick return walls so outside views feel grounded
    const fasciaMat = new THREE.MeshStandardMaterial({ color: 0x16222b, roughness: 0.62, metalness: 0.18 });
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(18.6, 1.45, 0.42), fasciaMat);
    fascia.position.set(0, 3.92, 10.72);
    this.scene.add(fascia);

    // Classic minimarket cyan/teal & crimson illuminated awning stripe across storefront
    const stripeCyan = new THREE.Mesh(
      new THREE.BoxGeometry(18.65, 0.14, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x4ee2f2, emissive: 0x2ab8cc, emissiveIntensity: 0.9 })
    );
    stripeCyan.position.set(0, 3.28, 10.74);
    this.scene.add(stripeCyan);

    const stripeRed = new THREE.Mesh(
      new THREE.BoxGeometry(18.65, 0.09, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xe64848, emissive: 0xa82222, emissiveIntensity: 0.75 })
    );
    stripeRed.position.set(0, 3.42, 10.74);
    this.scene.add(stripeRed);

    const part1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 0.25), wallMat);
    part1.position.set(-6.2, 1.8, -4.8);
    this.scene.add(part1);
    this.addCollider(-9, -3.4, -4.95, -4.65);

    const part2 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.6, 0.25), wallMat);
    part2.position.set(0.4, 1.8, -4.8);
    this.scene.add(part2);
    this.addCollider(-1.6, 2.4, -4.95, -4.65);

    const part3 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.6, 0.25), wallMat);
    part3.position.set(6.6, 1.8, -4.8);
    this.scene.add(part3);
    this.addCollider(4.2, 9.0, -4.95, -4.65);

    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.6, 6.2), wallMat);
    divider.position.set(0.4, 1.8, -7.9);
    this.scene.add(divider);
    this.addCollider(0.25, 0.55, -11, -4.8);
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xc2ecf5, 0x1a262e, 0.44);
    this.scene.add(this.hemiLight);

    // Dedicated crisp overhead spotlight above rotated Checkout Counter (-5.0, 2.85)
    this.counterSpotLight = new THREE.PointLight(0xe4fbff, 14.5, 13.5, 1.4);
    this.counterSpotLight.position.set(-5.0, 3.25, 2.85);
    this.scene.add(this.counterSpotLight);

    const positions: [number, number][] = [
      [-4.8, 6.2],
      [0.0, 6.2],
      [5.2, 6.2],
      [-4.0, 0.2],
      [1.2, 0.2],
      [6.2, 0.2],
      [-1.8, -3.2],
      [4.5, -7.6],
    ];

    const housingGeo = new THREE.BoxGeometry(1.88, 0.05, 0.34);
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x6d7d84, roughness: 0.45, metalness: 0.25 });
    const tubeGeo = new THREE.BoxGeometry(1.8, 0.06, 0.26);

    // Consolidate 8 ceiling fixtures into 4 strategic PointLights (zero cubemap shadow passes)
    const activeLightIndices = new Set([1, 2, 4, 5]);

    positions.forEach(([x, z], idx) => {
      const baseMult = z >= 2.0 ? 1.04 : z >= -1.5 ? 0.86 : 0.58;
      this.ceilingBaseMultipliers.push(baseMult);

      const housing = new THREE.Mesh(housingGeo, housingMat);
      housing.position.set(x, 3.575, z);
      this.scene.add(housing);

      const mat = new THREE.MeshStandardMaterial({
        color: 0xdff9ff,
        emissive: 0x9ceef7,
        emissiveIntensity: 1.45 * baseMult,
      });
      const panel = new THREE.Mesh(tubeGeo, mat);
      panel.position.set(x, 3.535, z);
      this.scene.add(panel);
      this.ceilingPanels.push(mat);

      if (activeLightIndices.has(idx)) {
        const light = new THREE.PointLight(0xd9f7ff, 18.5 * baseMult, 16.5, 1.48);
        light.position.set(x, 3.32, z);
        this.scene.add(light);
        this.ceilingLights.push(light);
        this.ceilingLightForPanel.push(light);
      } else {
        this.ceilingLightForPanel.push(null);
      }
    });

    const addSign = (title: string, sub: string, x: number, y: number, z: number, ry = 0, accent = '#72e0eb') => {
      const tex = createAisleSignTexture(title, sub, accent);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: 0.45,
        roughness: 0.4,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 0.06), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      this.scene.add(mesh);

      // Thin ceiling suspension wires for hanging aisle signs
      if (y < 2.92) {
        const wireMat = new THREE.MeshStandardMaterial({ color: 0x5c6b73, metalness: 0.3, roughness: 0.4 });
        for (const wx of [-0.68, 0.68]) {
          const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 3.6 - y, 6), wireMat);
          wire.position.set(x + wx, y + (3.6 - y) * 0.5, z);
          this.scene.add(wire);
        }
      }
    };
    addSign('AISLE 1', 'TEA · BREAD · RICE', -1.8, 2.85, 2.75);
    addSign('AISLE 2', 'NOODLES · COFFEE · CHIPS', 1.4, 2.85, 2.75);
    addSign('AISLE 3', 'WATER · JUICE · COLD', 4.6, 2.85, 2.75);
    addSign('WAREHOUSE', 'RESTOCK & STAFF ONLY', -2.5, 2.95, -4.64, 0, '#eccb77');
    addSign('SECURITY', 'CCTV & BREAKER', 3.3, 2.95, -4.64, 0, '#ff7b7b');

    this.wallClockSurface = createWallClockSurface();
    const wallClock = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.46, 0.08),
      new THREE.MeshStandardMaterial({
        map: this.wallClockSurface.texture,
        emissiveMap: this.wallClockSurface.texture,
        emissive: 0xffffff,
        emissiveIntensity: 0.65,
      })
    );
    wallClock.position.set(-8.82, 2.65, 5.85);
    wallClock.rotation.y = Math.PI / 2;
    this.scene.add(wallClock);
    this.updateWallClock('00:00', false);

    this.stockLight = new THREE.PointLight(0xd6e8dd, 8.2, 16.5, 1.55);
    this.stockLight.position.set(-0.8, 3.3, -7.8);
    this.scene.add(this.stockLight);

    const centralEmergency = new THREE.PointLight(0xff2e2e, 0, 26, 1.35);
    centralEmergency.position.set(0, 3.15, 2.5);
    this.scene.add(centralEmergency);
    this.emergencyLights.push(centralEmergency);

    const exteriorLight = new THREE.PointLight(0x55d8eb, 19, 19, 1.48);
    exteriorLight.position.set(0, 3.8, 12.6);
    this.scene.add(exteriorLight);
  }

  private buildFrontEntrance(): void {
    const glassTex = createV3RainGlassTexture();
    const glassMat = new THREE.MeshStandardMaterial({
      map: glassTex,
      color: 0x9ad4e4,
      transparent: true,
      opacity: 0.38,
      roughness: 0.09,
      metalness: 0.18,
    });
    const mullionMat = new THREE.MeshStandardMaterial({ color: 0x24333d, roughness: 0.42, metalness: 0.30 });

    // Low tiled kick-wall sill beneath front plate glass windows
    const sillMat = new THREE.MeshStandardMaterial({ color: 0x1a262e, roughness: 0.55, metalness: 0.16 });
    const leftSill = new THREE.Mesh(new THREE.BoxGeometry(7.25, 0.28, 0.24), sillMat);
    leftSill.position.set(-5.4, 0.14, 10.6);
    this.scene.add(leftSill);
    const rightSill = new THREE.Mesh(new THREE.BoxGeometry(7.25, 0.28, 0.24), sillMat);
    rightSill.position.set(5.4, 0.14, 10.6);
    this.scene.add(rightSill);

    const leftWin = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.92, 0.1), glassMat);
    leftWin.position.set(-5.4, 1.74, 10.6);
    this.scene.add(leftWin);
    this.addCollider(-9, -1.8, 10.4, 10.8);

    const rightWin = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.92, 0.1), glassMat);
    rightWin.position.set(5.4, 1.74, 10.6);
    this.scene.add(rightWin);
    this.addCollider(1.8, 9, 10.4, 10.8);

    for (const mx of [-8.8, -7.0, -5.2, -3.5, -1.82, 1.82, 3.5, 5.2, 7.0, 8.8]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.3, 0.18), mullionMat);
      bar.position.set(mx, 1.65, 10.6);
      this.scene.add(bar);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(18, 0.18, 0.2), mullionMat);
    headerBar.position.set(0, 3.15, 10.6);
    this.scene.add(headerBar);

    this.slidingDoorL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.7, 0.09), glassMat);
    this.slidingDoorL.position.set(-0.9, 1.35, 10.6);
    this.scene.add(this.slidingDoorL);

    this.slidingDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.7, 0.09), glassMat);
    this.slidingDoorR.position.set(0.9, 1.35, 10.6);
    this.scene.add(this.slidingDoorR);

    // Subtle dark matte anodized aluminum horizontal door rails (non-emissive)
    const doorRailMat = new THREE.MeshStandardMaterial({
      color: 0x243038,
      emissive: 0x000000,
      roughness: 0.48,
      metalness: 0.26,
    });
    const barL = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.022, 0.098), doorRailMat);
    barL.position.set(0, -0.1, 0);
    this.slidingDoorL.add(barL);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.022, 0.098), doorRailMat);
    barR.position.set(0, -0.1, 0);
    this.slidingDoorR.add(barR);

    this.addCollider(-1.8, 1.8, 10.35, 10.85, 'front_door_barrier');

    // Red Illuminated EXIT Sign mounted above front sliding doors at (0, 3.18, 10.38)
    const exitTex = createExitSignTexture();
    const exitSignGroup = new THREE.Group();
    exitSignGroup.position.set(0, 3.18, 10.38);
    const exitHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.24, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x1d262d, roughness: 0.42, metalness: 0.28 })
    );
    const exitFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.19),
      new THREE.MeshStandardMaterial({
        map: exitTex,
        emissiveMap: exitTex,
        emissive: 0xff4b4b,
        emissiveIntensity: 1.25,
        roughness: 0.25,
      })
    );
    exitFace.position.z = -0.037;
    exitFace.rotation.y = Math.PI;
    exitSignGroup.add(exitHousing, exitFace);
    this.scene.add(exitSignGroup);

    // Damp Dark Ribbed Rubber Entrance Mat + Wet Rainwater Floor Sheen Decals (z = 8.6..10.3)
    const entMat = new THREE.Mesh(
      new THREE.PlaneGeometry(2.9, 1.35),
      new THREE.MeshStandardMaterial({
        map: createEntranceMatTexture(),
        roughness: 0.86,
        metalness: 0.06,
      })
    );
    entMat.rotation.x = -Math.PI / 2;
    entMat.position.set(0, 0.007, 9.58);
    this.scene.add(entMat);

    const puddleTex = createWetPuddleTexture('140, 224, 242');
    const puddleMat = new THREE.MeshStandardMaterial({
      map: puddleTex,
      transparent: true,
      opacity: 0.36,
      roughness: 0.06,
      metalness: 0.28,
      depthWrite: false,
    });
    for (const [px, pz, sx, sz] of [
      [0.12, 8.72, 1.45, 0.92],
      [-0.78, 8.38, 0.95, 0.68],
      [0.92, 9.02, 1.05, 0.76],
    ] as [number, number, number, number][]) {
      const sheen = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), puddleMat);
      sheen.rotation.x = -Math.PI / 2;
      sheen.position.set(px, 0.005, pz);
      this.scene.add(sheen);
    }

    // Compact yellow A-frame CAUTION WET FLOOR sign tucked neatly beside entrance
    const coneGroup = new THREE.Group();
    coneGroup.position.set(2.35, 0, 9.75);
    coneGroup.rotation.y = -0.42;
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe2b622, roughness: 0.42 });
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.58, 0.024), yellowMat);
    legA.position.set(0, 0.28, 0.09);
    legA.rotation.x = -0.16;
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.58, 0.024), yellowMat);
    legB.position.set(0, 0.28, -0.09);
    legB.rotation.x = 0.16;
    coneGroup.add(legA, legB);
    this.scene.add(coneGroup);

    const lockGroup = new THREE.Group();
    lockGroup.position.set(-2.05, 1.32, 10.35);
    lockGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.08), mullionMat));
    this.doorLockLed = new THREE.MeshStandardMaterial({
      color: 0x55ff99,
      emissive: 0x33dd77,
      emissiveIntensity: 1.5,
    });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.09), this.doorLockLed);
    led.position.y = 0.08;
    lockGroup.add(led);
    this.scene.add(lockGroup);
    this.registerInteractable({ id: 'front_door', object: lockGroup, range: 2.8, kind: 'front_door' });

    const signTex = createNeonSignTexture();
    this.neonSignMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 1.1,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.5, 0.25), this.neonSignMat);
    sign.position.set(0, 3.85, 11.15);
    this.scene.add(sign);
  }

  private buildCheckoutCounter(): void {
    // V4.0 Rotated Checkout Counter at (-5.0, 0, 2.85), rotated 180 deg so player behind it at z=1.65 faces +Z Entrance & Aisles!
    const counterProp = spawnProp('prop_checkout_counter', { receiveShadow: true });
    counterProp.position.set(-5.0, 0, 2.85);
    counterProp.rotation.y = Math.PI;
    this.scene.add(counterProp);
    this.addCollider(-6.85, -3.15, 2.42, 3.28, 'checkout_counter');

    // Anti-fatigue rubber mat behind counter (at z = 1.75 where clerk stands)
    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.1),
      new THREE.MeshStandardMaterial({ map: createAntiFatigueMatTexture(), roughness: 0.88 })
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(-5.0, 0.008, 1.75);
    this.scene.add(mat);

    // Enclosed Under-Counter Safe Cabinet with Horizontal Louver Slats (hide_alcove at x=-5.0, z=2.45)
    const hideHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.82, 0.28),
      new THREE.MeshBasicMaterial({
        color: 0x05090d,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    hideHitbox.position.set(-5.0, 0.44, 2.45);
    this.scene.add(hideHitbox);
    this.registerInteractable({ id: 'hide_alcove', object: hideHitbox, range: 2.8, kind: 'hide_alcove' });

    this.buildUnderCounterCubbyDetails();

    // Bi-Optic Laser Barcode Scanner (.glb)
    const scannerGroup = spawnProp('prop_barcode_scanner');
    scannerGroup.position.set(-5.55, 1.02, 2.85);
    scannerGroup.rotation.y = Math.PI;
    this.scene.add(scannerGroup);
    this.registerInteractable({ id: 'scanner', object: scannerGroup, range: 2.8, kind: 'scanner' });

    // Sculpted POS Cash Register (.glb) + Live Dynamic Price Readout (facing -Z toward player)
    const regGroup = spawnProp('prop_pos_register');
    regGroup.position.set(-4.75, 1.02, 2.88);
    regGroup.rotation.y = Math.PI;
    this.registerLed = new THREE.MeshStandardMaterial({
      color: 0xff5555,
      emissive: 0xaa2222,
      emissiveIntensity: 1.3,
    });
    this.registerScreenSurface = createDynamicScreenSurface(256, 128);
    const posScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.16),
      new THREE.MeshStandardMaterial({
        map: this.registerScreenSurface.texture,
        emissiveMap: this.registerScreenSurface.texture,
        emissive: 0xffffff,
        emissiveIntensity: 0.88,
      })
    );
    posScreen.position.set(0, 0.34, 0.16);
    posScreen.rotation.x = -0.22;
    regGroup.add(posScreen);
    this.scene.add(regGroup);
    this.updateRegisterDisplay('$0.00', 'OFFLINE');
    this.registerInteractable({ id: 'register', object: regGroup, range: 2.9, kind: 'register' });

    // Polite Refusal Flip Placard (Astra V4 prop_polite_placard.glb with PlacardHinge) on right side of counter
    this.maintenancePlacardGroup = spawnProp('prop_polite_placard', { receiveShadow: true });
    this.maintenancePlacardGroup.position.set(-5.98, 1.02, 3.04);
    this.maintenancePlacardGroup.rotation.y = Math.PI;
    this.scene.add(this.maintenancePlacardGroup);

    // Desk Bell / Polite Service Bell on counter
    const rejectBell = spawnProp('prop_service_bell');
    rejectBell.position.set(-6.15, 1.02, 2.76);
    this.scene.add(rejectBell);
    this.registerInteractable({ id: 'reject_bell', object: rejectBell, range: 2.9, kind: 'reject_bell' });

    const serviceBell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.09, 0.07, 16),
      new THREE.MeshStandardMaterial({ color: 0xd9c27e, roughness: 0.35, metalness: 0.3 })
    );
    serviceBell.position.set(-6.52, 1.055, 2.66);
    this.scene.add(serviceBell);
    this.registerInteractable({ id: 'service_bell', object: serviceBell, range: 2.8, kind: 'service_bell' });

    // Plastic Bag Stand + Expanding Penguin Mart T-Shirt Grocery Bag (.glb)
    const bagGroup = new THREE.Group();
    bagGroup.position.set(-6.68, 1.02, 2.95);
    bagGroup.rotation.y = Math.PI;
    bagGroup.add(spawnProp('prop_bag_stand'));
    this.plasticBagGroup = spawnProp('prop_plastic_bag');
    this.plasticBagGroup.position.set(0, 0.02, 0);
    this.plasticBagGroup.scale.set(0.75, 0.75, 0.75);
    // Subtle Penguin Mart emblem print on plastic bag front
    const bagLogoCanvas = document.createElement('canvas');
    bagLogoCanvas.width = 128;
    bagLogoCanvas.height = 128;
    const blctx = bagLogoCanvas.getContext('2d')!;
    blctx.clearRect(0, 0, 128, 128);
    drawPenguinEmblem(blctx, 64, 64, 48);
    const bagLogoTex = new THREE.CanvasTexture(bagLogoCanvas);
    bagLogoTex.colorSpace = THREE.SRGBColorSpace;
    const bagLogoDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.14),
      new THREE.MeshBasicMaterial({ map: bagLogoTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    bagLogoDecal.position.set(0, 0.16, 0.095);
    this.plasticBagGroup.add(bagLogoDecal);
    bagGroup.add(this.plasticBagGroup);
    this.scene.add(bagGroup);
    this.registerInteractable({ id: 'bag_stand', object: bagGroup, range: 2.9, kind: 'bag_stand' });

    // Customer Shopping Basket on Customer Side (+Z) of Counter (.glb)
    this.counterBasketGroup = spawnProp('prop_shopping_basket');
    this.counterBasketGroup.position.set(-5.65, 1.02, 3.22);
    this.counterBasketGroup.rotation.y = Math.PI;
    this.counterBasketGroup.visible = false;
    this.scene.add(this.counterBasketGroup);

    // V5 Cursed Wet Hair & Dark Ichor Clump inside counter shopping basket (.glb)
    this.counterWetClumpProp = spawnProp('prop_anomaly_wet_clump');
    this.counterWetClumpProp.position.set(-5.65, 1.042, 3.22);
    this.counterWetClumpProp.rotation.y = 0.24;
    this.counterWetClumpProp.visible = false;
    this.scene.add(this.counterWetClumpProp);

    // V5 Diegetic Emergency Guard Flashlight on clerk side of counter (.glb)
    this.blackoutFlashlightProp = spawnProp('prop_blackout_flashlight', { receiveShadow: true });
    this.blackoutFlashlightProp.position.set(-6.38, 1.067, 2.52);
    this.blackoutFlashlightProp.rotation.y = 0.36;
    this.scene.add(this.blackoutFlashlightProp);
    this.registerInteractable({
      id: 'blackout_flashlight',
      object: this.blackoutFlashlightProp,
      range: 2.5,
      kind: 'blackout_flashlight',
    });

    // Payment Tray: Crisp Cash Notes vs. Wet Dark Leaf Money (.glb) + UV Fluorescent Verification Overlay
    this.cashTrayGroup = new THREE.Group();
    this.cashTrayGroup.position.set(-5.12, 1.025, 3.25);
    this.cashTrayGroup.visible = false;
    const trayPlate = spawnProp('prop_cash_tray');
    this.cashNotesMesh = spawnProp('prop_cash_notes');
    this.cashNotesMesh.position.y = 0.015;
    this.cashNotesMesh.visible = false;
    this.leafMoneyMesh = spawnProp('prop_leaf_money_blood');
    this.leafMoneyMesh.position.y = 0.015;
    this.leafMoneyMesh.visible = false;

    // UV fluorescent cyan Penguin watermark glow (real bills) vs crimson spirit vein glow (cursed leaf)
    const uvRealCanvas = document.createElement('canvas');
    uvRealCanvas.width = 128;
    uvRealCanvas.height = 64;
    const urctx = uvRealCanvas.getContext('2d')!;
    urctx.clearRect(0, 0, 128, 64);
    drawPenguinEmblem(urctx, 64, 32, 24);
    const uvRealTex = new THREE.CanvasTexture(uvRealCanvas);
    uvRealTex.colorSpace = THREE.SRGBColorSpace;
    this.uvCashGlowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.09),
      new THREE.MeshBasicMaterial({ map: uvRealTex, transparent: true, opacity: 0.95 })
    );
    this.uvCashGlowMesh.rotation.x = -Math.PI / 2;
    this.uvCashGlowMesh.position.y = 0.036;
    this.uvCashGlowMesh.visible = false;

    this.cashTrayGroup.add(trayPlate, this.cashNotesMesh, this.leafMoneyMesh, this.uvCashGlowMesh);
    this.scene.add(this.cashTrayGroup);
    this.registerInteractable({ id: 'cash_tray', object: this.cashTrayGroup, range: 2.9, kind: 'cash_tray' });

    // Countertop Security CRT Monitor (.glb) + LIVE 3D Curved Screen Plane facing player at (-5.0, 1.65)
    const counterCctv = spawnProp('prop_cctv_crt');
    counterCctv.position.set(-3.38, 1.02, 2.86);
    counterCctv.rotation.y = Math.PI - 0.36;

    const liveCrtScreen = this.createCurvedCrtScreenMesh(0.404, 0.244);
    liveCrtScreen.position.set(0, 0.288, 0.194);
    counterCctv.add(liveCrtScreen);

    this.scene.add(counterCctv);
    this.registerInteractable({ id: 'counter_cctv', object: counterCctv, range: 3.1, kind: 'counter_cctv' });

    // Two interactive physical bezel buttons mounted right on the CRT lower control strip
    const camBtnMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.026, 0.016),
      new THREE.MeshStandardMaterial({
        color: 0x48d8eb,
        emissive: 0x186b78,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      })
    );
    camBtnMesh.position.set(-0.068, 0.100, 0.198);
    counterCctv.add(camBtnMesh);
    this.registerInteractable({ id: 'counter_cctv_cam', object: camBtnMesh, range: 3.1, kind: 'counter_cctv' });

    const nvBtnMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.026, 0.016),
      new THREE.MeshStandardMaterial({
        color: 0x58ff8a,
        emissive: 0x1e8a3e,
        emissiveIntensity: 1.1,
        roughness: 0.3,
      })
    );
    nvBtnMesh.position.set(0.038, 0.100, 0.198);
    counterCctv.add(nvBtnMesh);
    this.registerInteractable({ id: 'counter_cctv_nv', object: nvBtnMesh, range: 3.1, kind: 'counter_cctv' });

    // Receipt Printer (.glb) + Scare 1 Hidden Tiny Pale-Grey Hand
    const printerGroup = new THREE.Group();
    printerGroup.position.set(-4.18, 1.02, 2.85);
    printerGroup.rotation.y = Math.PI;
    const printerModel = spawnProp('prop_receipt_printer', { receiveShadow: true });
    printerGroup.add(printerModel);

    this.receiptHand = spawnProp('prop_cursed_receipt_hand');
    this.receiptHand.visible = false;
    printerGroup.add(this.receiptHand);
    this.scene.add(printerGroup);
    this.registerInteractable({ id: 'receipt_printer', object: printerGroup, range: 2.8, kind: 'receipt_printer' });

    // Clerk #13's Laminated Night Shift Survival Rules Sheet beside CRT monitor
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.30, 0.025, 0.38),
      new THREE.MeshStandardMaterial({
        color: 0xf2eee2,
        emissive: 0x451212,
        emissiveIntensity: 0.35,
        roughness: 0.65,
      })
    );
    book.position.set(-3.86, 1.032, 2.66);
    const stampStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.008, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xcc2222, emissive: 0x881111, emissiveIntensity: 0.5 })
    );
    stampStripe.position.set(0, 0.015, -0.09);
    book.add(stampStripe);
    this.scene.add(book);
    this.registerInteractable({ id: 'rulebook_prop', object: book, range: 3.1, kind: 'rulebook_prop' });

    // Red Employee Landline Phone (.glb) & Vintage Radio on West credenza (clear of z=1.65 walkway!)
    const radioShelf = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.95, 1.55),
      new THREE.MeshStandardMaterial({ color: 0x24333b, roughness: 0.62, metalness: 0.12 })
    );
    radioShelf.position.set(-8.45, 0.475, 0.50);
    this.scene.add(radioShelf);
    this.addCollider(-8.9, -8.0, -0.28, 1.28);

    const phone = spawnProp('prop_store_phone');
    phone.position.set(-8.35, 0.95, 0.95);
    phone.rotation.y = Math.PI / 2;
    this.scene.add(phone);
    this.registerInteractable({ id: 'store_phone', object: phone, range: 3.0, kind: 'store_phone' });

    const radio = spawnProp('prop_vintage_radio');
    radio.position.set(-8.35, 0.95, 0.15);
    radio.rotation.y = Math.PI / 2;
    this.radioDialMat = new THREE.MeshStandardMaterial({
      color: 0xffaa33,
      emissive: 0xff8811,
      emissiveIntensity: 0,
      roughness: 0.35,
    });
    const radioGlowDial = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.02), this.radioDialMat);
    radioGlowDial.position.set(0, 0.14, 0.11);
    radio.add(radioGlowDial);
    this.scene.add(radio);
    this.registerInteractable({ id: 'vintage_radio', object: radio, range: 3.0, kind: 'vintage_radio' });

    // Employee Badge (#14 Lin Mo) on counter
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.02, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x5bc6d6, emissive: 0x1b4d57, emissiveIntensity: 0.5 })
    );
    badge.position.set(-3.86, 1.03, 3.08);
    this.scene.add(badge);
    this.registerInteractable({ id: 'employee_badge', object: badge, range: 2.8, kind: 'employee_badge' });

    // Sticky note reminder on counter back edge (facing -Z player)
    const note = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.24),
      new THREE.MeshStandardMaterial({
        map: createStickyNoteTexture(['[V] UV CHECK', '[R] MAINTENANCE', '[H] HIDE CABINET']),
        roughness: 0.85,
      })
    );
    note.position.set(-4.75, 0.86, 2.38);
    note.rotation.y = Math.PI;
    this.scene.add(note);

    // Manager Verification Terminal along West Wall behind counter (clear of Time Clock!)
    const termGroup = new THREE.Group();
    termGroup.position.set(-8.4, 1.0, -1.45);
    const termDesk = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.0, 2.15),
      new THREE.MeshStandardMaterial({ color: 0x2a3b44, roughness: 0.62 })
    );
    termDesk.position.set(0, -0.5, 0.15);

    const lcdGroup = new THREE.Group();
    lcdGroup.position.set(-0.02, 0, -0.25);
    lcdGroup.rotation.y = Math.PI / 2;

    const lcdChassisMat = new THREE.MeshStandardMaterial({
      color: 0x182128,
      roughness: 0.44,
      metalness: 0.24,
    });
    const lcdBase = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.016, 0.15), lcdChassisMat);
    lcdBase.position.set(0, 0.008, 0);
    const lcdNeck = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.14, 0.028), lcdChassisMat);
    lcdNeck.position.set(0, 0.078, -0.028);

    const lcdPanel = new THREE.Group();
    lcdPanel.position.set(0, 0.215, 0);
    lcdPanel.rotation.x = -0.08;
    const lcdBezel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.03), lcdChassisMat);
    const ledgerTex = createManagerLedgerScreenTexture();
    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.408, 0.244),
      new THREE.MeshStandardMaterial({
        map: ledgerTex,
        emissiveMap: ledgerTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.78,
        roughness: 0.2,
      })
    );
    lcdScreen.position.z = 0.016;
    const lcdPwrLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.006, 0.006),
      new THREE.MeshStandardMaterial({ color: 0x4cff94, emissive: 0x22cc66, emissiveIntensity: 1.1 })
    );
    lcdPwrLed.position.set(0.185, -0.128, 0.016);
    lcdPanel.add(lcdBezel, lcdScreen, lcdPwrLed);

    const kbBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.014, 0.118), lcdChassisMat);
    kbBody.position.set(-0.02, 0.008, 0.155);
    kbBody.rotation.x = 0.05;
    const kbKeys = new THREE.Mesh(
      new THREE.BoxGeometry(0.31, 0.008, 0.088),
      new THREE.MeshStandardMaterial({ color: 0x25323c, roughness: 0.62 })
    );
    kbKeys.position.set(-0.02, 0.016, 0.155);
    kbKeys.rotation.x = 0.05;
    const mouseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.092), lcdChassisMat);
    mouseMesh.position.set(0.21, 0.01, 0.155);

    lcdGroup.add(lcdBase, lcdNeck, lcdPanel, kbBody, kbKeys, mouseMesh);
    termGroup.add(termDesk, lcdGroup);
    this.scene.add(termGroup);
    this.addCollider(-8.9, -7.95, -2.4, -0.35);
    this.registerInteractable({ id: 'manager_terminal', object: termGroup, range: 3.0, kind: 'manager_terminal' });

    // Glowing Emerald Wall Punch-Card Time Clock (Astra V4 prop_time_clock_wall.glb) at (-8.68, 1.48, 2.55)
    const clockGroup = new THREE.Group();
    clockGroup.position.set(-8.68, 1.48, 2.55);
    clockGroup.rotation.y = Math.PI / 2;

    const clockProp = spawnProp('prop_time_clock_wall', { receiveShadow: true });
    clockGroup.add(clockProp);
    this.scene.add(clockGroup);
    this.registerInteractable({ id: 'time_clock', object: clockGroup, range: 3.4, kind: 'time_clock' });

    // Warm Vertical Wood-Slat Accent Panel behind West counter & hot-food zone for cozy 24H CN store feel
    const woodSlatMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.58, metalness: 0.05 });
    const woodBackMat = new THREE.MeshStandardMaterial({ color: 0x221914, roughness: 0.78 });
    const woodBack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.35, 3.8), woodBackMat);
    woodBack.position.set(-8.84, 1.95, 7.85);
    this.scene.add(woodBack);
    for (let z = 6.05; z <= 9.65; z += 0.14) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.32, 0.065), woodSlatMat);
      slat.position.set(-8.81, 1.95, z);
      this.scene.add(slat);
    }

    // Front Glass Window Dining Bar Set (Astra V4 prop_window_bar_set.glb, width=2.40m, topY=0.95m) + Warm Pendant Light!
    const windowBar = spawnProp('prop_window_bar_set', { castShadow: false, receiveShadow: true });
    windowBar.position.set(-5.1, 0, 9.95);
    windowBar.rotation.y = 0;
    this.scene.add(windowBar);
    this.addCollider(-6.35, -3.85, 9.45, 10.35, 'window_bar_set');

    const pendantCord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1.32, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.5 })
    );
    pendantCord.position.set(-5.1, 2.94, 9.95);
    const pendantShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.18, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x1a2630, roughness: 0.4, metalness: 0.28, side: THREE.DoubleSide })
    );
    pendantShade.position.set(-5.1, 2.24, 9.95);
    const pendantBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xffbe55, emissiveIntensity: 2.2 })
    );
    pendantBulb.position.set(-5.1, 2.18, 9.95);
    this.scene.add(pendantCord, pendantShade, pendantBulb);

    // Tutorial Glowing Cyan Floor Guide Dots (6 reusable dots)
    const dotGeo = new THREE.CircleGeometry(0.085, 16);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0x6ce6f2,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 6; i++) {
      const dot = new THREE.Mesh(dotGeo, dotMat.clone());
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(-5.0, 0.025, 1.65);
      dot.visible = false;
      this.scene.add(dot);
      this.tutorialGuideDots.push(dot);
    }
  }

  private buildUnderCounterCubbyDetails(): void {
    // Enclosed Under-Counter Safe Cabinet at (-5.0, 0, 2.85) with Horizontal Louver Slats on +Z front!
    const cubbyGroup = new THREE.Group();
    cubbyGroup.position.set(-5.0, 0, 2.85);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x18232b, roughness: 0.72, metalness: 0.08 });
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x1f2d37, roughness: 0.64, metalness: 0.12 });

    // Left & Right enclosed cabinet side walls + top ceiling framing louver view cleanly
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.90, 0.96), woodMat);
    leftWall.position.set(-0.64, 0.45, 0.14);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.90, 0.96), woodMat);
    rightWall.position.set(0.64, 0.45, 0.14);
    const topShelf = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.05, 0.96), woodMat);
    topShelf.position.set(0, 0.88, 0.14);
    cubbyGroup.add(leftWall, rightWall, topShelf);

    // Front +Z Horizontal Louver Slats at z = +0.58 (proud of counter front apron) with crisp 0.058m viewing slits!
    const slatCount = 7;
    for (let i = 0; i < slatCount; i++) {
      const y = 0.08 + i * 0.112;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.036, 0.022), slatMat);
      slat.position.set(0, y, 0.58);
      slat.rotation.x = -0.15;
      cubbyGroup.add(slat);
    }

    // Small interior side drop-safe & receipt roll tucked to the left out of sightline
    const safeBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.32, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x25323b, roughness: 0.45, metalness: 0.28 })
    );
    safeBody.position.set(-0.46, 0.16, -0.18);
    cubbyGroup.add(safeBody);

    this.scene.add(cubbyGroup);
  }

  private buildBackCounterAndWallDetails(): void {
    // 1. BACK-COUNTER TOBACCO & NIGHT-MEDS DISPLAY CABINETS (West wall x = -8.85, z = 3.35..6.15)
    const cabFrameMat = new THREE.MeshStandardMaterial({ color: 0x19242c, roughness: 0.5, metalness: 0.22 });
    const shelfLipMat = new THREE.MeshStandardMaterial({ color: 0x38505c, roughness: 0.42, metalness: 0.25 });

    // Overhead wide Tobacco Rack directly behind checkout counter (z = 4.60..6.15, y = 1.50..2.34)
    const upperCab = new THREE.Group();
    upperCab.position.set(-8.69, 1.92, 5.38);
    const upperShell = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 1.56), cabFrameMat);
    upperCab.add(upperShell);

    const tobHeaderTex = createHeaderBannerTexture(
      'TOBACCO · COUNTER GOODS',
      'ID REQUIRED · NIGHT MEDS',
      '#0b1b24',
      '#5ee4f5'
    );
    const tobHeader = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.18),
      new THREE.MeshStandardMaterial({
        map: tobHeaderTex,
        emissiveMap: tobHeaderTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.8,
      })
    );
    tobHeader.position.set(0.145, 0.32, 0);
    tobHeader.rotation.y = Math.PI / 2;
    upperCab.add(tobHeader);

    for (const sy of [-0.32, -0.14, 0.04]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 1.48), shelfLipMat);
      shelf.position.set(0.04, sy, 0);
      upperCab.add(shelf);
    }
    this.scene.add(upperCab);

    // Companion floor-standing Counter Goods & Medicine Cabinet (z = 3.35..4.48, y = 0..2.35)
    const tallCab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.35, 1.12), cabFrameMat);
    tallCab.position.set(-8.64, 1.175, 3.92);
    this.scene.add(tallCab);
    this.addCollider(-8.9, -8.35, 3.34, 4.5);

    // Multi-SKU textured tobacco & night-meds packaging across both cabinets (4 compact instanced batches)
    const tobSkus = [
      {
        geo: new THREE.BoxGeometry(0.056, 0.102, 0.032),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'FROST',
            subtitle: 'MENTHOL',
            baseColor: '#253545',
            bandColor: '#16212c',
            accentColor: '#4e8a88',
            style: 'tobacco',
          }),
          roughness: 0.46,
          metalness: 0.06,
        }),
        h: 0.102,
      },
      {
        geo: new THREE.BoxGeometry(0.058, 0.096, 0.034),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'CROWN',
            subtitle: 'CLASSIC',
            baseColor: '#7a2c2b',
            bandColor: '#4c1a19',
            accentColor: '#c9a659',
            style: 'tobacco',
          }),
          roughness: 0.48,
          metalness: 0.06,
        }),
        h: 0.096,
      },
      {
        geo: new THREE.BoxGeometry(0.082, 0.088, 0.046),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'NIGHT',
            subtitle: 'RELIEF',
            baseColor: '#ece9df',
            bandColor: '#2a5a68',
            accentColor: '#4f9c92',
            style: 'meds',
          }),
          roughness: 0.44,
          metalness: 0.04,
        }),
        h: 0.088,
      },
      {
        geo: new THREE.BoxGeometry(0.072, 0.076, 0.038),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'HERB',
            subtitle: 'THROAT',
            baseColor: '#dfe5dc',
            bandColor: '#365947',
            accentColor: '#b88b3a',
            style: 'meds',
          }),
          roughness: 0.46,
          metalness: 0.05,
        }),
        h: 0.076,
      },
    ];
    const tobPlacements: [number, number, number, number][][] = [[], [], [], []];
    for (const [ri, shelfY] of [1.61, 1.79, 1.97].entries()) {
      for (let i = 0; i < 16; i++) {
        const skuIdx = (i + ri) % 2; // Upper glass cabinet: realistic tobacco packs
        const h = tobSkus[skuIdx].h;
        tobPlacements[skuIdx].push([-8.58, shelfY + h * 0.5, 4.70 + i * 0.088, 0.96 + ((i * 3) % 5) * 0.015]);
      }
    }
    for (const [ri, shelfY] of [1.10, 1.37, 1.64, 1.91].entries()) {
      for (let i = 0; i < 10; i++) {
        const skuIdx = 2 + ((i + ri) % 2); // Companion cabinet: night-meds & throat lozenge boxes
        const h = tobSkus[skuIdx].h;
        tobPlacements[skuIdx].push([-8.44, shelfY + h * 0.5, 3.46 + i * 0.095, 0.95 + ((i * 7) % 4) * 0.02]);
      }
    }
    const dummy = new THREE.Object3D();
    tobSkus.forEach((sku, skuIdx) => {
      const coords = tobPlacements[skuIdx];
      if (coords.length === 0) return;
      const inst = new THREE.InstancedMesh(sku.geo, sku.mat, coords.length);
      coords.forEach(([px, py, pz, s], idx) => {
        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, Math.PI / 2 + ((idx % 3) - 1) * 0.03, 0);
        dummy.scale.set(1, s, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    });

    // Protective glass cover over upper tobacco shelves
    const tobGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 0.56),
      new THREE.MeshStandardMaterial({
        color: 0x9adcf0,
        transparent: true,
        opacity: 0.2,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    tobGlass.position.set(-8.545, 1.84, 5.38);
    tobGlass.rotation.y = Math.PI / 2;
    this.scene.add(tobGlass);

    // 2. HOT-FOOD BAR CREDENZA + STEAMED BUN WARMER + ASTRA V4 ODEN STEAMER + 24H HOT COFFEE DISPENSER (x = -8.42, z = 7.20..9.05)
    const hotFoodBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.95, 2.05),
      new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.62, metalness: 0.1 })
    );
    hotFoodBase.position.set(-8.45, 0.475, 8.12);
    this.scene.add(hotFoodBase);
    this.addCollider(-8.9, -8.0, 7.1, 9.15, 'hot_food_bar');

    // Astra V4 Oden Steamer (.glb) right between Bun Warmer & Coffee Dispenser with warm golden glow!
    const odenSteamer = spawnProp('prop_oden_steamer', { receiveShadow: true });
    odenSteamer.position.set(-8.42, 0.95, 8.12);
    odenSteamer.rotation.y = Math.PI / 2;
    this.scene.add(odenSteamer);

    // Steamed Bun / Nikuman Warm Showcase (z = 7.42)
    const bunWarmer = new THREE.Group();
    bunWarmer.position.set(-8.42, 0.95, 7.42);
    const warmerBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.09, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xb82828, roughness: 0.42, metalness: 0.2 })
    );
    warmerBase.position.y = 0.045;
    const warmerRoof = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.08, 0.5),
      new THREE.MeshStandardMaterial({
        color: 0xd93829,
        emissive: 0x6e1810,
        emissiveIntensity: 0.55,
        roughness: 0.38,
      })
    );
    warmerRoof.position.y = 0.54;
    const warmCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.4, 0.42),
      new THREE.MeshStandardMaterial({
        color: 0xffcf75,
        emissive: 0xff9b26,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.34,
        roughness: 0.14,
      })
    );
    warmCore.position.y = 0.29;
    bunWarmer.add(warmerBase, warmerRoof, warmCore);

    // 9 plump steamed buns on 3 warm wire tiers
    const bunGeo = new THREE.SphereGeometry(0.042, 12, 8);
    bunGeo.scale(1, 0.68, 1);
    const bunMat = new THREE.MeshStandardMaterial({
      color: 0xfbf4e4,
      emissive: 0x4a2c0a,
      emissiveIntensity: 0.25,
      roughness: 0.68,
    });
    for (let tier = 0; tier < 3; tier++) {
      const rack = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.012, 0.38),
        new THREE.MeshStandardMaterial({ color: 0xc8d0d4, metalness: 0.3, roughness: 0.3 })
      );
      rack.position.y = 0.15 + tier * 0.12;
      bunWarmer.add(rack);
      for (let b = -1; b <= 1; b++) {
        const bun = new THREE.Mesh(bunGeo, bunMat);
        bun.position.set(0.02, 0.175 + tier * 0.12, b * 0.11);
        bunWarmer.add(bun);
      }
    }
    this.scene.add(bunWarmer);

    // Commercial Hot Coffee Dispenser + Stacked Paper Cups (z = 8.66)
    const coffeeGroup = new THREE.Group();
    coffeeGroup.position.set(-8.42, 0.95, 8.66);
    const machineBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.58, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x1b2228, roughness: 0.38, metalness: 0.28 })
    );
    machineBody.position.y = 0.29;
    const coffeePanelTex = createHeaderBannerTexture('24H FRESH COFFEE', 'HOT AMERICANO · LATTE', '#140c08', '#ffad42');
    const coffeePanel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.15),
      new THREE.MeshStandardMaterial({
        map: coffeePanelTex,
        emissiveMap: coffeePanelTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.85,
      })
    );
    coffeePanel.position.set(0.215, 0.46, 0);
    coffeePanel.rotation.y = Math.PI / 2;
    const dripTray = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.03, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x8d9aa2, metalness: 0.3, roughness: 0.28 })
    );
    dripTray.position.set(0.24, 0.02, 0);
    coffeeGroup.add(machineBody, coffeePanel, dripTray);

    // Stacked takeaway cups beside machine
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xeae2d2, roughness: 0.6 });
    for (let s = 0; s < 2; s++) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.24 + s * 0.06, 12), cupMat);
      stack.position.set(0.1, 0.12 + s * 0.03, 0.31 + s * 0.11);
      coffeeGroup.add(stack);
    }
    this.scene.add(coffeeGroup);

    // 3. MOUNT GEMINI BILINGUAL CN/EN PENGUIN MART STORE POSTERS (2x4 ATLAS)
    const posterAtlasTex = new THREE.TextureLoader().load('./media/tex_store_posters_cn_atlas.webp');
    posterAtlasTex.colorSpace = THREE.SRGBColorSpace;
    posterAtlasTex.anisotropy = 8;

    const sharedPosterMat = new THREE.MeshStandardMaterial({
      map: posterAtlasTex,
      roughness: 0.6,
      metalness: 0.02,
    });
    const sharedFrameGeo = new THREE.BoxGeometry(1.23, 0.64, 0.02);
    const sharedFrameMat = new THREE.MeshStandardMaterial({
      color: 0x1b242c,
      roughness: 0.52,
      metalness: 0.18,
    });

    const addAtlasPoster = (
      col: 0 | 1,
      rowFromTop: 0 | 1 | 2 | 3,
      x: number,
      y: number,
      z: number,
      ry: number
    ) => {
      const pad = 0.004;
      const u0 = col * 0.5 + pad;
      const u1 = (col + 1) * 0.5 - pad;
      const v1 = 1.0 - rowFromTop * 0.25 - pad;
      const v0 = 1.0 - (rowFromTop + 1) * 0.25 + pad;

      const geo = new THREE.PlaneGeometry(1.18, 0.59);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        const su = uv.getX(i);
        const sv = uv.getY(i);
        uv.setXY(i, u0 + su * (u1 - u0), v0 + sv * (v1 - v0));
      }
      uv.needsUpdate = true;

      const posterGroup = new THREE.Group();
      posterGroup.position.set(x, y, z);
      posterGroup.rotation.y = ry;

      const frameMesh = new THREE.Mesh(sharedFrameGeo, sharedFrameMat);
      const printMesh = new THREE.Mesh(geo, sharedPosterMat);
      printMesh.position.z = 0.012;

      posterGroup.add(frameMesh, printMesh);
      this.scene.add(posterGroup);
    };

    // 1. NIGHT SHIFT ROSTER / ANTI-COUNTERFEIT (shifted cleanly above Time Clock at z=2.55 so zero overlap!)
    addAtlasPoster(0, 2, -8.83, 2.26, 2.55, Math.PI / 2);
    // 2. MI PEDAS (West wall mid-aisle)
    addAtlasPoster(1, 0, -8.83, 1.92, -0.35, Math.PI / 2);
    // 3. CCTV 24 JAM (West wall back section)
    addAtlasPoster(0, 1, -8.83, 1.92, -3.15, Math.PI / 2);
    // 4. RAK ROKOK · 21+ (West wall above/beside Tobacco & Counter Goods cabinet)
    addAtlasPoster(1, 2, -8.83, 2.68, 4.25, Math.PI / 2);
    // 5. KOPI MALAM (West wall right above 24H Coffee Dispenser & Bun Warmer)
    addAtlasPoster(0, 0, -8.83, 2.05, 8.12, Math.PI / 2);
    // 6. JADWAL PIKET (North partition wall right next to Warehouse / Staff Door)
    addAtlasPoster(1, 1, -4.95, 1.86, -4.65, 0);
    // 7. PINTU DARURAT (North partition wall right of Warehouse door)
    addAtlasPoster(1, 3, 0.35, 1.86, -4.65, 0);
    // 8. TITIP PAYUNG (East wall right near Entrance & Umbrella Stand)
    addAtlasPoster(0, 3, 8.83, 1.86, 7.65, -Math.PI / 2);
  }

  private buildCeilingHvacAndMirrors(): void {
    // 1. Two 4-Way Ceiling AC Cassettes with Louver Vents
    const acBodyMat = new THREE.MeshStandardMaterial({ color: 0xdce4e6, roughness: 0.48, metalness: 0.08 });
    const acVentMat = new THREE.MeshStandardMaterial({ color: 0x222e36, roughness: 0.6, metalness: 0.16 });
    const acLedMat = new THREE.MeshStandardMaterial({
      color: 0x4cff94,
      emissive: 0x22cc66,
      emissiveIntensity: 1.2,
    });

    for (const [ax, az] of [
      [-1.6, 4.2],
      [3.2, -2.4],
    ] as [number, number][]) {
      const ac = new THREE.Group();
      ac.position.set(ax, 3.54, az);
      ac.add(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.96), acBodyMat));
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, 0.56), acVentMat);
      grille.position.y = -0.048;
      ac.add(grille);

      for (const [vx, vz, sx, sz] of [
        [0, 0.38, 0.64, 0.07],
        [0, -0.38, 0.64, 0.07],
        [0.38, 0, 0.07, 0.64],
        [-0.38, 0, 0.07, 0.64],
      ] as [number, number, number, number][]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.022, sz), acVentMat);
        slot.position.set(vx, -0.048, vz);
        ac.add(slot);
      }
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.04), acLedMat);
      led.position.set(0.38, -0.05, 0.38);
      ac.add(led);
      this.scene.add(ac);
    }

    // 2. Exposed Galvanized Sheet-Metal Air Duct along back ceiling (y = 3.44, z = -3.6)
    const ductMat = new THREE.MeshStandardMaterial({ color: 0x839199, roughness: 0.38, metalness: 0.3 });
    const flangeMat = new THREE.MeshStandardMaterial({ color: 0x5c6a73, roughness: 0.42, metalness: 0.3 });

    const mainDuct = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.24, 0.44), ductMat);
    mainDuct.position.set(0, 3.44, -3.6);
    this.scene.add(mainDuct);

    for (let fx = -7.2; fx <= 7.2; fx += 2.4) {
      const flange = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.48), flangeMat);
      flange.position.set(fx, 3.44, -3.6);
      this.scene.add(flange);
    }

    // Stockroom ceiling branch duct
    const stockDuct = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 0.38), ductMat);
    stockDuct.position.set(-4.6, 3.45, -9.85);
    this.scene.add(stockDuct);

    // 3. Two Corner Convex Security Mirrors at (-8.4, 3.3, 10.0) and (8.4, 3.3, -4.2)
    const mirrorTex = createConvexMirrorTexture();
    const mirrorSurfaceMat = new THREE.MeshStandardMaterial({
      map: mirrorTex,
      roughness: 0.08,
      metalness: 0.32,
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd96b27, roughness: 0.45, metalness: 0.16 });
    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x26323a, roughness: 0.45, metalness: 0.28 });

    const addConvexMirror = (mx: number, my: number, mz: number, lookX: number, lookY: number, lookZ: number) => {
      const grp = new THREE.Group();
      grp.position.set(mx, my, mz);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), bracketMat);
      arm.position.set(0, 0.18, 0);
      grp.add(arm);

      const head = new THREE.Group();
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
        mirrorSurfaceMat
      );
      dome.rotation.x = Math.PI / 2;
      dome.scale.set(1, 1, 0.48);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.022, 8, 24), rimMat);
      rim.position.z = 0.07;

      const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.26, 0.04, 20), bracketMat);
      backing.rotation.x = Math.PI / 2;
      backing.position.z = 0.05;

      head.add(dome, rim, backing);
      grp.add(head);
      this.scene.add(grp);
      head.lookAt(lookX, lookY, lookZ);
    };

    addConvexMirror(-8.4, 3.25, 10.0, -1.5, 1.4, 3.5);
    addConvexMirror(8.4, 3.25, -4.2, 2.2, 1.4, 2.5);
  }

  private buildCentralAisles(): void {
    const configs: {
      id: 'aisle1' | 'aisle2' | 'aisle3';
      x: number;
      propA: PropId;
      propB: PropId;
      propC: PropId;
      railAccent: string;
    }[] = [
      {
        id: 'aisle1',
        x: -1.8,
        propA: 'item_tea_carton',
        propB: 'item_milk_bread',
        propC: 'item_rice_sack',
        railAccent: '#26b8c9',
      },
      {
        id: 'aisle2',
        x: 1.4,
        propA: 'item_cup_noodles',
        propB: 'item_snack_chips',
        propC: 'item_canned_coffee',
        railAccent: '#e29828',
      },
      {
        id: 'aisle3',
        x: 4.6,
        propA: 'item_water_bottle',
        propB: 'item_juice_box',
        propC: 'item_tea_carton',
        railAccent: '#289ce0',
      },
    ];

    const shelfHeights = [0.38, 0.82, 1.26, 1.7];
    // Multi-SKU textured konbini packaging batches (varied proportions, muted natural palettes)
    const aisleSkus = [
      {
        w: 0.14,
        h: 0.22,
        d: 0.09,
        geo: new THREE.BoxGeometry(0.14, 0.22, 0.09),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'OAT MILK',
            subtitle: 'CRACKERS',
            baseColor: '#e4dbc9',
            bandColor: '#8a5d32',
            accentColor: '#c48f48',
            style: 'grocery',
          }),
          roughness: 0.56,
          metalness: 0.03,
        }),
      },
      {
        w: 0.13,
        h: 0.16,
        d: 0.10,
        geo: new THREE.BoxGeometry(0.13, 0.16, 0.10),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'UJI TEA',
            subtitle: 'GREEN LEAF',
            baseColor: '#e9ebe0',
            bandColor: '#365e4a',
            accentColor: '#6f9c7a',
            style: 'carton',
          }),
          roughness: 0.52,
          metalness: 0.04,
        }),
      },
      {
        w: 0.15,
        h: 0.13,
        d: 0.14,
        geo: new THREE.BoxGeometry(0.15, 0.13, 0.14),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'MISO',
            subtitle: 'NOODLES',
            baseColor: '#efe7d6',
            bandColor: '#8c3128',
            accentColor: '#c98e3e',
            style: 'grocery',
          }),
          roughness: 0.54,
          metalness: 0.03,
        }),
      },
      {
        w: 0.12,
        h: 0.19,
        d: 0.085,
        geo: new THREE.BoxGeometry(0.12, 0.19, 0.085),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'NORI',
            subtitle: 'SEA SALT',
            baseColor: '#dde3e6',
            bandColor: '#294356',
            accentColor: '#4c8691',
            style: 'grocery',
          }),
          roughness: 0.52,
          metalness: 0.04,
        }),
      },
      {
        w: 0.10,
        h: 0.16,
        d: 0.10,
        geo: new THREE.CylinderGeometry(0.048, 0.048, 0.16, 12),
        mat: new THREE.MeshStandardMaterial({
          map: createDrinkWrapTexture({
            brand: 'ROAST',
            subtitle: 'DRIP COFFEE',
            bodyColor: '#3a271f',
            bandColor: '#5c3d2e',
            accentColor: '#c4974b',
          }),
          roughness: 0.36,
          metalness: 0.18,
        }),
      },
      {
        w: 0.21,
        h: 0.21,
        d: 0.13,
        geo: new THREE.BoxGeometry(0.21, 0.21, 0.13),
        mat: new THREE.MeshStandardMaterial({
          map: createKonbiniPackTexture({
            brand: 'HOMESTYLE',
            subtitle: 'FAMILY PACK',
            baseColor: '#cbb38f',
            bandColor: '#2c4154',
            accentColor: '#9e4736',
            style: 'grocery',
          }),
          roughness: 0.68,
          metalness: 0.02,
        }),
      },
    ];
    const skuInstances: { x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number }[][] =
      aisleSkus.map(() => []);

    for (const cfg of configs) {
      // Real 3D Slotted Gondola Shelving Unit (.glb)
      const gondola = spawnProp('prop_gondola_shelf', { receiveShadow: true });
      gondola.position.set(cfg.x, 0, 0.1);
      this.scene.add(gondola);
      this.addCollider(cfg.x - 0.46, cfg.x + 0.46, -2.55, 2.75);
      this.registerInteractable({
        id: `shelf_${cfg.id}`,
        object: gondola,
        range: 2.9,
        kind: 'shelf_slot',
      });

      // Crisp yellow/cyan shelf price-tag rail strips along front lip of all 4 tiers (both sides)
      const railTex = createShelfPriceRailTexture(cfg.railAccent, '#f4cf42');
      const railMat = new THREE.MeshStandardMaterial({ map: railTex, roughness: 0.38 });
      const railGeo = new THREE.PlaneGeometry(5.14, 0.048);
      for (const sy of shelfHeights) {
        const leftRail = new THREE.Mesh(railGeo, railMat);
        leftRail.position.set(cfg.x - 0.436, sy - 0.002, 0.1);
        leftRail.rotation.y = -Math.PI / 2;
        leftRail.rotation.z = 0;
        this.scene.add(leftRail);

        const rightRail = new THREE.Mesh(railGeo, railMat);
        rightRail.position.set(cfg.x + 0.436, sy - 0.002, 0.1);
        rightRail.rotation.y = Math.PI / 2;
        this.scene.add(rightRail);
      }

      // Populate 4 rich multi-tier stock clusters per aisle using real 3D food .glb props
      // (Positioned at x +/- 0.24 so they never collide with pickable hero items at +/- 0.44!)
      const clusters: THREE.Object3D[] = [];
      for (let c = 0; c < 4; c++) {
        const group = new THREE.Group();
        const zBase = -1.95 + c * 1.18;

        // Tier 2 (0.82) & Tier 4 (1.70) front rows
        const yMid = c % 2 === 0 ? 0.82 : 1.26;
        const yTop = 1.7;
        for (let k = 0; k < 3; k++) {
          const zPos = zBase + k * 0.25;
          const mL = spawnProp(k % 2 === 0 ? cfg.propA : cfg.propB);
          mL.position.set(cfg.x - 0.24, yMid, zPos);
          group.add(mL);

          const mR = spawnProp(k % 2 === 0 ? cfg.propB : cfg.propA);
          mR.position.set(cfg.x + 0.24, yMid, zPos);
          group.add(mR);

          if (k < 2) {
            const tL = spawnProp(cfg.propB);
            tL.position.set(cfg.x - 0.25, yTop, zBase + k * 0.32);
            group.add(tL);

            const tR = spawnProp(cfg.propA);
            tR.position.set(cfg.x + 0.25, yTop, zBase + k * 0.32);
            group.add(tR);
          }
        }

        // Bottom tier (0.38) bulk rice sacks / drink multipacks
        const botL = spawnProp(cfg.propC);
        botL.position.set(cfg.x - 0.25, 0.38, zBase + 0.22);
        const botR = spawnProp(cfg.propC);
        botR.position.set(cfg.x + 0.25, 0.38, zBase + 0.22);
        group.add(botL, botR);

        this.scene.add(group);
        clusters.push(group);
      }
      this.shelfStockVisuals[cfg.id] = clusters;

      // Dense varied konbini goods on inner rows across all 4 shelf levels via multi-SKU InstancedMesh
      const aislePaletteByConfig: Record<string, number[]> = {
        aisle1: [0, 1, 5, 3],
        aisle2: [2, 4, 3, 0],
        aisle3: [1, 4, 0, 5],
      };
      const aisleSkuList = aislePaletteByConfig[cfg.id] ?? [0, 1, 2, 3];
      for (let ti = 0; ti < shelfHeights.length; ti++) {
        const sy = shelfHeights[ti];
        const shelfTopY = sy + 0.013;
        for (const side of [-1, 1]) {
          for (let zi = 0; zi < 16; zi++) {
            const bz = -2.18 + zi * 0.3;
            const skuIdx = ti === 0 && zi % 2 === 0 ? 5 : aisleSkuList[(Math.floor(zi / 2) + ti + (side > 0 ? 1 : 0)) % aisleSkuList.length];
            const sku = aisleSkus[skuIdx];
            const hJitter = 0.92 + ((zi * 7 + ti * 3) % 5) * 0.032;
            const wJitter = 0.95 + ((zi * 5 + ti) % 4) * 0.025;
            const yawBase = side > 0 ? Math.PI / 2 : -Math.PI / 2;
            const yawJitter = (((zi * 11 + ti * 7) % 7) - 3) * 0.022;
            skuInstances[skuIdx].push({
              x: cfg.x + side * 0.135,
              y: shelfTopY + (sku.h * hJitter) * 0.5,
              z: bz,
              yaw: yawBase + yawJitter,
              sx: wJitter,
              sy: hJitter,
              sz: 1,
            });
          }
        }
      }
    }

    const dummy = new THREE.Object3D();
    aisleSkus.forEach((sku, skuIdx) => {
      const list = skuInstances[skuIdx];
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(sku.geo, sku.mat, list.length);
      list.forEach((item, idx) => {
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, item.yaw, 0);
        dummy.scale.set(item.sx, item.sy, item.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    });

    // Flying Goods Anomaly Group in Aisle 2
    this.flyingGoodsGroup = new THREE.Group();
    this.flyingGoodsGroup.position.set(2.85, 1.55, 0.4);
    const f1 = spawnProp('item_cup_noodles');
    f1.position.set(-0.22, 0.1, -0.2);
    const f2 = spawnProp('item_snack_chips');
    f2.position.set(0.2, -0.1, 0.18);
    const f3 = spawnProp('item_canned_coffee');
    f3.position.set(0, 0.24, 0.05);
    this.flyingGoodsGroup.add(f1, f2, f3);
    this.flyingGoodsGroup.visible = false;
    this.scene.add(this.flyingGoodsGroup);
    this.registerInteractable({
      id: 'flying_goods',
      object: this.flyingGoodsGroup,
      range: 3.1,
      kind: 'flying_goods',
    });

    // Pickable 3D Hero Items ($5.00 each)
    this.createPickableItem('item_snack', 'v2.items.snackChips', 'NWM-001', 5.0, new THREE.Vector3(0.96, 1.26, 2.1), 'item_snack_chips');
    this.createPickableItem('item_tea', 'v2.items.teaCarton', 'NWM-104', 5.0, new THREE.Vector3(-1.35, 1.26, 1.5), 'item_tea_carton');
    this.createPickableItem('item_bread', 'v2.items.milkBread', 'NWM-108', 5.0, new THREE.Vector3(-1.35, 1.26, 0.3), 'item_milk_bread');
    this.createPickableItem('item_rice', 'v2.items.riceSack', 'NWM-112', 5.0, new THREE.Vector3(-1.35, 0.38, -0.9), 'item_rice_sack');
    this.createPickableItem('item_noodles', 'v2.items.cupNoodles', 'NWM-203', 5.0, new THREE.Vector3(0.96, 1.26, 1.1), 'item_cup_noodles');
    this.createPickableItem('item_coffee', 'v2.items.cannedCoffee', 'NWM-209', 5.0, new THREE.Vector3(1.84, 1.26, 0.5), 'item_canned_coffee');
    this.createPickableItem('item_water', 'v2.items.waterBottle', 'NWM-301', 5.0, new THREE.Vector3(4.15, 1.26, 0.9), 'item_water_bottle');
    this.createPickableItem('item_juice_1', 'v2.items.juiceBox', 'NWM-401', 5.0, new THREE.Vector3(4.15, 1.26, 1.7), 'item_juice_box');
    this.createPickableItem('item_juice_2', 'items.juiceUnknown', null, 0.0, new THREE.Vector3(4.15, 1.26, 1.3), 'item_juice_box');

    // V3 Retractable Belt Stanchion Post replacing plain yellow board at x = -1.25, z = 2.72!
    const stanchionGroup = new THREE.Group();
    stanchionGroup.position.set(-1.25, 0, 2.72);

    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x232d35,
      roughness: 0.34,
      metalness: 0.3,
    });
    const cassetteMat = new THREE.MeshStandardMaterial({
      color: 0x141a1f,
      roughness: 0.42,
      metalness: 0.22,
    });

    const stBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.185, 0.032, 20), darkSteelMat);
    stBase.position.y = 0.016;
    const stCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.04, 14), darkSteelMat);
    stCollar.position.y = 0.042;
    const stPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 16), darkSteelMat);
    stPost.position.y = 0.46;
    const stCassette = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.115, 16), cassetteMat);
    stCassette.position.y = 0.885;
    const stCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.014, 16),
      new THREE.MeshStandardMaterial({ color: 0x9aa8b0, roughness: 0.28, metalness: 0.32 })
    );
    stCap.position.y = 0.945;
    stanchionGroup.add(stBase, stCollar, stPost, stCassette, stCap);

    // Retractable hazard-striped cassette strap (origin anchored at +X slot of cassette!)
    const beltGeo = new THREE.BoxGeometry(1.0, 0.066, 0.014);
    beltGeo.translate(0.5, 0, 0);
    this.aisleGateMesh = new THREE.Mesh(
      beltGeo,
      new THREE.MeshStandardMaterial({
        map: createHazardBeltTexture(),
        roughness: 0.58,
      })
    );
    this.aisleGateMesh.position.set(0.038, 0.885, 0);
    this.aisleGateMesh.scale.set(0.09, 1, 1); // Retracted short pull-tab when open!
    stanchionGroup.add(this.aisleGateMesh);

    this.aisleBeltBuckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.078, 0.024),
      cassetteMat
    );
    this.aisleBeltBuckle.position.set(0.038 + 0.09, 0.885, 0);
    stanchionGroup.add(this.aisleBeltBuckle);

    this.scene.add(stanchionGroup);

    // Slim companion belt receiver clip mounted on Aisle 2 front corner (x = 0.86, z = 2.72)
    const receiverClip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.045), cassetteMat);
    receiverClip.position.set(0.87, 0.885, 2.72);
    this.scene.add(receiverClip);

    this.aisleGateCollider = this.addCollider(-1.2, 0.8, 2.55, 2.85, 'aisle_gate');
    this.aisleGateCollider.active = false;
    this.registerInteractable({ id: 'aisle_gate', object: stanchionGroup, range: 2.8, kind: 'aisle_gate' });
  }

  private createPickableItem(
    id: string,
    nameKey: string,
    barcode: string | null,
    price: number,
    pos: THREE.Vector3,
    propId: PropId
  ): void {
    const mesh = spawnProp(propId, { castShadow: true });
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const item: PickableItem = {
      id,
      nameKey,
      barcode,
      price,
      mesh,
      homePos: pos.clone(),
      scanned: false,
      held: false,
    };
    this.items.set(id, item);
    this.registerInteractable({ id, object: mesh, range: 2.9, kind: 'item' });
  }

  private buildColdMicrowaveZone(): void {
    // Commercial 3-Door Glass Chillers (.glb) rotated to face -X along East wall
    const chiller1 = spawnProp('prop_glass_chiller');
    chiller1.position.set(8.3, 0, -1.9);
    chiller1.rotation.y = -Math.PI / 2;
    this.scene.add(chiller1);

    const chiller2 = spawnProp('prop_glass_chiller');
    chiller2.position.set(8.3, 0, 1.35);
    chiller2.rotation.y = -Math.PI / 2;
    this.scene.add(chiller2);

    // Populate BOTH glass chillers with visible rows of chilled bottles, cans & cartons on all 4 wire shelves!
    this.populateGlassChillers([-1.9, 1.35]);

    this.addCollider(7.65, 8.95, -3.55, 3.0, 'fridge_bank');

    // Interactive Knocking Fridge Door target (Rule 06)
    this.fridgeDoorPivot = new THREE.Group();
    this.fridgeDoorPivot.position.set(7.72, 1.25, -1.6);
    const doorHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.9, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x8fd6e6, transparent: true, opacity: 0.1, roughness: 0.1 })
    );
    doorHit.position.set(0, 0, 0.52);
    this.fridgeDoorPivot.add(doorHit);
    this.scene.add(this.fridgeDoorPivot);
    this.registerInteractable({ id: 'fridge_door', object: this.fridgeDoorPivot, range: 2.9, kind: 'fridge_door' });

    this.fridgeFingers = spawnProp('prop_fridge_frozen_hand');
    this.fridgeFingers.position.set(7.67, 1.14, -0.58);
    this.fridgeFingers.rotation.y = -Math.PI / 2;
    this.fridgeFingers.visible = false;
    this.scene.add(this.fridgeFingers);

    // Scare 2 Reflection Ghost
    this.reflectionGhost = spawnProp('prop_reflection_ghost');
    this.reflectionGhost.position.set(7.85, 0, 1.1);
    this.reflectionGhost.rotation.y = -Math.PI / 2;
    this.reflectionGhost.visible = false;
    this.scene.add(this.reflectionGhost);

    // Microwave Station (.glb + live digital timer + condiment/napkin dispenser beside it)
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.98, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x26353c, roughness: 0.55 })
    );
    table.position.set(8.25, 0.49, 4.0);
    this.scene.add(table);
    this.addCollider(7.65, 8.95, 3.3, 4.7, 'microwave_table');

    const microGroup = spawnProp('prop_microwave_oven');
    microGroup.position.set(8.2, 0.98, 4.0);
    microGroup.rotation.y = -Math.PI / 2;
    this.microwaveLed = new THREE.MeshStandardMaterial({
      color: 0x4cff88,
      emissive: 0x22aa55,
      emissiveIntensity: 1.4,
    });
    this.microwaveScreenSurface = createDynamicScreenSurface(128, 64);
    const mwScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.08),
      new THREE.MeshStandardMaterial({
        map: this.microwaveScreenSurface.texture,
        emissiveMap: this.microwaveScreenSurface.texture,
        emissive: 0xffffff,
        emissiveIntensity: 0.9,
      })
    );
    mwScreen.position.set(0.2, 0.28, 0.24);
    microGroup.add(mwScreen);
    this.scene.add(microGroup);
    this.updateMicrowaveDisplay('00:00');
    this.registerInteractable({ id: 'microwave', object: microGroup, range: 3.0, kind: 'microwave' });
  }

  private populateGlassChillers(zCenters: number[]): void {
    // Wire shelves inside prop_glass_chiller sit at Y = 0.575, 0.975, 1.375, 1.775, X = 8.05..8.45
    const sodaGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.148, 12);
    const sodaMat = new THREE.MeshStandardMaterial({
      map: createDrinkWrapTexture({
        brand: 'YUZU',
        subtitle: 'SPARKLING',
        bodyColor: '#2d7682',
        bandColor: '#1b4f59',
        accentColor: '#c9a646',
      }),
      roughness: 0.26,
      metalness: 0.24,
    });

    const coffeeCanGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.112, 12);
    const coffeeCanMat = new THREE.MeshStandardMaterial({
      map: createDrinkWrapTexture({
        brand: 'ROAST',
        subtitle: 'ESPRESSO',
        bodyColor: '#2d201a',
        bandColor: '#523424',
        accentColor: '#c4914a',
      }),
      roughness: 0.30,
      metalness: 0.22,
    });

    // Sculpted PET tea/water bottle profile via LatheGeometry
    const bottlePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.034, 0.0),
      new THREE.Vector2(0.035, 0.115),
      new THREE.Vector2(0.030, 0.145),
      new THREE.Vector2(0.015, 0.175),
      new THREE.Vector2(0.016, 0.195),
      new THREE.Vector2(0.0, 0.195),
    ];
    const bottleGeo = new THREE.LatheGeometry(bottlePts, 12);
    const bottleMat = new THREE.MeshStandardMaterial({
      map: createDrinkWrapTexture({
        brand: 'OOLONG',
        subtitle: 'COLD BREW',
        bodyColor: '#9abbc2',
        bandColor: '#2f5c48',
        accentColor: '#d9c68a',
        metallicTop: false,
      }),
      roughness: 0.20,
      metalness: 0.08,
    });

    const cartonGeo = new THREE.BoxGeometry(0.080, 0.198, 0.080);
    const cartonMat = new THREE.MeshStandardMaterial({
      map: createKonbiniPackTexture({
        brand: 'FRESH',
        subtitle: 'MILK & TEA',
        baseColor: '#f2efe8',
        bandColor: '#2f658c',
        accentColor: '#69a2c4',
        style: 'carton',
      }),
      roughness: 0.42,
      metalness: 0.04,
    });

    const sodaList: [number, number, number][] = [];
    const coffeeList: [number, number, number][] = [];
    const bottleList: [number, number, number][] = [];
    const cartonList: [number, number, number][] = [];

    for (const zc of zCenters) {
      // Hero .glb drink props on eye-level shelf (Y = 1.375) for close-up crispness
      const heroProps: PropId[] = [
        'item_water_bottle',
        'item_canned_coffee',
        'item_tea_carton',
        'item_juice_box',
      ];
      for (let h = 0; h < 8; h++) {
        const hp = spawnProp(heroProps[h % heroProps.length]);
        hp.position.set(8.06, 1.375, zc - 1.22 + h * 0.35);
        hp.rotation.y = -Math.PI / 2;
        this.scene.add(hp);
      }

      // Varied textured beverage SKUs on wire shelves (Y = 0.575, 0.975, 1.375, 1.775)
      for (let i = 0; i < 18; i++) {
        const dz = zc - 1.3 + i * 0.152;
        if (i % 2 === 0) {
          sodaList.push([8.08, 0.975 + 0.074, dz]);
          sodaList.push([8.24, 0.975 + 0.074, dz]);
        } else {
          coffeeList.push([8.08, 0.975 + 0.056, dz]);
          coffeeList.push([8.24, 0.975 + 0.056, dz]);
        }
        bottleList.push([8.08, 1.775, dz]);
        cartonList.push([8.10, 0.575 + 0.099, dz]);
        cartonList.push([8.26, 1.375 + 0.099, dz]);
      }
    }

    const dummy = new THREE.Object3D();

    const spawnDrinkBatch = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      coords: [number, number, number][],
      faceWest = false
    ) => {
      if (coords.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, coords.length);
      coords.forEach(([x, y, z], idx) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, faceWest ? -Math.PI / 2 : ((idx % 5) - 2) * 0.25, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    };

    spawnDrinkBatch(sodaGeo, sodaMat, sodaList, true);
    spawnDrinkBatch(coffeeCanGeo, coffeeCanMat, coffeeList, true);
    spawnDrinkBatch(bottleGeo, bottleMat, bottleList, true);
    spawnDrinkBatch(cartonGeo, cartonMat, cartonList, true);
  }

  private buildStockRoom(): void {
    // Hinged Staff Door
    this.staffDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 2.55, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x55483e, roughness: 0.75 })
    );
    this.staffDoorMesh.position.set(-3.32, 1.275, -5.55);
    this.staffDoorMesh.rotation.y = Math.PI / 2;
    this.scene.add(this.staffDoorMesh);
    this.staffDoorCollider = this.addCollider(-3.35, -1.65, -4.95, -4.65, 'staff_door');
    this.staffDoorCollider.active = false;
    this.registerInteractable({ id: 'staff_door', object: this.staffDoorMesh, range: 3.1, kind: 'staff_door' });

    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xe6e4da, emissive: 0x557766, emissiveIntensity: 0.4 })
    );
    sw.position.set(-1.35, 1.4, -4.62);
    this.scene.add(sw);
    this.registerInteractable({ id: 'stock_light_switch', object: sw, range: 2.8, kind: 'stock_light_switch' });

    // Bolted Industrial Warehouse Rack (.glb) + Pickable Corrugated Restock Crates (.glb)
    const rack = spawnProp('prop_warehouse_rack');
    rack.position.set(-7.6, 0, -6.5);
    rack.rotation.y = Math.PI / 2;
    this.scene.add(rack);
    this.addCollider(-8.2, -7.0, -7.45, -5.55);

    const crate1 = spawnProp('prop_cardboard_crate');
    crate1.position.set(-7.55, 0.78, -6.8);
    this.scene.add(crate1);
    const crate2 = spawnProp('prop_cardboard_crate');
    crate2.position.set(-7.55, 0.78, -6.15);
    this.scene.add(crate2);
    this.registerInteractable({ id: 'restock_crate', object: crate2, range: 3.0, kind: 'restock_crate' });

    // Printed Delivery Manifest Clipboard
    const manifest = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.03, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xeee8d5 })
    );
    manifest.position.set(-7.35, 1.48, -6.45);
    this.scene.add(manifest);
    this.registerInteractable({ id: 'delivery_manifest', object: manifest, range: 3.0, kind: 'delivery_manifest' });

    // Cursed Unlisted Parcel ("THE NEXT MANAGER" .glb)
    this.unlistedBoxMesh = spawnProp('prop_cursed_parcel');
    this.unlistedBoxMesh.position.set(-6.15, 0, -6.4);
    this.scene.add(this.unlistedBoxMesh);
    this.registerInteractable({ id: 'unlisted_package', object: this.unlistedBoxMesh, range: 2.9, kind: 'unlisted_package' });

    // Quarantine Cage
    const cage = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.5, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xc29e40, wireframe: true })
    );
    cage.position.set(-7.6, 0.75, -9.4);
    this.scene.add(cage);
    this.registerInteractable({ id: 'quarantine_cage', object: cage, range: 3.0, kind: 'quarantine_cage' });

    // Mop & Bucket
    const mopGroup = spawnProp('prop_mop_bucket');
    mopGroup.position.set(-4.3, 0, -6.2);
    this.scene.add(mopGroup);
    this.registerInteractable({ id: 'mop_bucket', object: mopGroup, range: 2.9, kind: 'mop_bucket' });

    // Stainless Steel Utility Sink (.glb)
    const sink = spawnProp('prop_utility_sink');
    sink.position.set(-1.1, 0, -10.1);
    this.scene.add(sink);
    this.addCollider(-1.6, -0.6, -10.5, -9.7);
    this.registerInteractable({ id: 'staff_sink', object: sink, range: 2.9, kind: 'staff_sink' });

    // Vented Steel Staff Locker (.glb) + Scratched Staff Photo
    const locker = spawnProp('prop_staff_locker');
    locker.position.set(-4.2, 0, -10.45);
    this.scene.add(locker);
    this.addCollider(-4.75, -3.65, -10.85, -10.1);

    const photo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.46),
      new THREE.MeshStandardMaterial({ map: createStaffPhotoTexture(), roughness: 0.5 })
    );
    photo.position.set(-4.2, 1.48, -10.14);
    this.scene.add(photo);
    this.registerInteractable({ id: 'staff_photo', object: photo, range: 2.9, kind: 'staff_photo' });

    // Wet Footprints Trail
    this.footprintsGroup = new THREE.Group();
    const fpMat = new THREE.MeshBasicMaterial({
      map: createFootprintTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), fpMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(-2.5, 0.015, -3.8 + i * 0.9);
      this.footprintsGroup.add(decal);
    }
    this.footprintsGroup.visible = false;
    this.scene.add(this.footprintsGroup);
    this.registerInteractable({ id: 'wet_footprints', object: this.footprintsGroup, range: 3.4, kind: 'wet_footprints' });
  }

  private buildSecurityNook(): void {
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.9, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x26333c, roughness: 0.65 })
    );
    desk.position.set(5.4, 0.45, -9.9);
    this.scene.add(desk);
    this.addCollider(4.0, 6.8, -10.45, -9.4);

    // 3 Sculpted Security CRT Monitors (.glb) - center monitor mirrors live CCTV feed!
    const cctvGroup = new THREE.Group();
    cctvGroup.position.set(5.4, 0.9, -9.9);
    for (let i = -1; i <= 1; i++) {
      const crt = spawnProp('prop_cctv_crt');
      crt.position.set(i * 0.72, 0, 0);
      if (i === 0) {
        const secScreen = this.createCurvedCrtScreenMesh(0.404, 0.244);
        secScreen.position.set(0, 0.288, 0.194);
        crt.add(secScreen);
      }
      cctvGroup.add(crt);
    }
    this.scene.add(cctvGroup);
    this.registerInteractable({ id: 'cctv_desk', object: cctvGroup, range: 3.2, kind: 'cctv_desk' });

    this.fuseBreakerProp = spawnProp('prop_fuse_breaker');
    this.fuseBreakerProp.position.set(8.75, 1.17, -7.8);
    this.fuseBreakerProp.rotation.y = -Math.PI / 2;
    this.scene.add(this.fuseBreakerProp);
    this.registerInteractable({ id: 'fuse_breaker', object: this.fuseBreakerProp, range: 2.9, kind: 'fuse_breaker' });

    const sensor = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.34, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x293b44, emissive: 0x227788, emissiveIntensity: 0.8 })
    );
    sensor.position.set(1.25, 1.45, -7.5);
    sensor.rotation.y = Math.PI / 2;
    this.scene.add(sensor);
    this.registerInteractable({ id: 'entrance_sensor', object: sensor, range: 2.9, kind: 'entrance_sensor' });
  }

  // =========================================================================
  // V3 WET RAINY MIDNIGHT STREET EXTERIOR DIORAMA & 3D RAIN STREAKS
  // =========================================================================
  private buildMidnightStreetDiorama(): void {
    const sidewalkTex = createWetSidewalkTexture();
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.28,
      metalness: 0.14,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x394650,
      roughness: 0.42,
      metalness: 0.12,
    });

    // 1. Near Wet Concrete Sidewalk (z = 10.65..13.35, top Y = 0.012 so outside NPC stands flush!)
    const nearSidewalk = new THREE.Mesh(new THREE.BoxGeometry(44, 0.12, 2.75), sidewalkMat);
    nearSidewalk.position.set(0, -0.048, 12.02);
    nearSidewalk.receiveShadow = true;
    this.scene.add(nearSidewalk);

    const nearCurb = new THREE.Mesh(new THREE.BoxGeometry(44, 0.12, 0.22), curbMat);
    nearCurb.position.set(0, -0.03, 13.38);
    this.scene.add(nearCurb);

    // Exterior Storefront Props on Near Sidewalk: Trash Bin, Wet Umbrella Stand & Ice Freezer Box
    this.buildNearSidewalkProps();

    // 2. Wet Dark Reflective 2-Lane Asphalt Road (z = 13.4..22.5, x = -22..22, Y = -0.09)
    const roadTex = createWetAsphaltRoadTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.14,
      metalness: 0.22,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(44, 9.2), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.09, 17.95);
    road.receiveShadow = true;
    this.scene.add(road);

    // Shimmering Neon & Taillight Reflection Planes on the Wet Asphalt
    const addRoadGlow = (
      gx: number,
      gz: number,
      gw: number,
      gd: number,
      rgb: string,
      opacity: number
    ) => {
      const m = new THREE.MeshBasicMaterial({
        map: createWetPuddleTexture(rgb),
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), m);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(gx, -0.082, gz);
      this.scene.add(plane);
      this.neonRoadReflections.push(m);
    };
    addRoadGlow(0, 15.1, 10.5, 4.2, '72, 226, 245', 0.24);
    addRoadGlow(0, 16.4, 7.2, 2.8, '255, 88, 96', 0.16);
    addRoadGlow(-9.2, 14.9, 5.2, 3.8, '255, 186, 92', 0.2);
    addRoadGlow(1.5, 20.6, 5.4, 4.0, '165, 230, 255', 0.19);
    addRoadGlow(10.8, 20.6, 5.2, 3.8, '255, 186, 92', 0.19);

    // Wet Sidewalk Puddle Decals
    const swPuddleMat = new THREE.MeshStandardMaterial({
      map: createWetPuddleTexture('110, 212, 236'),
      transparent: true,
      opacity: 0.44,
      roughness: 0.04,
      metalness: 0.32,
      depthWrite: false,
    });
    for (const [px, pz, pw, pd] of [
      [-4.2, 12.35, 2.2, 1.1],
      [3.4, 12.45, 2.5, 1.2],
      [-0.6, 12.85, 1.6, 0.85],
    ] as [number, number, number, number][]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), swPuddleMat);
      p.rotation.x = -Math.PI / 2;
      p.position.set(px, 0.016, pz);
      this.scene.add(p);
    }

    // 3. Far Sidewalk + Raised Curb (z = 22.55..27.5)
    const farSidewalk = new THREE.Mesh(new THREE.BoxGeometry(44, 0.16, 5.2), sidewalkMat);
    farSidewalk.position.set(0, -0.02, 25.15);
    this.scene.add(farSidewalk);

    const farCurb = new THREE.Mesh(new THREE.BoxGeometry(44, 0.15, 0.24), curbMat);
    farCurb.position.set(0, -0.015, 22.56);
    this.scene.add(farCurb);

    // 4. Three Curved-Arm Streetlamps + Soft Volumetric Light Cones + Consolidated PointLights
    this.buildStreetlamp(-9.5, 13.3, 0, 0xffb85c, 13, true);
    this.buildStreetlamp(1.5, 22.6, Math.PI, 0xa8ecff, 14, true);
    this.buildStreetlamp(11.0, 22.6, Math.PI, 0xffbe68, 12, false);

    // 5. Across-the-Street Covered Bus Stop Shelter, 2 Parked Sedans, Buildings & Swaying Storm Trees
    this.buildBusStopShelter(-4.8, 0.06, 23.45);
    this.buildParkedSedan(-7.6, -0.09, 20.95, 0, 0x182636);
    this.buildParkedSedan(6.8, -0.09, 20.95, Math.PI, 0x262e36);
    addRoadGlow(-9.6, 20.95, 2.6, 1.4, '255, 42, 42', 0.28);
    addRoadGlow(8.8, 20.95, 2.6, 1.4, '255, 42, 42', 0.28);

    this.buildDistantBuildings();
    this.buildLightningWatcherAndStormSky();

    for (const [tx, tz, scale] of [
      [-13.4, 23.5, 1.05],
      [-1.1, 23.8, 0.92],
      [4.6, 23.6, 1.0],
      [14.2, 23.4, 1.12],
    ] as [number, number, number][]) {
      this.buildStormTree(tx, 0.05, tz, scale);
    }
  }

  private buildNearSidewalkProps(): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x2a3942, roughness: 0.42, metalness: 0.28 });

    // Exterior Domed Trash Bin at (-3.6, 0.012, 11.35)
    const binGroup = new THREE.Group();
    binGroup.position.set(-3.6, 0.012, 11.35);
    const binBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.22, 0.72, 16),
      new THREE.MeshStandardMaterial({ color: 0x1d4238, roughness: 0.52, metalness: 0.18 })
    );
    binBody.position.y = 0.36;
    const binHood = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.22, 16), steelMat);
    binHood.position.y = 0.84;
    binGroup.add(binBody, binHood);
    this.scene.add(binGroup);

    // Wet Metal Umbrella Stand + 3 Folded Umbrellas at (2.45, 0.012, 11.22)
    const umbGroup = new THREE.Group();
    umbGroup.position.set(2.45, 0.012, 11.22);
    const standFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.24), steelMat);
    standFrame.position.y = 0.27;
    umbGroup.add(standFrame);

    const umbColors = [0xd93b3b, 0x2b8ec9, 0xd8eff5];
    for (let i = 0; i < 3; i++) {
      const uShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.032, 0.74, 8),
        new THREE.MeshStandardMaterial({ color: umbColors[i], roughness: 0.35 })
      );
      uShaft.position.set(-0.11 + i * 0.11, 0.44, 0);
      uShaft.rotation.z = (i - 1) * 0.09;
      umbGroup.add(uShaft);
    }
    this.scene.add(umbGroup);

    // Outdoor Ice Merchandiser Freezer Box at (5.6, 0.012, 11.35)
    const iceGroup = new THREE.Group();
    iceGroup.position.set(5.6, 0.012, 11.35);
    const chest = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 1.05, 0.78),
      new THREE.MeshStandardMaterial({ color: 0xdce6ea, roughness: 0.44, metalness: 0.12 })
    );
    chest.position.y = 0.525;
    const iceSignTex = createHeaderBannerTexture('ICE · BAGGED ICE', 'OPEN 24 HOURS', '#104e78', '#8cecff');
    const iceDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(1.28, 0.34),
      new THREE.MeshStandardMaterial({
        map: iceSignTex,
        emissiveMap: iceSignTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.45,
      })
    );
    iceDecal.position.set(0, 0.62, 0.395);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.74), steelMat);
    lid.position.set(0, 1.07, 0);
    iceGroup.add(chest, iceDecal, lid);
    this.scene.add(iceGroup);

    // Two weathered wet grey-ochre concrete parking wheel-stops (curb stops) on asphalt edge
    const wetConcreteMat = new THREE.MeshStandardMaterial({
      color: 0x555a5c,
      emissive: 0x000000,
      roughness: 0.88,
      metalness: 0.04,
    });
    const wornOchreStripeMat = new THREE.MeshStandardMaterial({
      color: 0x8b793e,
      emissive: 0x000000,
      roughness: 0.88,
      metalness: 0.04,
    });
    const rebarPinMat = new THREE.MeshStandardMaterial({
      color: 0x282c30,
      emissive: 0x000000,
      roughness: 0.76,
      metalness: 0.18,
    });

    for (const stopX of [-1.95, 1.95]) {
      const curbStop = new THREE.Group();
      curbStop.position.set(stopX, -0.025, 13.85);

      const blockBase = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.13, 0.22), wetConcreteMat);
      const chamferCap = new THREE.Mesh(new THREE.BoxGeometry(1.49, 0.026, 0.15), wetConcreteMat);
      chamferCap.position.y = 0.074;
      curbStop.add(blockBase, chamferCap);

      for (const stripeX of [-0.46, 0, 0.46]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.134, 0.226), wornOchreStripeMat);
        stripe.position.x = stripeX;
        const capStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.156), wornOchreStripeMat);
        capStripe.position.set(stripeX, 0.074, 0);
        curbStop.add(stripe, capStripe);
      }

      for (const pinX of [-0.52, 0.52]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.158, 8), rebarPinMat);
        pin.position.set(pinX, 0.012, 0);
        curbStop.add(pin);
      }

      this.scene.add(curbStop);
    }
  }

  private buildStreetlamp(
    x: number,
    z: number,
    ry: number,
    lightHex: number,
    intensity: number,
    withLight = true
  ): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = ry;

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1d2830, roughness: 0.45, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.45, 10), poleMat);
    base.position.y = 0.225;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 4.4, 10), poleMat);
    shaft.position.y = 2.4;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.35), poleMat);
    arm.position.set(0, 4.55, 0.58);
    arm.rotation.x = -0.14;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.48), poleMat);
    head.position.set(0, 4.62, 1.25);

    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.04, 0.36),
      new THREE.MeshStandardMaterial({
        color: lightHex,
        emissive: lightHex,
        emissiveIntensity: 2.2,
      })
    );
    bulb.position.set(0, 4.56, 1.25);

    // Soft Fresnel + vertical-fade ShaderMaterial volumetric mist cone (ZERO hard triangle or bottom edges!)
    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(lightHex) },
        uIntensity: { value: 0.16 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPosition;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPosition;
        void main() {
          float bottomSoft = smoothstep(0.0, 0.22, vUv.y);
          float topSoft = smoothstep(1.0, 0.85, vUv.y);
          float vertProfile = bottomSoft * topSoft * (0.28 + 0.72 * pow(vUv.y, 1.15));
          float ndv = abs(dot(normalize(vNormalView), normalize(vViewPosition)));
          float edgeFresnel = pow(ndv, 2.45);
          float alpha = vertProfile * edgeFresnel * uIntensity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 2.55, 4.5, 28, 4, true),
      coneMat
    );
    cone.position.set(0, 2.28, 1.25);

    // Soft radial ground glow puddle disc pooling onto the wet road right below the lamp head
    const groundPool = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: createWetPuddleTexture('255, 255, 255'),
        color: lightHex,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    groundPool.rotation.x = -Math.PI / 2;
    groundPool.position.set(0, -0.078, 1.25);

    grp.add(base, shaft, arm, head, bulb, cone, groundPool);
    if (withLight) {
      const ptLight = new THREE.PointLight(lightHex, intensity, 17, 1.55);
      ptLight.position.set(0, 4.35, 1.25);
      grp.add(ptLight);
    }
    this.scene.add(grp);
  }

  private buildBusStopShelter(x: number, y: number, z: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b2730, roughness: 0.44, metalness: 0.28 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.45), frameMat);
    roof.position.set(0, 2.35, 0);
    roof.rotation.x = -0.05;
    grp.add(roof);

    for (const px of [-1.58, 1.58]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.08), frameMat);
      post.position.set(px, 1.175, 0.52);
      grp.add(post);
    }

    const smokedGlass = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 1.95, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0x3b6475,
        transparent: true,
        opacity: 0.34,
        roughness: 0.14,
        metalness: 0.2,
      })
    );
    smokedGlass.position.set(0, 1.22, 0.52);
    grp.add(smokedGlass);

    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.07, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x4b3a2c, roughness: 0.7 })
    );
    bench.position.set(-0.35, 0.48, 0.26);
    grp.add(bench);

    // Dim backlit route map lightbox on right side of shelter
    const routeTex = createHeaderBannerTexture('NIGHT BUS 44', 'LAST DEPARTURE 00:15', '#0c1c26', '#72e0eb');
    const routeBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 1.28, 0.1),
      new THREE.MeshStandardMaterial({
        map: routeTex,
        emissiveMap: routeTex,
        emissive: 0x8be8f5,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    routeBoard.position.set(1.12, 1.25, 0.1);
    grp.add(routeBoard);

    this.scene.add(grp);
  }

  private buildParkedSedan(x: number, y: number, z: number, ry: number, bodyHex: number): void {
    const car = new THREE.Group();
    car.position.set(x, y, z);
    car.rotation.y = ry;

    const paintMat = new THREE.MeshStandardMaterial({
      color: bodyHex,
      roughness: 0.22,
      metalness: 0.28,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1620,
      roughness: 0.1,
      metalness: 0.25,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0d1013, roughness: 0.85 });

    // Lower sedan chassis
    const lower = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.62, 1.76), paintMat);
    lower.position.y = 0.52;
    car.add(lower);

    // Cabin greenhouse + dark windows
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.54, 1.52), paintMat);
    cabin.position.set(-0.15, 1.06, 0);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.4, 1.55), glassMat);
    winBand.position.set(-0.15, 1.04, 0);
    car.add(cabin, winBand);

    // 4 wheels
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14);
    wheelGeo.rotateX(Math.PI / 2);
    for (const [wx, wz] of [
      [-1.28, 0.84],
      [1.28, 0.84],
      [-1.28, -0.84],
      [1.28, -0.84],
    ] as [number, number][]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.32, wz);
      car.add(w);
    }

    // Dim glowing red taillights (-X) & warm amber parking lights (+X)
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xff2e2e,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.8,
    });
    const parkMat = new THREE.MeshStandardMaterial({
      color: 0xffb340,
      emissive: 0xff9918,
      emissiveIntensity: 1.35,
    });
    for (const lz of [-0.62, 0.62]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.34), tailMat);
      tail.position.set(-2.08, 0.62, lz);
      const park = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.3), parkMat);
      park.position.set(2.08, 0.58, lz);
      car.add(tail, park);
    }

    this.scene.add(car);
  }

  private buildDistantBuildings(): void {
    const specs: [number, number, number, number, number][] = [
      [-15.8, 10.5, 27.2, 7.6, 3.6],
      [-7.8, 12.8, 27.6, 7.8, 3.8],
      [0.4, 9.6, 27.4, 7.6, 3.6],
      [8.6, 13.4, 27.8, 8.0, 3.8],
      [16.8, 10.8, 27.2, 7.6, 3.6],
    ];
    specs.forEach(([bx, bh, bz, bw, bd], idx) => {
      const tex = createBuildingFacadeTexture(idx + 1);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0x5d8aa0,
        emissiveIntensity: 0.26,
        roughness: 0.85,
      });
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      bldg.position.set(bx, bh * 0.5 - 0.1, bz);
      this.scene.add(bldg);
    });
  }

  private buildLightningWatcherAndStormSky(): void {
    // Tall motionless hooded raincoat entity across the wet street (-2.3, 0, 21.6), ~2.12m tall
    this.lightningSilhouette = spawnProp('prop_lightning_watcher');
    this.lightningSilhouette.position.set(-2.3, 0, 21.6);
    this.lightningSilhouette.rotation.y = Math.PI;
    this.scene.add(this.lightningSilhouette);

    // Exterior storm lightning PointLight + distant horizon & street-mist flash backdrops
    this.lightningLight = new THREE.PointLight(0xd8f0ff, 0, 58, 1.02);
    this.lightningLight.position.set(-1.5, 11.5, 23.8);
    this.scene.add(this.lightningLight);

    this.lightningSkyMat = new THREE.MeshBasicMaterial({
      color: 0xcbeaff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const skyFlashPlane = new THREE.Mesh(new THREE.PlaneGeometry(66, 26), this.lightningSkyMat);
    skyFlashPlane.position.set(0, 11.5, 29.5);
    skyFlashPlane.rotation.y = Math.PI;
    this.scene.add(skyFlashPlane);

    // Soft radial storm-mist backlight wash at z = 24.5 so the Watcher (-2.3, 0, 21.6) silhouettes starkly
    this.lightningMistMat = new THREE.MeshBasicMaterial({
      map: createWetPuddleTexture('210, 238, 255'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const mistFlashPlane = new THREE.Mesh(new THREE.PlaneGeometry(28, 9.5), this.lightningMistMat);
    mistFlashPlane.position.set(-1.8, 2.8, 24.5);
    mistFlashPlane.rotation.y = Math.PI;
    this.scene.add(mistFlashPlane);
  }

  private buildStormTree(x: number, y: number, z: number, scale: number): void {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.scale.setScalar(scale);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x171d22, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x0e1c20, roughness: 0.78 });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 2.5, 8), trunkMat);
    trunk.position.y = 1.25;
    root.add(trunk);

    const canopy = new THREE.Group();
    canopy.position.y = 2.4;
    const puffGeo = new THREE.DodecahedronGeometry(0.95, 1);
    for (const [px, py, pz, ps] of [
      [0, 0.75, 0, 1.18],
      [-0.68, 0.35, 0.25, 0.88],
      [0.72, 0.42, -0.2, 0.92],
      [0.12, 1.32, 0.15, 0.82],
    ] as [number, number, number, number][]) {
      const puff = new THREE.Mesh(puffGeo, leafMat);
      puff.position.set(px, py, pz);
      puff.scale.setScalar(ps);
      canopy.add(puff);
    }
    root.add(canopy);
    this.scene.add(root);
    this.stormTreeCanopies.push(canopy);
  }

  private buildRainVfx(): void {
    // V3 Fast Diagonal 3D Rain Streaks (THREE.LineSegments)
    const streakCount = 560;
    const positions = new Float32Array(streakCount * 6);
    const slantX = 0.08;
    const slantZ = 0.02;
    const streakLen = 0.56;

    for (let i = 0; i < streakCount; i++) {
      const x = (Math.random() - 0.5) * 40;
      const y = Math.random() * 7.6;
      const z = 11.15 + Math.random() * 10.85;
      const base = i * 6;
      positions[base] = x + slantX;
      positions[base + 1] = y + streakLen;
      positions[base + 2] = z - slantZ;
      positions[base + 3] = x;
      positions[base + 4] = y;
      positions[base + 5] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainLines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({
        color: 0x9adcf0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    this.rainLines.name = 'exterior_rain_streaks';
    this.rainLines.frustumCulled = false;
    this.rainParticles = this.rainLines;
    this.scene.add(this.rainLines);
  }

  private setupCctvCameras(): void {
    // V4.3 Re-aimed Tactical 4-Camera Coverage:
    // CAM01: Entrance Glass Doors & Front Floor (shows arriving/departing shoppers)
    // CAM02: Elevated 3/4 Counter View (shows BOTH Clerk behind register AND Customer in front!)
    // CAM03: Wide Diagonal Main Aisles & Chillers (shows browsing shoppers)
    // CAM04: Backroom / Warehouse Corridor
    this.cctvCameras.push(
      { id: 'CAM01', pos: new THREE.Vector3(-3.8, 3.2, 9.6), lookAt: new THREE.Vector3(0.0, 1.1, 6.2) },
      { id: 'CAM02', pos: new THREE.Vector3(-1.6, 3.05, 6.2), lookAt: new THREE.Vector3(-5.0, 1.2, 2.6) },
      { id: 'CAM03', pos: new THREE.Vector3(5.8, 3.2, 7.6), lookAt: new THREE.Vector3(0.5, 1.1, 0.2) },
      { id: 'CAM04', pos: new THREE.Vector3(-6.8, 3.2, -5.2), lookAt: new THREE.Vector3(-1.5, 1.1, -8.5) }
    );
  }

  // =========================================================================
  // VISUAL STATE UPDATERS (V1 + V2 KOPDES + V3 IMMERSION + V5 HORROR PROPS)
  // =========================================================================
  public setCounterPaymentVisual(paymentKind: CounterPaymentKind): void {
    this.currentPaymentKind = paymentKind;
    this.cashTrayGroup.visible = paymentKind !== 'none';
    this.cashNotesMesh.visible = paymentKind === 'cash';
    const isAnyLeaf = paymentKind === 'leaf' || paymentKind === 'blood_leaf';
    this.leafMoneyMesh.visible = isAnyLeaf;
    this.applyLeafMoneyShaderState(this.uvHighlightState.uvOn, isAnyLeaf);
    this.uvCashGlowMesh.visible = this.uvHighlightState.uvOn && paymentKind === 'cash';
  }

  public setCounterOrderVisuals(
    showBasket: boolean,
    paymentKind: CounterPaymentKind,
    baggedRatio = 0
  ): void {
    this.counterBasketGroup.visible = showBasket;
    if (!showBasket) {
      this.counterWetClumpProp.visible = false;
    } else if (this.counterWetClumpProp.visible) {
      this.counterWetClumpProp.position.y = 1.042;
    }
    this.setCounterPaymentVisual(paymentKind);
    const s = 0.72 + baggedRatio * 0.42;
    this.plasticBagGroup.scale.set(s, s, s);
  }

  private applyLeafMoneyShaderState(uvOn: boolean, isLeaf: boolean): void {
    const isBloodVariant = this.currentPaymentKind === 'blood_leaf';
    this.leafMoneyMesh.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      let replaced = false;
      const nextMats = mats.map((mat) => {
        if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;
        if (mat.name !== 'SpiritVeins') return mat;
        let targetMat = mat;
        if (!targetMat.userData.clonedForUv) {
          targetMat = targetMat.clone();
          targetMat.userData.clonedForUv = true;
          replaced = true;
        }
        if (uvOn && isLeaf) {
          targetMat.emissive.setHex(isBloodVariant ? 0xe01c88 : 0xc91868);
          targetMat.emissiveIntensity = isBloodVariant ? 8.5 : 6.8;
        } else if (isBloodVariant) {
          targetMat.emissive.setHex(0x62081f);
          targetMat.emissiveIntensity = 1.45;
        } else {
          targetMat.emissive.setHex(0x1f0309);
          targetMat.emissiveIntensity = 0.38;
        }
        return targetMat;
      });
      if (replaced) {
        child.material = Array.isArray(child.material) ? nextMats : nextMats[0];
      }
    });
  }

  public setUvCashHighlight(uvOn: boolean, isLeaf?: boolean): void {
    const effectiveIsLeaf =
      typeof isLeaf === 'boolean'
        ? isLeaf
        : this.currentPaymentKind === 'leaf' || this.currentPaymentKind === 'blood_leaf';
    this.uvHighlightState = { uvOn, isLeaf: effectiveIsLeaf };
    this.uvCashGlowMesh.visible = uvOn && this.cashNotesMesh.visible && !effectiveIsLeaf;
    this.applyLeafMoneyShaderState(uvOn, effectiveIsLeaf);
  }

  public setCounterWetClumpVisible(visible: boolean): void {
    this.counterWetClumpProp.visible = visible;
    this.counterWetClumpProp.position.y = this.counterBasketGroup.visible ? 1.042 : 1.024;
  }

  public setBlackoutFlashlightTaken(taken: boolean): void {
    this.blackoutFlashlightTaken = taken;
    if (this.blackoutFlashlightProp) {
      this.blackoutFlashlightProp.visible = !taken;
    }
  }

  public isBlackoutFlashlightTaken(): boolean {
    return this.blackoutFlashlightTaken;
  }

  public setMidShiftBlackout(active: boolean): void {
    this.midShiftBlackoutActive = active;
    if (!active) {
      this.stockLight.intensity = this.stockLightDesiredOn ? 8.2 : 0.35;
    } else {
      this.stockLight.intensity = 0.26;
    }
  }

  public isMidShiftBlackout(): boolean {
    return this.midShiftBlackoutActive;
  }

  public spawnCursedMask(variant: CursedMaskVariant): THREE.Group {
    return spawnCursedMaskSubmesh(variant);
  }

  public flipMaintenancePlacard(up: boolean): void {
    this.targetPlacardUp = up ? 1 : 0;
  }

  public updateFloorGuideDots(from: THREE.Vector3, to: THREE.Vector3 | null, elapsed: number): void {
    if (!to) {
      for (const dot of this.tutorialGuideDots) dot.visible = false;
      return;
    }
    for (let i = 0; i < this.tutorialGuideDots.length; i++) {
      const dot = this.tutorialGuideDots[i];
      const t = (i + 1) / (this.tutorialGuideDots.length + 1);
      dot.position.set(
        THREE.MathUtils.lerp(from.x, to.x, t),
        0.025,
        THREE.MathUtils.lerp(from.z, to.z, t)
      );
      dot.visible = true;
      const pulse = 0.45 + 0.55 * Math.sin(elapsed * 4.5 - i * 0.6);
      (dot.material as THREE.MeshBasicMaterial).opacity = pulse * 0.82;
      const sc = 0.78 + pulse * 0.32;
      dot.scale.set(sc, sc, 1);
    }
  }

  public setRadioActive(active: boolean): void {
    if (this.radioDialLight) this.radioDialLight.intensity = active ? 2.8 : 0;
    if (this.radioDialMat) this.radioDialMat.emissiveIntensity = active ? 1.8 : 0;
  }

  public setFlyingAnomaly(active: boolean): void {
    this.flyingAnomalyActive = active;
    this.flyingGoodsGroup.visible = active;
  }

  public syncShelfStockVisuals(stock: Record<string, number>): void {
    for (const key of ['aisle1', 'aisle2', 'aisle3']) {
      const count = stock[key] ?? 4;
      const list = this.shelfStockVisuals[key] || [];
      list.forEach((grp, idx) => {
        grp.visible = idx < count;
      });
    }
  }

  public setFrontDoorOpen(open: boolean): void {
    this.targetDoorOpen = open ? 1 : 0;
  }

  public setFrontDoorLocked(locked: boolean): void {
    this.doorLockLed.color.setHex(locked ? 0xff4444 : 0x55ff99);
    this.doorLockLed.emissive.setHex(locked ? 0xcc1111 : 0x33dd77);
    if (locked) this.targetDoorOpen = 0;
  }

  public setRegisterPowered(on: boolean): void {
    this.registerLed.color.setHex(on ? 0x55ffaa : 0xff5555);
    this.registerLed.emissive.setHex(on ? 0x22cc77 : 0xaa2222);
  }

  public updateRegisterDisplay(line1: string, line2 = ''): void {
    const key = `${line1}|${line2}`;
    if (key === this.lastRegisterText || !this.registerScreenSurface) return;
    this.lastRegisterText = key;
    const { ctx, texture } = this.registerScreenSurface;
    // POS Display Header with Penguin Mart brand
    ctx.fillStyle = '#071612';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#2dc48d';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = '#6ce6f2';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${BRAND_CONFIG.nameZh} · ${BRAND_CONFIG.nameEn}`, 128, 22);
    ctx.fillStyle = '#6bffb8';
    ctx.font = 'bold 40px ui-monospace, monospace';
    ctx.fillText(line1.slice(0, 12), 128, 68);
    ctx.fillStyle = '#a8e6cf';
    ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", ui-monospace, monospace';
    ctx.fillText(line2.slice(0, 18), 128, 106);
    texture.needsUpdate = true;
  }

  public setMicrowaveActive(active: boolean): void {
    this.microwaveActive = active;
    this.microwaveLed.color.setHex(active ? 0xffbb44 : 0x4cff88);
    this.microwaveLed.emissive.setHex(active ? 0xdd7711 : 0x22aa55);
  }

  public updateMicrowaveDisplay(text: string): void {
    if (text === this.lastMicrowaveText || !this.microwaveScreenSurface) return;
    this.lastMicrowaveText = text;
    const { ctx, texture } = this.microwaveScreenSurface;
    ctx.fillStyle = '#09110e';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = this.microwaveActive ? '#ffbe4f' : '#58f29c';
    ctx.font = 'bold 34px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text, 64, 44);
    texture.needsUpdate = true;
  }

  public setStockLight(on: boolean): void {
    this.stockLightDesiredOn = on;
    this.stockLight.intensity = this.midShiftBlackoutActive ? 0.26 : on ? 8.2 : 0.35;
  }

  public setAnomalyPresent(active: boolean): void {
    this.anomalyPresent = active;
  }

  public triggerLightningFlash(): void {
    this.lightningTimer = 0;
  }

  public setStaffDoorLocked(locked: boolean): void {
    this.staffDoorCollider.active = locked;
    if (locked) {
      this.staffDoorMesh.position.set(-2.5, 1.275, -4.8);
      this.staffDoorMesh.rotation.y = 0;
    } else {
      this.staffDoorMesh.position.set(-3.32, 1.275, -5.55);
      this.staffDoorMesh.rotation.y = Math.PI / 2;
    }
  }

  public updateWallClock(text: string, glitch: boolean): void {
    const key = `${text}|${glitch ? 1 : 0}`;
    if (key === this.lastClockText || !this.wallClockSurface) return;
    this.lastClockText = key;
    const { ctx, texture } = this.wallClockSurface;
    ctx.fillStyle = '#091218';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = glitch ? '#ff5c5c' : '#356070';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = glitch ? '#ff7474' : '#72e0eb';
    ctx.font = 'bold 64px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text, 128, 86);
    texture.needsUpdate = true;
  }

  public setAisleGateClosed(closed: boolean): void {
    this.aisleGateCollider.active = closed;
    const span = closed ? 2.08 : 0.09;
    this.aisleGateMesh.scale.set(span, 1, 1);
    if (this.aisleBeltBuckle) {
      this.aisleBeltBuckle.position.x = 0.038 + span;
    }
  }

  public setFridgeTremble(amount: number, showFingers: boolean): void {
    this.fridgeTremble = amount;
    this.fridgeFingers.visible = showFingers;
  }

  public setFridgeOpen(open: boolean): void {
    this.fridgeOpenAmount = open ? 1 : 0;
  }

  public triggerReceiptHand(): void {
    this.receiptHandAnim = 1.8;
    this.receiptHand.visible = true;
  }

  public setLockdownMode(active: boolean, emergencyRed: boolean): void {
    this.lockdownMode = active;
    this.emergencyPulse = emergencyRed;
  }

  public setRainVisible(visible: boolean): void {
    this.rainUserVisible = visible;
    if (this.rainLines) {
      this.rainLines.visible = visible && !this.rainCctvHidden;
    }
  }

  public update(dt: number, elapsed: number, reducedIntensity = false): void {
    // Animate diagonal 3D storm rain streaks outside the glass
    if (this.rainLines && this.rainLines.visible) {
      const pos = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const dy = dt * 15.8;
      const dx = dt * 2.25;
      const slantX = 0.08;
      const streakLen = 0.56;
      for (let i = 0; i < arr.length; i += 6) {
        let bx = arr[i + 3] - dx;
        let by = arr[i + 4] - dy;
        if (by < -0.15) {
          by = 6.9 + (i % 7) * 0.14;
          bx = ((bx + 20.5) % 40) - 20;
        } else if (bx < -20) {
          bx += 40;
        }
        arr[i] = bx + slantX;
        arr[i + 1] = by + streakLen;
        arr[i + 3] = bx;
        arr[i + 4] = by;
      }
      pos.needsUpdate = true;
    }

    // Gentle storm wind sway on across-the-street tree canopies + subtle wet road shimmer
    for (let i = 0; i < this.stormTreeCanopies.length; i++) {
      const canopy = this.stormTreeCanopies[i];
      canopy.rotation.z = Math.sin(elapsed * 1.65 + i * 1.4) * 0.048;
      canopy.rotation.x = Math.cos(elapsed * 1.25 + i * 0.9) * 0.028;
    }
    if (!reducedIntensity && this.neonRoadReflections.length > 0) {
      this.neonRoadReflections[0].opacity = 0.22 + Math.sin(elapsed * 3.4) * 0.03;
    }

    this.doorOpenAmount += (this.targetDoorOpen - this.doorOpenAmount) * Math.min(1, dt * 5);
    this.slidingDoorL.position.x = -0.9 - this.doorOpenAmount * 1.15;
    this.slidingDoorR.position.x = 0.9 + this.doorOpenAmount * 1.15;

    // Astra V4 prop_polite_placard.glb PlacardHinge smooth local-X flip animation
    this.placardUpAmount += (this.targetPlacardUp - this.placardUpAmount) * Math.min(1, dt * 10);
    if (this.maintenancePlacardGroup) {
      const hinge = this.maintenancePlacardGroup.getObjectByName('PlacardHinge');
      if (hinge) {
        hinge.rotation.x = this.placardUpAmount * Math.PI;
      } else {
        this.maintenancePlacardGroup.rotation.x = (1 - this.placardUpAmount) * (Math.PI / 2 - 0.08);
      }
    }

    // Levitating flying goods animation in Aisle 2
    if (this.flyingAnomalyActive) {
      this.flyingGoodsGroup.position.y = 1.55 + Math.sin(elapsed * 2.8) * 0.18;
      this.flyingGoodsGroup.rotation.y += dt * 1.1;
    }

    const targetRot = this.fridgeOpenAmount * -1.25;
    const jitter = this.fridgeTremble > 0 ? Math.sin(elapsed * 42) * 0.03 * this.fridgeTremble : 0;
    this.fridgeDoorPivot.rotation.y += (targetRot - this.fridgeDoorPivot.rotation.y) * Math.min(1, dt * 7);
    this.fridgeDoorPivot.rotation.y += jitter;

    if (this.receiptHandAnim > 0) {
      this.receiptHandAnim -= dt;
      const phase = Math.sin(Math.max(0, this.receiptHandAnim / 1.8) * Math.PI);
      this.receiptHand.position.y = 0.04 + phase * 0.24;
      if (this.receiptHandAnim <= 0) this.receiptHand.visible = false;
    }

    // Random ambient storm lightning + double-pulse strike envelope (0..0.28s)
    this.nextAutoLightningSec -= dt;
    if (this.nextAutoLightningSec <= 0) {
      this.nextAutoLightningSec = 19 + ((Math.sin(elapsed * 12.7) * 0.5 + 0.5) * 14);
      if (this.lightningTimer < 0) {
        this.lightningTimer = 0;
      }
    }

    if (this.lightningTimer >= 0) {
      this.lightningTimer += dt;
      const t = this.lightningTimer;
      let env = 0;
      if (t < 0.03) {
        env = t / 0.03;
      } else if (t < 0.09) {
        env = 1.0 - ((t - 0.03) / 0.06) * 0.82;
      } else if (t < 0.14) {
        env = 0.18 + ((t - 0.09) / 0.05) * 0.66;
      } else if (t < 0.28) {
        const u = 1.0 - (t - 0.14) / 0.14;
        env = 0.84 * u * u;
      } else {
        this.lightningTimer = -1;
        env = 0;
      }
      const scale = reducedIntensity ? 0.35 : 1.0;
      this.lightningLight.intensity = env * 185 * scale;
      this.lightningSkyMat.opacity = env * 0.56 * scale;
      this.lightningMistMat.opacity = env * 0.38 * scale;
    } else if (this.lightningLight.intensity !== 0) {
      this.lightningLight.intensity = 0;
      this.lightningSkyMat.opacity = 0;
      this.lightningMistMat.opacity = 0;
    }

    this.counterCctvMaterial.uniforms.uTime.value = elapsed;

    // Smoothly animate BreakerLever inside prop_fuse_breaker when tripped (mid-shift blackout or lockdown)
    const targetBreakerTripped = this.midShiftBlackoutActive || this.lockdownMode ? 1 : 0;
    this.breakerLeverAmount += (targetBreakerTripped - this.breakerLeverAmount) * Math.min(1, dt * 8);
    if (this.fuseBreakerProp) {
      const lever = this.fuseBreakerProp.getObjectByName('BreakerLever');
      if (lever) {
        lever.rotation.x = this.breakerLeverAmount * 0.96;
      }
    }

    // Keep UV vein fluorescence synced even if leaf GLB finished async loading after setUvCashHighlight
    if (this.leafMoneyMesh && this.leafMoneyMesh.visible) {
      this.applyLeafMoneyShaderState(this.uvHighlightState.uvOn, this.uvHighlightState.isLeaf);
    }

    if (this.midShiftBlackoutActive) {
      this.hemiLight.intensity = 0.095;
      this.counterSpotLight.intensity = 1.15;
    } else {
      this.hemiLight.intensity = this.lockdownMode ? 0.22 : 0.44;
      this.counterSpotLight.intensity = this.lockdownMode ? 3.2 : 14.5;
    }

    for (let i = 0; i < this.ceilingPanels.length; i++) {
      const baseMult = this.ceilingBaseMultipliers[i] ?? 1.0;
      let mult = baseMult;
      let flickered = false;

      if (this.midShiftBlackoutActive) {
        const dyingSpark =
          !reducedIntensity && i === 1 && Math.sin(elapsed * 17.3) > 0.94 ? 0.14 : 0.035;
        mult = baseMult * dyingSpark;
        flickered = true;
      } else if (this.lockdownMode) {
        mult = baseMult * (reducedIntensity ? 0.45 : Math.sin(elapsed * 2.2 + i * 1.5) > 0 ? 0.85 : 0.18);
      } else if (i === 4 && this.anomalyPresent && !reducedIntensity) {
        // Aisle 2 unstable fluorescent ballast stutter when an anomaly is inside the store
        const wA = Math.sin(elapsed * 23.7);
        const wB = Math.sin(elapsed * 41.3 + 1.7);
        const wC = Math.cos(elapsed * 9.1);
        if (wA > 0.36 && wB > 0.1) {
          mult = baseMult * (wC > 0 ? 0.14 : 0.34);
          flickered = true;
        } else if (wA < -0.76) {
          mult = baseMult * 0.42;
          flickered = true;
        }
      } else if (!reducedIntensity && i === 4 && Math.sin(elapsed * 19) > 0.96) {
        mult = baseMult * 0.58;
      }

      const panelLight = this.ceilingLightForPanel[i];
      if (panelLight) {
        panelLight.intensity = 18.5 * mult;
      }
      this.ceilingPanels[i].emissiveIntensity = 1.45 * mult;
      this.ceilingPanels[i].emissive.setHex(
        this.midShiftBlackoutActive ? 0x244652 : flickered ? 0x6cd8eb : 0x9ceef7
      );
    }

    for (const em of this.emergencyLights) {
      if (this.midShiftBlackoutActive && !this.emergencyPulse) {
        em.intensity = 1.65;
      } else if (!this.emergencyPulse) {
        em.intensity = 0;
      } else {
        em.intensity = reducedIntensity ? 4.5 + Math.sin(elapsed * 1.6) * 1.2 : 6 + Math.sin(elapsed * 5.2) * 5;
      }
    }
  }
}
