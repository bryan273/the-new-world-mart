import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type PropId =
  | 'prop_cursed_receipt_hand'
  | 'prop_fridge_frozen_hand'
  | 'prop_reflection_ghost'
  | 'prop_lightning_watcher'
  | 'prop_service_bell'
  | 'prop_cash_tray'
  | 'prop_mop_bucket'
  | 'prop_fuse_breaker'
  | 'prop_leaf_money_blood'
  | 'prop_blackout_flashlight'
  | 'prop_cursed_mask_face'
  | 'prop_anomaly_wet_clump'
  | 'prop_gondola_shelf'
  | 'prop_glass_chiller'
  | 'prop_checkout_counter'
  | 'prop_pos_register'
  | 'prop_barcode_scanner'
  | 'prop_reject_bell'
  | 'prop_bag_stand'
  | 'prop_plastic_bag'
  | 'prop_cctv_crt'
  | 'prop_microwave_oven'
  | 'prop_warehouse_rack'
  | 'prop_utility_sink'
  | 'prop_staff_locker'
  | 'prop_vintage_radio'
  | 'prop_store_phone'
  | 'item_cup_noodles'
  | 'item_water_bottle'
  | 'item_tea_carton'
  | 'item_milk_bread'
  | 'item_snack_chips'
  | 'item_canned_coffee'
  | 'item_juice_box'
  | 'item_rice_sack'
  | 'prop_shopping_basket'
  | 'prop_cardboard_crate'
  | 'prop_cursed_parcel'
  | 'prop_cash_notes'
  | 'prop_leaf_money'
  | 'prop_uv_penlight'
  | 'prop_time_clock_wall'
  | 'prop_polite_placard'
  | 'prop_oden_steamer'
  | 'prop_window_bar_set'
  | 'prop_receipt_printer';

export type CursedMaskVariant = 'blank_void' | 'wide_smile';

export interface SpawnPropOptions {
  scale?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

interface PropFallbackSpec {
  dims: [number, number, number];
  color: number;
  accent: number;
}

export const ALL_PROP_IDS: readonly PropId[] = [
  'prop_cursed_receipt_hand',
  'prop_fridge_frozen_hand',
  'prop_reflection_ghost',
  'prop_lightning_watcher',
  'prop_service_bell',
  'prop_cash_tray',
  'prop_mop_bucket',
  'prop_fuse_breaker',
  'prop_leaf_money_blood',
  'prop_blackout_flashlight',
  'prop_cursed_mask_face',
  'prop_anomaly_wet_clump',
  'prop_gondola_shelf',
  'prop_glass_chiller',
  'prop_checkout_counter',
  'prop_pos_register',
  'prop_barcode_scanner',
  'prop_reject_bell',
  'prop_bag_stand',
  'prop_plastic_bag',
  'prop_cctv_crt',
  'prop_microwave_oven',
  'prop_warehouse_rack',
  'prop_utility_sink',
  'prop_staff_locker',
  'prop_vintage_radio',
  'prop_store_phone',
  'item_cup_noodles',
  'item_water_bottle',
  'item_tea_carton',
  'item_milk_bread',
  'item_snack_chips',
  'item_canned_coffee',
  'item_juice_box',
  'item_rice_sack',
  'prop_shopping_basket',
  'prop_cardboard_crate',
  'prop_cursed_parcel',
  'prop_cash_notes',
  'prop_leaf_money',
  'prop_uv_penlight',
  'prop_time_clock_wall',
  'prop_polite_placard',
  'prop_oden_steamer',
  'prop_window_bar_set',
  'prop_receipt_printer',
] as const;

export const PROP_FILES: Record<PropId, string> = {
  prop_cursed_receipt_hand: './models/props/prop_cursed_receipt_hand.glb',
  prop_fridge_frozen_hand: './models/props/prop_fridge_frozen_hand.glb',
  prop_reflection_ghost: './models/props/prop_reflection_ghost.glb',
  prop_lightning_watcher: './models/props/prop_lightning_watcher.glb',
  prop_service_bell: './models/props/prop_service_bell.glb',
  prop_cash_tray: './models/props/prop_cash_tray.glb',
  prop_mop_bucket: './models/props/prop_mop_bucket.glb',
  prop_fuse_breaker: './models/props/prop_fuse_breaker.glb',
  prop_leaf_money_blood: './models/props/prop_leaf_money_blood.glb',
  prop_blackout_flashlight: './models/props/prop_blackout_flashlight.glb',
  prop_cursed_mask_face: './models/props/prop_cursed_mask_face.glb',
  prop_anomaly_wet_clump: './models/props/prop_anomaly_wet_clump.glb',
  prop_gondola_shelf: './models/props/prop_gondola_shelf.glb',
  prop_glass_chiller: './models/props/prop_glass_chiller.glb',
  prop_checkout_counter: './models/props/prop_checkout_counter.glb',
  prop_pos_register: './models/props/prop_pos_register.glb',
  prop_barcode_scanner: './models/props/prop_barcode_scanner.glb',
  prop_reject_bell: './models/props/prop_reject_bell.glb',
  prop_bag_stand: './models/props/prop_bag_stand.glb',
  prop_plastic_bag: './models/props/prop_plastic_bag.glb',
  prop_cctv_crt: './models/props/prop_cctv_crt.glb',
  prop_microwave_oven: './models/props/prop_microwave_oven.glb',
  prop_warehouse_rack: './models/props/prop_warehouse_rack.glb',
  prop_utility_sink: './models/props/prop_utility_sink.glb',
  prop_staff_locker: './models/props/prop_staff_locker.glb',
  prop_vintage_radio: './models/props/prop_vintage_radio.glb',
  prop_store_phone: './models/props/prop_store_phone.glb',
  item_cup_noodles: './models/props/item_cup_noodles.glb',
  item_water_bottle: './models/props/item_water_bottle.glb',
  item_tea_carton: './models/props/item_tea_carton.glb',
  item_milk_bread: './models/props/item_milk_bread.glb',
  item_snack_chips: './models/props/item_snack_chips.glb',
  item_canned_coffee: './models/props/item_canned_coffee.glb',
  item_juice_box: './models/props/item_juice_box.glb',
  item_rice_sack: './models/props/item_rice_sack.glb',
  prop_shopping_basket: './models/props/prop_shopping_basket.glb',
  prop_cardboard_crate: './models/props/prop_cardboard_crate.glb',
  prop_cursed_parcel: './models/props/prop_cursed_parcel.glb',
  prop_cash_notes: './models/props/prop_cash_notes.glb',
  prop_leaf_money: './models/props/prop_leaf_money.glb',
  prop_uv_penlight: './models/props/prop_uv_penlight.glb',
  prop_time_clock_wall: './models/props/prop_time_clock_wall.glb',
  prop_polite_placard: './models/props/prop_polite_placard.glb',
  prop_oden_steamer: './models/props/prop_oden_steamer.glb',
  prop_window_bar_set: './models/props/prop_window_bar_set.glb',
  prop_receipt_printer: './models/props/prop_receipt_printer.glb',
};

const PROP_FALLBACK_SPECS: Record<PropId, PropFallbackSpec> = {
  prop_cursed_receipt_hand: { dims: [0.15, 0.25, 0.08], color: 0x9aabb3, accent: 0x7e7581 },
  prop_fridge_frozen_hand: { dims: [0.17, 0.25, 0.08], color: 0x95c2c6, accent: 0x8d9bb1 },
  prop_reflection_ghost: { dims: [0.7, 1.81, 0.44], color: 0x7d1727, accent: 0x15141d },
  prop_lightning_watcher: { dims: [0.7, 2.15, 0.44], color: 0x26333c, accent: 0x15191e },
  prop_service_bell: { dims: [0.114, 0.071, 0.114], color: 0x25282a, accent: 0x382f2d },
  prop_cash_tray: { dims: [0.29, 0.023, 0.208], color: 0x293b4e, accent: 0x28313c },
  prop_mop_bucket: { dims: [0.5, 1.33, 0.33], color: 0xd3a42c, accent: 0x252a2b },
  prop_fuse_breaker: { dims: [0.51, 0.66, 0.2], color: 0x69777a, accent: 0x536164 },
  prop_leaf_money_blood: { dims: [0.18, 0.031, 0.11], color: 0x294332, accent: 0x762236 },
  prop_blackout_flashlight: { dims: [0.094, 0.094, 0.204], color: 0x272c31, accent: 0xd3a83d },
  prop_cursed_mask_face: { dims: [0.18, 0.219, 0.065], color: 0xc6b9a6, accent: 0x131019 },
  prop_anomaly_wet_clump: { dims: [0.25, 0.05, 0.18], color: 0x272029, accent: 0x171820 },
  prop_gondola_shelf: { dims: [0.86, 2.05, 5.2], color: 0x2e454a, accent: 0xc9d2ce },
  prop_glass_chiller: { dims: [3.2, 2.45, 1.05], color: 0x24363d, accent: 0x9cebf5 },
  prop_checkout_counter: { dims: [4.0, 1.02, 0.92], color: 0x334952, accent: 0xd0d6d2 },
  prop_pos_register: { dims: [0.52, 0.38, 0.44], color: 0x26343d, accent: 0x36baa8 },
  prop_barcode_scanner: { dims: [0.34, 0.28, 0.3], color: 0x1d252c, accent: 0xe62e35 },
  prop_reject_bell: { dims: [0.22, 0.18, 0.22], color: 0xd61c26, accent: 0xe6be28 },
  prop_bag_stand: { dims: [0.36, 0.42, 0.28], color: 0xbac4c8, accent: 0xe6eff2 },
  prop_plastic_bag: { dims: [0.28, 0.36, 0.22], color: 0xe8f2f5, accent: 0x26a6b8 },
  prop_cctv_crt: { dims: [0.54, 0.46, 0.44], color: 0x303c42, accent: 0x3ecfb8 },
  prop_microwave_oven: { dims: [0.62, 0.38, 0.46], color: 0xd8e0e3, accent: 0x232d33 },
  prop_warehouse_rack: { dims: [1.8, 2.2, 0.85], color: 0x244954, accent: 0xe06b1f },
  prop_utility_sink: { dims: [0.9, 1.15, 0.62], color: 0xbcc6cc, accent: 0x2a8ad4 },
  prop_staff_locker: { dims: [0.95, 2.05, 0.54], color: 0x3b5259, accent: 0xc2ccd0 },
  prop_vintage_radio: { dims: [0.36, 0.24, 0.16], color: 0x6b4024, accent: 0xf0ad3e },
  prop_store_phone: { dims: [0.24, 0.15, 0.24], color: 0x242e36, accent: 0xdfe3e0 },
  item_cup_noodles: { dims: [0.14, 0.16, 0.14], color: 0xf0ece1, accent: 0xd12a24 },
  item_water_bottle: { dims: [0.1, 0.26, 0.1], color: 0xbde6f7, accent: 0x1f5cc7 },
  item_tea_carton: { dims: [0.11, 0.23, 0.11], color: 0x3d8f56, accent: 0xebf0df },
  item_milk_bread: { dims: [0.22, 0.15, 0.14], color: 0xc7853c, accent: 0x339ee0 },
  item_snack_chips: { dims: [0.2, 0.27, 0.09], color: 0xeb9428, accent: 0xdc3224 },
  item_canned_coffee: { dims: [0.09, 0.15, 0.09], color: 0x4d2b1c, accent: 0xcfd6db },
  item_juice_box: { dims: [0.1, 0.16, 0.07], color: 0xf0a829, accent: 0xc22d6b },
  item_rice_sack: { dims: [0.36, 0.18, 0.26], color: 0xe6dec7, accent: 0xc92e28 },
  prop_shopping_basket: { dims: [0.46, 0.24, 0.34], color: 0x1f8f9e, accent: 0x1a2024 },
  prop_cardboard_crate: { dims: [0.52, 0.38, 0.42], color: 0xa1784d, accent: 0xc4a06b },
  prop_cursed_parcel: { dims: [0.54, 0.42, 0.44], color: 0x573d2e, accent: 0xad1a1f },
  prop_cash_notes: { dims: [0.18, 0.03, 0.1], color: 0x9cd1a9, accent: 0xf2e6bd },
  prop_leaf_money: { dims: [0.19, 0.03, 0.12], color: 0x17381f, accent: 0x0f2113 },
  prop_uv_penlight: { dims: [0.025, 0.025, 0.16], color: 0x242a34, accent: 0x8a3dff },
  prop_time_clock_wall: { dims: [0.36, 0.48, 0.14], color: 0x162b26, accent: 0x45ff9a },
  prop_polite_placard: { dims: [0.28, 0.22, 0.12], color: 0x1e262e, accent: 0xf2cf46 },
  prop_oden_steamer: { dims: [0.58, 0.34, 0.44], color: 0xc8d0d4, accent: 0xd97a2b },
  prop_window_bar_set: { dims: [2.4, 0.95, 0.52], color: 0x8c5e3c, accent: 0x253038 },
  prop_receipt_printer: { dims: [0.18, 0.22, 0.22], color: 0x2b3842, accent: 0x2aa89d },
};

const sharedLoader = new GLTFLoader();
const templateCache = new Map<PropId, THREE.Group>();
const inflightLoads = new Map<PropId, Promise<THREE.Group>>();
let preloadAllPromise: Promise<void> | null = null;

function sanitizeTemplateMaterials(root: THREE.Group): void {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.metalness = Math.min(0.32, mat.metalness);
      }
    }
  });
}

function createGracefulFallbackGroup(id: PropId): THREE.Group {
  const spec = PROP_FALLBACK_SPECS[id];
  const [w, h, d] = spec.dims;
  const group = new THREE.Group();
  group.name = `${id}_fallback`;

  if (id === 'prop_cursed_mask_face') {
    const voidMask = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.62, metalness: 0.08 })
    );
    voidMask.name = 'Mask_BlankVoid';
    voidMask.position.y = h * 0.5;

    const smileMask = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.52, metalness: 0.1 })
    );
    smileMask.name = 'Mask_WideSmileBlackEyes';
    smileMask.position.y = h * 0.5;
    smileMask.visible = false;

    group.add(voidMask, smileMask);
    return group;
  }

  const baseH = h * 0.82;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, baseH, d),
    new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.58,
      metalness: 0.14,
    })
  );
  body.position.y = baseH * 0.5;

  const trimH = h * 0.18;
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.88, trimH, d * 0.88),
    new THREE.MeshStandardMaterial({
      color: spec.accent,
      roughness: 0.44,
      metalness: 0.18,
    })
  );
  trim.position.y = baseH + trimH * 0.5;

  group.add(body, trim);
  return group;
}

function loadSingleProp(id: PropId): Promise<THREE.Group> {
  const cached = templateCache.get(id);
  if (cached) {
    return Promise.resolve(cached);
  }

  const existing = inflightLoads.get(id);
  if (existing) {
    return existing;
  }

  const url = PROP_FILES[id] || `./models/props/${id}.glb`;
  const promise = new Promise<THREE.Group>((resolve) => {
    sharedLoader.load(
      url,
      (gltf) => {
        const sceneRoot = gltf.scene || new THREE.Group();
        if (id === 'prop_cursed_mask_face') {
          for (const variant of gltf.scenes.slice(1)) {
            for (const mask of [...variant.children]) {
              mask.visible = false;
              sceneRoot.add(mask);
            }
          }
        }
        sceneRoot.name = id;
        sanitizeTemplateMaterials(sceneRoot);
        templateCache.set(id, sceneRoot);
        inflightLoads.delete(id);
        resolve(sceneRoot);
      },
      undefined,
      () => {
        const fallback = createGracefulFallbackGroup(id);
        templateCache.set(id, fallback);
        inflightLoads.delete(id);
        resolve(fallback);
      }
    );
  });

  inflightLoads.set(id, promise);
  return promise;
}

function findInheritedInteractableId(obj: THREE.Object3D): string | undefined {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const tag = cur.userData?.interactableId;
    if (typeof tag === 'string' && tag.length > 0) {
      return tag;
    }
    cur = cur.parent;
  }
  return undefined;
}

function applySpawnSettings(target: THREE.Object3D, castShadow: boolean, receiveShadow: boolean, interactableId?: string): void {
  target.traverse((child) => {
    if (interactableId) {
      child.userData.interactableId = interactableId;
    }
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
    }
  });
}

/**
 * Preloads all 28 store & item .glb props in parallel.
 * Never rejects or hangs: any missing or failed asset falls back cleanly.
 */
export function preloadAllProps(): Promise<void> {
  if (!preloadAllPromise) {
    preloadAllPromise = Promise.all(ALL_PROP_IDS.map((id) => loadSingleProp(id))).then(() => undefined);
  }
  return preloadAllPromise;
}

/**
 * Returns true if the specified prop template is already in memory.
 */
export function isPropLoaded(id: PropId): boolean {
  return templateCache.has(id);
}

/**
 * Synchronously returns a grounded THREE.Group (Y_min = 0) for `id`.
 * Clones immediately if cached, or shows a seamless placeholder and swaps in
 * the cloned GLB asynchronously once loaded (preserving shadows & interactableId).
 */
export function spawnProp(id: PropId, options?: SpawnPropOptions): THREE.Group {
  const scale = options?.scale ?? 1;
  const castShadow = options?.castShadow ?? false;
  const receiveShadow = options?.receiveShadow ?? true;

  const wrapper = new THREE.Group();
  wrapper.name = id;
  if (scale !== 1) {
    wrapper.scale.setScalar(scale);
  }

  const cached = templateCache.get(id);
  if (cached) {
    const clone = cached.clone(true);
    applySpawnSettings(clone, castShadow, receiveShadow);
    wrapper.add(clone);
    return wrapper;
  }

  // Synchronous world-build path: attach immediate placeholder, then swap cleanly when ready
  const placeholder = createGracefulFallbackGroup(id);
  placeholder.userData.isPropPlaceholder = true;
  applySpawnSettings(placeholder, castShadow, receiveShadow);
  wrapper.add(placeholder);

  void loadSingleProp(id).then((template) => {
    const inheritedId = findInheritedInteractableId(wrapper);
    wrapper.remove(placeholder);
    placeholder.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });

    const clone = template.clone(true);
    applySpawnSettings(clone, castShadow, receiveShadow, inheritedId);
    wrapper.add(clone);
  });

  return wrapper;
}

function applyCursedMaskVariantVisibility(root: THREE.Object3D, variant: CursedMaskVariant): void {
  const showVoid = variant === 'blank_void';
  const voidNode = root.getObjectByName('Mask_BlankVoid');
  const smileNode = root.getObjectByName('Mask_WideSmileBlackEyes');
  if (voidNode) {
    voidNode.visible = showVoid;
  }
  if (smileNode) {
    smileNode.visible = !showVoid;
  }
}

/**
 * Clones `prop_cursed_mask_face` and hides the non-selected child mesh
 * (`Mask_BlankVoid` vs `Mask_WideSmileBlackEyes`) so callers can attach
 * uncanny facial overlays directly onto shopper Head sockets.
 */
export function spawnCursedMaskSubmesh(
  variant: CursedMaskVariant,
  options?: SpawnPropOptions
): THREE.Group {
  const scale = options?.scale ?? 1;
  const castShadow = options?.castShadow ?? false;
  const receiveShadow = options?.receiveShadow ?? true;

  const wrapper = new THREE.Group();
  wrapper.name = `cursed_mask_${variant}`;
  wrapper.userData.maskVariant = variant;
  if (scale !== 1) {
    wrapper.scale.setScalar(scale);
  }

  const cached = templateCache.get('prop_cursed_mask_face');
  if (cached) {
    const clone = cached.clone(true);
    applySpawnSettings(clone, castShadow, receiveShadow);
    applyCursedMaskVariantVisibility(clone, variant);
    wrapper.add(clone);
    return wrapper;
  }

  const placeholder = createGracefulFallbackGroup('prop_cursed_mask_face');
  placeholder.userData.isPropPlaceholder = true;
  applySpawnSettings(placeholder, castShadow, receiveShadow);
  applyCursedMaskVariantVisibility(placeholder, variant);
  wrapper.add(placeholder);

  void loadSingleProp('prop_cursed_mask_face').then((template) => {
    const inheritedId = findInheritedInteractableId(wrapper);
    wrapper.remove(placeholder);
    placeholder.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });

    const clone = template.clone(true);
    applySpawnSettings(clone, castShadow, receiveShadow, inheritedId);
    const activeVariant = (wrapper.userData.maskVariant as CursedMaskVariant) || variant;
    applyCursedMaskVariantVisibility(clone, activeVariant);
    wrapper.add(clone);
  });

  return wrapper;
}
