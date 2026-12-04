import type { ActorId } from '../entities/ActorManager';

export type AnomalyTellType =
  | 'none'
  | 'nv_invisible' // Missing on CCTV Night Vision!
  | 'leaf_money' // Pays with wet dark veined leaves instead of $ bills!
  | 'phantom_child' // Second item blank barcode + child missing on CCTV!
  | 'full_name_lure' // Calls clerk by full name + CCTV reflection stares at camera!
  | 'back_head_twist'; // Uniform clone + 180-deg head twist on CCTV NV + leaf money!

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
    | 'nightCourier';
  shiftMinute: number;
  aisleVisit: 'aisle1' | 'aisle2' | 'aisle3';
  browseWaypoint: [number, number];
  items: string[]; // Item IDs placed into shopping basket ($5 each)
  tenderedCash: number; // e.g. 10 or 20 ($); ignored if leaf_money
  expectedChange: number; // 0, 5, or 10 ($)
  triggersEnvEvent?: 'flying_goods' | 'wet_footprints' | 'cursed_radio' | 'post_2am_phone' | 'witching_3am';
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
    tenderedCash: 10,
    expectedChange: 0,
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
    tenderedCash: 10,
    expectedChange: 0,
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
    tenderedCash: 20,
    expectedChange: 10,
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
    items: ['item_water'], // 1 x $5 = $5, but drops wet dark leaves on cash tray!
    tenderedCash: 5,
    expectedChange: 0,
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
    tenderedCash: 10,
    expectedChange: 0,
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
    tenderedCash: 10,
    expectedChange: 5,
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
    tenderedCash: 20,
    expectedChange: 5,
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
    tenderedCash: 10,
    expectedChange: 5,
  },
];
