import type { ActorId } from '../entities/ActorManager';

export type AnomalyTellType =
  | 'none'
  | 'nv_invisible' // Missing on CCTV Night Vision!
  | 'leaf_money' // Pays with wet dark veined leaves instead of $ bills!
  | 'phantom_child' // Second item blank barcode + child missing on CCTV!
  | 'full_name_lure' // Calls clerk by full name + CCTV reflection stares at camera!
  | 'back_head_twist' // Uniform clone + 180-deg head twist on CCTV NV + leaf money!
  | 'wet_clump' // Wet hair & dark ichor clump inside shopping basket!
  | 'cursed_mask_void' // Featureless pale wax face overlay!
  | 'cursed_mask_smile' // Stretched grin + pitch-black hollow eyes!
  | 'bait_switch_3am' // Enters looking normal, phase-shifts mid-checkout at 03:00 AM!
  | 'blood_leaf_money'; // Pays with blood-vein spirit leaves glowing intensely under UV!

export type UncannyBehaviorType =
  | 'none'
  | 'neck_twitch'
  | 'head_snap_180'
  | 'hover_glide'
  | 'eye_lock_stare';

export type KickOutReactionType = 'calm_hiss' | 'window_stare' | 'glass_slam_return';

export interface ShopperProfile {
  id: string;
  actorId: ActorId;
  companionActorId?: ActorId;
  isAnomaly: boolean;
  tell: AnomalyTellType;
  shopperKey:
    | 'villagerRegular'
    | 'hungryStudent'
    | 'tiredWorker'
    | 'leafPayer'
    | 'nvPhantom'
    | 'nameCaller'
    | 'shroudCustomer'
    | 'backHead'
    | 'nightCourier'
    | 'blankStare';
  shiftMinute: number;
  aisleVisit: 'aisle1' | 'aisle2' | 'aisle3';
  browseWaypoint: [number, number];
  items: string[]; // Item IDs placed into shopping basket ($5 default or itemPrices[i])
  itemPrices?: number[]; // Optional dynamic prices summing to $5-$35
  tenderedCash: number; // $10, $20, or $50; ignored if leaf_money / blood_leaf_money
  expectedChange: number; // Exact change due ($)
  uncannyBehavior?: UncannyBehaviorType;
  maskVariant?: 'blank_void' | 'wide_smile';
  hasWetClump?: boolean;
  kickOutReaction?: KickOutReactionType;
  reactionWindowSec?: number;
  triggersEnvEvent?:
    | 'flying_goods'
    | 'wet_footprints'
    | 'cursed_radio'
    | 'post_2am_phone'
    | 'witching_3am';
}

export interface ShiftConfig {
  shiftNumber: number; // 1..5 Standard, 6..10 Overtime
  isOvertime: boolean;
  codeName: string;
  titleKey: 'shift1' | 'shift2' | 'shift3' | 'shift4' | 'shift5' | 'overtime';
  shopperCount: number;
  pinboardAssistDefault: boolean;
  maxStrikes: number;
  wageMultiplier: number;
  reactionWindowSec: number;
  mandatoryBlackoutMinute: number | null;
  shelfPeekEnabled: boolean;
  windowSlamEnabled: boolean;
  phoneRadioSabotageMinute: number | null;
  bossFinalAudit: boolean;
  rotatingRulesIntervalMin: number | null;
  dynamicCashMath: boolean;
}

export const KOPDES_SHIFT_QUEUE: readonly ShopperProfile[] = [
  {
    id: 'q1_wattan',
    actorId: 'wattan',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'villagerRegular',
    shiftMinute: 25,
    aisleVisit: 'aisle1',
    browseWaypoint: [-0.9, 1.4],
    items: ['item_tea', 'item_bread'], // 2 x $5 = $10
    itemPrices: [5, 5],
    tenderedCash: 10,
    expectedChange: 0,
    uncannyBehavior: 'none',
  },
  {
    id: 'q2_nv_student',
    actorId: 'student',
    isAnomaly: true,
    tell: 'nv_invisible',
    shopperKey: 'nvPhantom',
    shiftMinute: 68,
    aisleVisit: 'aisle2',
    browseWaypoint: [2.2, 1.1],
    items: ['item_noodles', 'item_water'],
    itemPrices: [5, 5],
    tenderedCash: 10,
    expectedChange: 0,
    uncannyBehavior: 'eye_lock_stare',
    kickOutReaction: 'window_stare',
    triggersEnvEvent: 'flying_goods',
  },
  {
    id: 'q3_delivery_worker',
    actorId: 'delivery',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'nightCourier',
    shiftMinute: 112,
    aisleVisit: 'aisle2',
    browseWaypoint: [2.2, 0.4],
    items: ['item_coffee', 'item_snack'], // 2 x $5 = $10, pays $20 -> Change $10!
    itemPrices: [5, 5],
    tenderedCash: 20,
    expectedChange: 10,
    uncannyBehavior: 'none',
    triggersEnvEvent: 'wet_footprints',
  },
  {
    id: 'q4_polite_leaf',
    actorId: 'polite',
    isAnomaly: true,
    tell: 'leaf_money',
    shopperKey: 'leafPayer',
    shiftMinute: 145,
    aisleVisit: 'aisle3',
    browseWaypoint: [3.6, 0.8],
    items: ['item_water'], // 1 x $5 = $5, drops wet dark leaves on cash tray!
    itemPrices: [5],
    tenderedCash: 5,
    expectedChange: 0,
    uncannyBehavior: 'neck_twitch',
    kickOutReaction: 'calm_hiss',
    triggersEnvEvent: 'post_2am_phone',
  },
  {
    id: 'q5_mother_phantom_child',
    actorId: 'mother',
    companionActorId: 'child',
    isAnomaly: true,
    tell: 'phantom_child',
    shopperKey: 'shroudCustomer',
    shiftMinute: 172,
    aisleVisit: 'aisle3',
    browseWaypoint: [3.6, 1.5],
    items: ['item_juice_1', 'item_juice_2'], // Second juice has NO barcode + child missing on CCTV!
    itemPrices: [5, 0],
    tenderedCash: 10,
    expectedChange: 0,
    uncannyBehavior: 'hover_glide',
    kickOutReaction: 'window_stare',
    triggersEnvEvent: 'witching_3am',
  },
  {
    id: 'q6_red_guest_lure',
    actorId: 'red_guest',
    isAnomaly: true,
    tell: 'full_name_lure',
    shopperKey: 'nameCaller',
    shiftMinute: 220,
    aisleVisit: 'aisle1',
    browseWaypoint: [-0.9, 2.0],
    items: ['item_tea'],
    itemPrices: [5],
    tenderedCash: 10,
    expectedChange: 5,
    uncannyBehavior: 'hover_glide',
    kickOutReaction: 'glass_slam_return',
    reactionWindowSec: 10.5,
    triggersEnvEvent: 'cursed_radio',
  },
  {
    id: 'q7_tired_human',
    actorId: 'mother',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'tiredWorker',
    shiftMinute: 265,
    aisleVisit: 'aisle1',
    browseWaypoint: [-0.9, 0.5],
    items: ['item_rice', 'item_bread', 'item_tea'], // 3 x $5 = $15, pays $20 -> Change $5!
    itemPrices: [5, 5, 5],
    tenderedCash: 20,
    expectedChange: 5,
    uncannyBehavior: 'none',
  },
  {
    id: 'q8_back_head_clerk',
    actorId: 'duplicate_clerk',
    isAnomaly: true,
    tell: 'back_head_twist',
    shopperKey: 'backHead',
    shiftMinute: 310,
    aisleVisit: 'aisle2',
    browseWaypoint: [2.2, 1.8],
    items: ['item_noodles'],
    itemPrices: [5],
    tenderedCash: 10,
    expectedChange: 5,
    uncannyBehavior: 'head_snap_180',
    kickOutReaction: 'glass_slam_return',
  },
];

export function getShiftConfig(shiftNumber: number): ShiftConfig {
  const s = Math.max(1, Math.min(10, Math.floor(shiftNumber || 1)));
  if (s === 1) {
    return {
      shiftNumber: 1,
      isOvertime: false,
      codeName: 'First Midnight',
      titleKey: 'shift1',
      shopperCount: KOPDES_SHIFT_QUEUE.length,
      pinboardAssistDefault: true,
      maxStrikes: 3,
      wageMultiplier: 1.0,
      reactionWindowSec: 14,
      mandatoryBlackoutMinute: null,
      shelfPeekEnabled: false,
      windowSlamEnabled: false,
      phoneRadioSabotageMinute: null,
      bossFinalAudit: false,
      rotatingRulesIntervalMin: null,
      dynamicCashMath: false,
    };
  }
  if (s === 2) {
    return {
      shiftNumber: 2,
      isOvertime: false,
      codeName: 'Rain Never Stops',
      titleKey: 'shift2',
      shopperCount: 8,
      pinboardAssistDefault: false,
      maxStrikes: 3,
      wageMultiplier: 1.15,
      reactionWindowSec: 11,
      mandatoryBlackoutMinute: null,
      shelfPeekEnabled: true,
      windowSlamEnabled: true,
      phoneRadioSabotageMinute: null,
      bossFinalAudit: false,
      rotatingRulesIntervalMin: null,
      dynamicCashMath: true,
    };
  }
  if (s === 3) {
    return {
      shiftNumber: 3,
      isOvertime: false,
      codeName: 'Three AM',
      titleKey: 'shift3',
      shopperCount: 10,
      pinboardAssistDefault: false,
      maxStrikes: 3,
      wageMultiplier: 1.3,
      reactionWindowSec: 9.5,
      mandatoryBlackoutMinute: 120,
      shelfPeekEnabled: true,
      windowSlamEnabled: true,
      phoneRadioSabotageMinute: null,
      bossFinalAudit: false,
      rotatingRulesIntervalMin: null,
      dynamicCashMath: true,
    };
  }
  if (s === 4) {
    return {
      shiftNumber: 4,
      isOvertime: false,
      codeName: 'Archive Error',
      titleKey: 'shift4',
      shopperCount: 11,
      pinboardAssistDefault: false,
      maxStrikes: 3,
      wageMultiplier: 1.5,
      reactionWindowSec: 7.0,
      mandatoryBlackoutMinute: 120,
      shelfPeekEnabled: true,
      windowSlamEnabled: true,
      phoneRadioSabotageMinute: 270,
      bossFinalAudit: false,
      rotatingRulesIntervalMin: null,
      dynamicCashMath: true,
    };
  }
  if (s === 5) {
    return {
      shiftNumber: 5,
      isOvertime: false,
      codeName: 'Manager Final Audit',
      titleKey: 'shift5',
      shopperCount: 12,
      pinboardAssistDefault: false,
      maxStrikes: 3,
      wageMultiplier: 1.75,
      reactionWindowSec: 6.5,
      mandatoryBlackoutMinute: 120,
      shelfPeekEnabled: true,
      windowSlamEnabled: true,
      phoneRadioSabotageMinute: 270,
      bossFinalAudit: true,
      rotatingRulesIntervalMin: null,
      dynamicCashMath: true,
    };
  }

  // Overtime Shifts 6..10
  return {
    shiftNumber: s,
    isOvertime: true,
    codeName: `Overtime Night ${s}`,
    titleKey: 'overtime',
    shopperCount: Math.min(14, 12 + Math.floor((s - 6) / 2)),
    pinboardAssistDefault: false,
    maxStrikes: s >= 8 ? 2 : 3,
    wageMultiplier: 2.0,
    reactionWindowSec: Math.max(5.5, 7.0 - (s - 6) * 0.35),
    mandatoryBlackoutMinute: 120,
    shelfPeekEnabled: true,
    windowSlamEnabled: true,
    phoneRadioSabotageMinute: 270,
    bossFinalAudit: s === 10,
    rotatingRulesIntervalMin: 120,
    dynamicCashMath: true,
  };
}

const VALID_SCANNABLE_ITEMS = [
  'item_tea',
  'item_bread',
  'item_rice',
  'item_noodles',
  'item_snack',
  'item_coffee',
  'item_water',
  'item_juice_1',
] as const;

const AISLE_WAYPOINTS: Record<'aisle1' | 'aisle2' | 'aisle3', Array<[number, number]>> = {
  aisle1: [
    [-0.9, 1.4],
    [-0.9, 0.5],
    [-0.9, 2.0],
  ],
  aisle2: [
    [2.2, 1.1],
    [2.2, 0.4],
    [2.2, 1.8],
  ],
  aisle3: [
    [3.6, 0.8],
    [3.6, 1.5],
    [3.6, 0.2],
  ],
};

interface ShopperArchetype {
  actorId: ActorId;
  companionActorId?: ActorId;
  isAnomaly: boolean;
  tell: AnomalyTellType;
  shopperKey: ShopperProfile['shopperKey'];
  uncannyBehavior: UncannyBehaviorType;
  maskVariant?: 'blank_void' | 'wide_smile';
  hasWetClump?: boolean;
  kickOutReaction?: KickOutReactionType;
  minShift: number;
}

const HUMAN_ARCHETYPES: readonly ShopperArchetype[] = [
  {
    actorId: 'wattan',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'villagerRegular',
    uncannyBehavior: 'none',
    minShift: 1,
  },
  {
    actorId: 'delivery',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'nightCourier',
    uncannyBehavior: 'none',
    minShift: 1,
  },
  {
    actorId: 'mother',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'tiredWorker',
    uncannyBehavior: 'none',
    minShift: 1,
  },
  {
    actorId: 'student',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'hungryStudent',
    uncannyBehavior: 'none',
    minShift: 2,
  },
  {
    actorId: 'polite',
    isAnomaly: false,
    tell: 'none',
    shopperKey: 'blankStare',
    uncannyBehavior: 'none',
    minShift: 2,
  },
];

const ANOMALY_ARCHETYPES: readonly ShopperArchetype[] = [
  {
    actorId: 'student',
    isAnomaly: true,
    tell: 'nv_invisible',
    shopperKey: 'nvPhantom',
    uncannyBehavior: 'eye_lock_stare',
    kickOutReaction: 'window_stare',
    minShift: 1,
  },
  {
    actorId: 'polite',
    isAnomaly: true,
    tell: 'leaf_money',
    shopperKey: 'leafPayer',
    uncannyBehavior: 'neck_twitch',
    kickOutReaction: 'calm_hiss',
    minShift: 1,
  },
  {
    actorId: 'polite',
    isAnomaly: true,
    tell: 'blood_leaf_money',
    shopperKey: 'leafPayer',
    uncannyBehavior: 'neck_twitch',
    kickOutReaction: 'window_stare',
    minShift: 2,
  },
  {
    actorId: 'mother',
    companionActorId: 'child',
    isAnomaly: true,
    tell: 'phantom_child',
    shopperKey: 'shroudCustomer',
    uncannyBehavior: 'hover_glide',
    kickOutReaction: 'window_stare',
    minShift: 2,
  },
  {
    actorId: 'polite',
    isAnomaly: true,
    tell: 'wet_clump',
    shopperKey: 'blankStare',
    uncannyBehavior: 'neck_twitch',
    hasWetClump: true,
    kickOutReaction: 'calm_hiss',
    minShift: 3,
  },
  {
    actorId: 'student',
    isAnomaly: true,
    tell: 'bait_switch_3am',
    shopperKey: 'hungryStudent',
    uncannyBehavior: 'eye_lock_stare',
    kickOutReaction: 'glass_slam_return',
    minShift: 3,
  },
  {
    actorId: 'wattan',
    isAnomaly: true,
    tell: 'cursed_mask_void',
    shopperKey: 'blankStare',
    uncannyBehavior: 'neck_twitch',
    maskVariant: 'blank_void',
    kickOutReaction: 'window_stare',
    minShift: 4,
  },
  {
    actorId: 'mother',
    isAnomaly: true,
    tell: 'cursed_mask_smile',
    shopperKey: 'blankStare',
    uncannyBehavior: 'eye_lock_stare',
    maskVariant: 'wide_smile',
    kickOutReaction: 'glass_slam_return',
    minShift: 4,
  },
  {
    actorId: 'duplicate_clerk',
    isAnomaly: true,
    tell: 'back_head_twist',
    shopperKey: 'backHead',
    uncannyBehavior: 'head_snap_180',
    kickOutReaction: 'glass_slam_return',
    minShift: 4,
  },
  {
    actorId: 'red_guest',
    isAnomaly: true,
    tell: 'full_name_lure',
    shopperKey: 'nameCaller',
    uncannyBehavior: 'hover_glide',
    kickOutReaction: 'glass_slam_return',
    minShift: 4,
  },
];

function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function pickTenderedBill(total: number, rng: () => number): 10 | 20 | 50 {
  if (total <= 10) {
    const r = rng();
    if (r < 0.55) return 10;
    if (r < 0.9) return 20;
    return 50;
  }
  if (total <= 20) {
    return rng() < 0.72 ? 20 : 50;
  }
  return 50;
}

export function buildShiftQueue(shiftNumber: number, seed?: number): ShopperProfile[] {
  const cfg = getShiftConfig(shiftNumber);
  if (cfg.shiftNumber === 1) {
    return KOPDES_SHIFT_QUEUE.map((entry) => ({
      ...entry,
      items: [...entry.items],
      itemPrices: entry.itemPrices ? [...entry.itemPrices] : undefined,
      browseWaypoint: [entry.browseWaypoint[0], entry.browseWaypoint[1]],
    }));
  }

  const resolvedSeed =
    typeof seed === 'number' && Number.isFinite(seed)
      ? Math.floor(seed) + cfg.shiftNumber * 7919
      : Math.floor(Math.random() * 0x7fffffff) ^ (cfg.shiftNumber * 104729);
  const rng = createSeededRng(resolvedSeed);

  const eligibleHumans = HUMAN_ARCHETYPES.filter((a) => a.minShift <= cfg.shiftNumber);
  const eligibleAnomalies = ANOMALY_ARCHETYPES.filter((a) => a.minShift <= cfg.shiftNumber);

  // Guarantee signature anomalies per shift milestone
  const mandatoryTells: AnomalyTellType[] = [];
  if (cfg.shiftNumber === 2) {
    mandatoryTells.push('leaf_money', 'nv_invisible', 'blood_leaf_money');
  } else if (cfg.shiftNumber === 3) {
    mandatoryTells.push('wet_clump', 'bait_switch_3am', 'phantom_child', 'blood_leaf_money');
  } else if (cfg.shiftNumber === 4) {
    mandatoryTells.push('cursed_mask_void', 'cursed_mask_smile', 'back_head_twist', 'full_name_lure');
  } else if (cfg.shiftNumber >= 5) {
    mandatoryTells.push(
      'blood_leaf_money',
      'wet_clump',
      'cursed_mask_smile',
      'bait_switch_3am',
      'back_head_twist',
      'full_name_lure'
    );
  }

  const targetAnomalyCount = Math.min(
    cfg.shopperCount - 2,
    Math.max(mandatoryTells.length, Math.round(cfg.shopperCount * (cfg.isOvertime ? 0.65 : 0.56)))
  );

  const slotFlags: boolean[] = Array.from({ length: cfg.shopperCount }, (_, idx) => idx < targetAnomalyCount);
  // Keep slot 0 human on Shift 2-3 for pacing, then Fisher-Yates shuffle remaining slots
  for (let i = slotFlags.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = slotFlags[i];
    slotFlags[i] = slotFlags[j];
    slotFlags[j] = tmp;
  }
  if (cfg.shiftNumber <= 3 && slotFlags[0]) {
    const firstHumanIdx = slotFlags.findIndex((v) => !v);
    if (firstHumanIdx > 0) {
      slotFlags[0] = false;
      slotFlags[firstHumanIdx] = true;
    }
  }

  // Shuffle mandatory tells so they appear unpredictably across anomaly slots
  for (let i = mandatoryTells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = mandatoryTells[i];
    mandatoryTells[i] = mandatoryTells[j];
    mandatoryTells[j] = tmp;
  }

  const aisles: Array<'aisle1' | 'aisle2' | 'aisle3'> = ['aisle1', 'aisle2', 'aisle3'];
  const pricePool = [5, 5, 10, 10, 15];
  const queue: ShopperProfile[] = [];
  let mandatoryCursor = 0;
  let lastActorId: ActorId | null = null;

  const spanStart = 22;
  const spanEnd = cfg.bossFinalAudit ? 318 : 336;
  const stepMin = (spanEnd - spanStart) / Math.max(1, cfg.shopperCount - 1);

  for (let i = 0; i < cfg.shopperCount; i++) {
    const wantAnomaly = slotFlags[i];
    const shiftMinute = Math.min(345, Math.round(spanStart + i * stepMin + (rng() - 0.5) * 8));

    let chosen: ShopperArchetype;
    if (wantAnomaly) {
      let forcedTell: AnomalyTellType | undefined;
      if (mandatoryCursor < mandatoryTells.length) {
        forcedTell = mandatoryTells[mandatoryCursor++];
      }
      // Prefer bait_switch_3am near 03:00 AM (160..210m) when available
      if (shiftMinute >= 165 && shiftMinute <= 205 && cfg.shiftNumber >= 3 && rng() < 0.45) {
        forcedTell = 'bait_switch_3am';
      }
      const match = forcedTell ? eligibleAnomalies.find((a) => a.tell === forcedTell) : undefined;
      if (match) {
        chosen = match;
      } else {
        const filtered = eligibleAnomalies.filter((a) => a.actorId !== lastActorId);
        const pool = filtered.length > 0 ? filtered : eligibleAnomalies;
        chosen = pool[Math.floor(rng() * pool.length)];
      }
    } else {
      const filtered = eligibleHumans.filter((a) => a.actorId !== lastActorId);
      const pool = filtered.length > 0 ? filtered : eligibleHumans;
      chosen = pool[Math.floor(rng() * pool.length)];
    }
    lastActorId = chosen.actorId;

    const aisleVisit = aisles[Math.floor(rng() * aisles.length)];
    const wpOptions = AISLE_WAYPOINTS[aisleVisit];
    const wp = wpOptions[Math.floor(rng() * wpOptions.length)];

    // Pick 1..3 distinct items ($5 - $35 total)
    let items: string[];
    let itemPrices: number[];
    if (chosen.tell === 'phantom_child') {
      items = ['item_juice_1', 'item_juice_2'];
      itemPrices = [5, 0];
    } else {
      const itemCount = 1 + Math.floor(rng() * 3); // 1..3 unique items
      const bagPool = [...VALID_SCANNABLE_ITEMS];
      items = [];
      itemPrices = [];
      let runningTotal = 0;
      for (let k = 0; k < itemCount && bagPool.length > 0; k++) {
        const pickIdx = Math.floor(rng() * bagPool.length);
        const itemId = bagPool.splice(pickIdx, 1)[0];
        const remainingCap = 35 - runningTotal - (itemCount - k - 1) * 5;
        let price = cfg.dynamicCashMath ? pricePool[Math.floor(rng() * pricePool.length)] : 5;
        if (price > remainingCap) price = Math.max(5, Math.floor(remainingCap / 5) * 5);
        items.push(itemId);
        itemPrices.push(price);
        runningTotal += price;
      }
    }

    const totalCost = Math.max(5, Math.min(35, itemPrices.reduce((acc, v) => acc + v, 0)));
    const isLeafTell = chosen.tell === 'leaf_money' || chosen.tell === 'blood_leaf_money';
    const tenderedCash = isLeafTell ? totalCost : pickTenderedBill(totalCost, rng);
    const expectedChange = isLeafTell ? 0 : Math.max(0, tenderedCash - totalCost);

    let triggersEnvEvent: ShopperProfile['triggersEnvEvent'];
    if (cfg.mandatoryBlackoutMinute !== null && Math.abs(shiftMinute - 120) <= 22 && i >= 2 && i <= 4) {
      triggersEnvEvent = 'post_2am_phone';
    } else if (shiftMinute >= 170 && shiftMinute <= 198) {
      triggersEnvEvent = 'witching_3am';
    } else if (cfg.phoneRadioSabotageMinute !== null && Math.abs(shiftMinute - 270) <= 24) {
      triggersEnvEvent = 'cursed_radio';
    } else if (i === 1 && rng() < 0.65) {
      triggersEnvEvent = 'flying_goods';
    } else if (i === 2 && rng() < 0.6) {
      triggersEnvEvent = 'wet_footprints';
    }

    queue.push({
      id: `s${cfg.shiftNumber}_q${i + 1}_${chosen.actorId}`,
      actorId: chosen.actorId,
      companionActorId: chosen.companionActorId,
      isAnomaly: chosen.isAnomaly,
      tell: chosen.tell,
      shopperKey: chosen.shopperKey,
      shiftMinute,
      aisleVisit,
      browseWaypoint: [wp[0], wp[1]],
      items,
      itemPrices,
      tenderedCash,
      expectedChange,
      uncannyBehavior: chosen.uncannyBehavior,
      maskVariant: chosen.maskVariant,
      hasWetClump: chosen.hasWetClump,
      kickOutReaction: chosen.kickOutReaction,
      reactionWindowSec: cfg.reactionWindowSec,
      triggersEnvEvent,
    });
  }

  return queue;
}
