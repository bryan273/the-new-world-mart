import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type PropId =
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
  | 'prop_window_bar_set';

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
] as const;

const PROP_FALLBACK_SPECS: Record<PropId, PropFallbackSpec> = {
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

  const url = `./models/props/${id}.glb`;
  const promise = new Promise<THREE.Group>((resolve) => {
    sharedLoader.load(
      url,
      (gltf) => {
        const sceneRoot = gltf.scene || new THREE.Group();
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
