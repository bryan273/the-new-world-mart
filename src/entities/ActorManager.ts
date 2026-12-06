import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { spawnProp } from '../world/PropCatalog';
import type { AABB } from '../world/StoreWorld';

export type ActorId =
  | 'wattan'
  | 'student'
  | 'polite'
  | 'delivery'
  | 'mother'
  | 'child'
  | 'red_guest'
  | 'unfolder'
  | 'watcher'
  | 'outside'
  | 'duplicate_clerk'
  | 'boss_manager'
  | 'player_clerk_proxy';

export type ActorClipName =
  | 'idle'
  | 'talk'
  | 'walk'
  | 'carry_basket'
  | 'place_basket'
  | 'turn_leave'
  | 'uncanny_idle'
  | 'neck_twitch'
  | 'hover_glide'
  | 'window_peek'
  | 'lunge'
  | 'face_lunge';

export type UncannyBehavior =
  | 'none'
  | 'neck_twitch'
  | 'head_snap_180'
  | 'hover_glide'
  | 'eye_lock_stare';

export type SpatialFootstepKind = 'tile' | 'heavy' | 'wet_drag';

interface ActorConfig {
  id: ActorId;
  modelFile: string;
  height: number;
  fallbackColor: number;
  accentColor: number;
}

const ACTOR_CONFIGS: ActorConfig[] = [
  { id: 'wattan', modelFile: 'char_wattan.glb', height: 1.74, fallbackColor: 0xb7a78b, accentColor: 0x7c5a44 },
  { id: 'student', modelFile: 'char_nv_student.glb', height: 1.72, fallbackColor: 0x24344c, accentColor: 0x1a2230 },
  { id: 'polite', modelFile: 'char_polite_leaf.glb', height: 1.73, fallbackColor: 0xe6dfd3, accentColor: 0x262930 },
  { id: 'delivery', modelFile: 'char_delivery.glb', height: 1.78, fallbackColor: 0xd97324, accentColor: 0xe6d63b },
  { id: 'mother', modelFile: 'char_mother.glb', height: 1.68, fallbackColor: 0x5c6b78, accentColor: 0x3b444d },
  { id: 'child', modelFile: 'char_child.glb', height: 1.08, fallbackColor: 0xe6c835, accentColor: 0xb59b22 },
  { id: 'red_guest', modelFile: 'char_red_guest.glb', height: 1.84, fallbackColor: 0x9e1820, accentColor: 0x141418 },
  { id: 'unfolder', modelFile: 'entity_unfolder.glb', height: 2.35, fallbackColor: 0x15181c, accentColor: 0x454d54 },
  { id: 'watcher', modelFile: 'entity_watcher.glb', height: 1.85, fallbackColor: 0x101317, accentColor: 0x9aa4a8 },
  { id: 'outside', modelFile: 'entity_outside.glb', height: 2.25, fallbackColor: 0x0e1217, accentColor: 0xb8bec2 },
  { id: 'duplicate_clerk', modelFile: 'char_clerk_linmo.glb', height: 1.75, fallbackColor: 0x2a7a85, accentColor: 0xe6edf0 },
  { id: 'boss_manager', modelFile: 'boss_manager.glb', height: 2.3, fallbackColor: 0x172b33, accentColor: 0xf4f7f8 },
  { id: 'player_clerk_proxy', modelFile: 'char_clerk_linmo.glb', height: 1.75, fallbackColor: 0x1f6e78, accentColor: 0xd9edf2 },
];

const SHOPPER_BASKET_ACTORS = new Set<ActorId>([
  'wattan',
  'student',
  'polite',
  'mother',
  'red_guest',
  'duplicate_clerk',
]);

// Longer compound names precede shorter substrings so substring matching never misclassifies
export const CLIP_NAMES: readonly ActorClipName[] = [
  'carry_basket',
  'place_basket',
  'turn_leave',
  'uncanny_idle',
  'neck_twitch',
  'hover_glide',
  'window_peek',
  'face_lunge',
  'lunge',
  'talk',
  'walk',
  'idle',
];

const CLIP_FALLBACKS: Record<ActorClipName, readonly ActorClipName[]> = {
  turn_leave: ['turn_leave', 'walk', 'idle'],
  uncanny_idle: ['uncanny_idle', 'idle'],
  hover_glide: ['hover_glide', 'walk', 'idle'],
  face_lunge: ['face_lunge', 'lunge', 'walk', 'idle'],
  lunge: ['lunge', 'face_lunge', 'walk', 'idle'],
  neck_twitch: ['neck_twitch', 'uncanny_idle', 'idle'],
  window_peek: ['window_peek', 'uncanny_idle', 'idle'],
  carry_basket: ['carry_basket', 'walk', 'idle'],
  place_basket: ['place_basket', 'idle'],
  talk: ['talk', 'idle'],
  walk: ['walk', 'idle'],
  idle: ['idle', 'walk'],
};

const DEFAULT_COUNTER_PLAYER_POS = new THREE.Vector3(-5.0, 1.66, 1.65);

export interface BoneRestQuats {
  head: THREE.Quaternion;
  neck: THREE.Quaternion;
  jaw: THREE.Quaternion;
  spine: THREE.Quaternion;
  armL: THREE.Quaternion;
  armR: THREE.Quaternion;
  legL: THREE.Quaternion;
  legR: THREE.Quaternion;
}

export interface BoneAnimOffsets {
  legL: number;
  legR: number;
  armL: number;
  armR: number;
  spineX: number;
  headX: number;
  headY: number;
  headZ: number;
}

export interface ActorInstance {
  id: ActorId;
  cfgHeight: number;
  root: THREE.Group;
  headBone: THREE.Object3D | null;
  neckBone: THREE.Object3D | null;
  jawBone: THREE.Object3D | null;
  spineBone: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  lowerArmL: THREE.Object3D | null;
  lowerArmR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  restRot: BoneRestQuats;
  animOffsets: BoneAnimOffsets;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<ActorClipName, THREE.AnimationAction>>;
  currentAction: ActorClipName | null;
  oneShotActive: boolean;
  oneShotClampHold: boolean;
  jumpscarePeakActive: boolean;
  jumpscarePeakElapsed: number;
  loopClipOverride: ActorClipName | null;
  uncannyBehavior: UncannyBehavior;
  uncannyHeadYaw: number;
  uncannyHeadPitch: number;
  uncannyHeadZ: number;
  twitchCooldown: number;
  twitchSnapTimer: number;
  twitchTargetZ: number;
  turnPivotTimer: number;
  yOverride: number | null;
  stepPhaseAccum: number;
  carryingBasket: boolean;
  basketExplicit: boolean;
  basketMount: THREE.Group | null;
  lastMoveSpeed: number;
  waypoints: THREE.Vector3[];
  speed: number;
  active: boolean;
  headTwist: number;
  ceilingMode: boolean;
  telegraphing: boolean;
  talking: boolean;
  movingThisFrame: boolean;
  onArrive?: () => void;
}

export class ActorManager {
  private scene: THREE.Scene;
  private loader = new GLTFLoader();
  private actors = new Map<ActorId, ActorInstance>();
  private internalElapsed = 0;
  private tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private tmpQuat = new THREE.Quaternion();
  private tmpHeadWorld = new THREE.Vector3();
  private tmpToActor = new THREE.Vector3();

  public onSpatialFootstep?: (
    id: ActorId,
    x: number,
    y: number,
    z: number,
    kind: SpatialFootstepKind
  ) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (const cfg of ACTOR_CONFIGS) {
      const inst = this.createActorPlaceholder(cfg);
      this.actors.set(cfg.id, inst);
      this.scene.add(inst.root);
      this.loadGlbAsync(cfg, inst);
    }
  }

  private createActorPlaceholder(cfg: ActorConfig): ActorInstance {
    const root = new THREE.Group();
    root.visible = false;
    root.userData.interactableId = `npc_${cfg.id}`;

    // Clean sleek silhouette placeholder without any protruding chest geometry while GLB loads
    const bodyH = cfg.height * 0.62;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.23, bodyH, 12),
      new THREE.MeshStandardMaterial({ color: cfg.fallbackColor, roughness: 0.78 })
    );
    body.position.y = bodyH * 0.5 + 0.35;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.135 * (cfg.height / 1.7), 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xd8c8ba, roughness: 0.68 })
    );
    head.position.y = cfg.height - 0.16;

    root.add(body, head);
    root.traverse((o) => {
      o.userData.interactableId = `npc_${cfg.id}`;
    });

    return {
      id: cfg.id,
      cfgHeight: cfg.height,
      root,
      headBone: head,
      neckBone: null,
      jawBone: null,
      spineBone: null,
      armL: null,
      armR: null,
      lowerArmL: null,
      lowerArmR: null,
      legL: null,
      legR: null,
      restRot: {
        head: head.quaternion.clone(),
        neck: new THREE.Quaternion(),
        jaw: new THREE.Quaternion(),
        spine: new THREE.Quaternion(),
        armL: new THREE.Quaternion(),
        armR: new THREE.Quaternion(),
        legL: new THREE.Quaternion(),
        legR: new THREE.Quaternion(),
      },
      animOffsets: {
        legL: 0,
        legR: 0,
        armL: 0,
        armR: 0,
        spineX: 0,
        headX: 0,
        headY: 0,
        headZ: 0,
      },
      mixer: null,
      actions: {},
      currentAction: null,
      oneShotActive: false,
      oneShotClampHold: false,
      jumpscarePeakActive: false,
      jumpscarePeakElapsed: 0,
      loopClipOverride: null,
      uncannyBehavior: 'none',
      uncannyHeadYaw: 0,
      uncannyHeadPitch: 0,
      uncannyHeadZ: 0,
      twitchCooldown: 3.2,
      twitchSnapTimer: 0,
      twitchTargetZ: 0,
      turnPivotTimer: 0,
      yOverride: null,
      stepPhaseAccum: 0,
      carryingBasket: false,
      basketExplicit: false,
      basketMount: null,
      lastMoveSpeed: 1.5,
      waypoints: [],
      speed: 1.5,
      active: false,
      headTwist: 0,
      ceilingMode: false,
      telegraphing: false,
      talking: false,
      movingThisFrame: false,
    };
  }

  private lerpAngle(current: number, target: number, rateRadPerSec: number, dt: number): number {
    const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
    if (Math.abs(diff) < 1e-4) return target;
    const blend = 1 - Math.exp(-rateRadPerSec * dt);
    const maxLinear = rateRadPerSec * dt * 1.35;
    const step = Math.sign(diff) * Math.min(Math.abs(diff), Math.max(Math.abs(diff) * blend, Math.min(Math.abs(diff), maxLinear * 0.65)));
    return current + step;
  }

  private resolveAvailableClip(inst: ActorInstance, requested: ActorClipName): ActorClipName | null {
    const chain = CLIP_FALLBACKS[requested] ?? [requested, 'idle'];
    for (const candidate of chain) {
      if (inst.actions[candidate]) return candidate;
    }
    const keys = Object.keys(inst.actions) as ActorClipName[];
    return keys.length > 0 ? keys[0] : null;
  }

  private fadeToAction(
    inst: ActorInstance,
    requestedName: ActorClipName,
    duration = 0.22,
    timeScale = 1.0,
    forceRestart = false
  ): void {
    if (!inst.mixer) return;
    const nextName = this.resolveAvailableClip(inst, requestedName);
    if (!nextName) return;
    const nextAction = inst.actions[nextName];
    if (!nextAction) return;

    if (inst.currentAction === nextName && !forceRestart) {
      nextAction.setEffectiveTimeScale(timeScale);
      return;
    }

    const prevName = inst.currentAction;
    const prevAction = prevName ? inst.actions[prevName] : undefined;

    nextAction.enabled = true;
    if (forceRestart || prevName !== nextName) {
      nextAction.reset();
    }
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1);

    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(duration);
      nextAction.fadeIn(duration);
    }
    nextAction.play();
    inst.currentAction = nextName;
  }

  private loadGlbAsync(cfg: ActorConfig, inst: ActorInstance): void {
    const url = `./models/${cfg.modelFile}`;
    this.loader.load(
      url,
      (gltf) => {
        while (inst.root.children.length > 0) {
          inst.root.remove(inst.root.children[0]);
        }
        const model = gltf.scene;
        let headFound: THREE.Object3D | null = null;
        let neckFound: THREE.Object3D | null = null;
        let jawFound: THREE.Object3D | null = null;
        let spineFound: THREE.Object3D | null = null;
        let armLFound: THREE.Object3D | null = null;
        let armRFound: THREE.Object3D | null = null;
        let lowerArmLFound: THREE.Object3D | null = null;
        let lowerArmRFound: THREE.Object3D | null = null;
        let legLFound: THREE.Object3D | null = null;
        let legRFound: THREE.Object3D | null = null;

        model.traverse((obj) => {
          obj.userData.interactableId = `npc_${cfg.id}`;
          const n = obj.name.toLowerCase();
          if (n === 'head' || (!headFound && n.includes('head'))) headFound = obj;
          else if (n === 'neck' || (!neckFound && n.includes('neck'))) neckFound = obj;
          else if (n === 'jaw' || (!jawFound && n.includes('jaw'))) jawFound = obj;
          else if (n === 'chest' || (!spineFound && n === 'spine')) spineFound = obj;
          else if (n === 'upperarm_l' || n.includes('upperarm_l')) armLFound = obj;
          else if (n === 'upperarm_r' || n.includes('upperarm_r')) armRFound = obj;
          else if (n === 'lowerarm_l' || n.includes('lowerarm_l')) lowerArmLFound = obj;
          else if (n === 'lowerarm_r' || n.includes('lowerarm_r')) lowerArmRFound = obj;
          else if (n === 'upperleg_l' || n.includes('upperleg_l')) legLFound = obj;
          else if (n === 'upperleg_r' || n.includes('upperleg_r')) legRFound = obj;

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                m.metalness = Math.min(m.metalness, 0.2);
                const matName = (m.name || '').toLowerCase();
                if (matName.includes('black wet fringe')) {
                  // Hide untextured solid-black ribbon polygon across red_guest nose/eye in close-up
                  m.visible = false;
                } else if (matName.includes('hair') || matName.includes('strand')) {
                  m.polygonOffset = true;
                  m.polygonOffsetFactor = -3;
                  m.polygonOffsetUnits = -3;
                  // Inflate hair cap and strand cards +14mm along normals so cranium never pokes through
                  if (cfg.id === 'red_guest' && mesh.geometry) {
                    mesh.geometry = mesh.geometry.clone();
                    const posAttr = mesh.geometry.getAttribute('position');
                    const normAttr = mesh.geometry.getAttribute('normal');
                    if (posAttr && normAttr) {
                      const inflate = matName.includes('roots') ? 0.015 : 0.009;
                      for (let vi = 0; vi < posAttr.count; vi++) {
                        const py = posAttr.getY(vi);
                        if (py > 1.56) {
                          posAttr.setXYZ(
                            vi,
                            posAttr.getX(vi) + normAttr.getX(vi) * inflate,
                            py + normAttr.getY(vi) * inflate,
                            posAttr.getZ(vi) + normAttr.getZ(vi) * inflate
                          );
                        }
                      }
                      posAttr.needsUpdate = true;
                    }
                  }
                } else if (cfg.id === 'red_guest' && matName.includes('projected skin') && mesh.geometry) {
                  // Shade upper scalp crown & back-of-head dark wet hair root color so zero bald flesh dome can ever appear
                  mesh.geometry = mesh.geometry.clone();
                  const posAttr = mesh.geometry.getAttribute('position');
                  if (posAttr) {
                    const colors = new Float32Array(posAttr.count * 3);
                    for (let vi = 0; vi < posAttr.count; vi++) {
                      const py = posAttr.getY(vi);
                      const pz = posAttr.getZ(vi);
                      // Forehead hairline blends smoothly around y=1.720..1.736; rear skull blends behind z=0.055
                      const crownBlend = THREE.MathUtils.clamp((py - 1.718) / 0.018, 0, 1);
                      const rearBlend =
                        py > 1.62 ? THREE.MathUtils.clamp((0.055 - pz) / 0.035, 0, 1) : 0;
                      const hairMask = Math.max(crownBlend, rearBlend);
                      colors[vi * 3] = 1.0 * (1 - hairMask) + 0.022 * hairMask;
                      colors[vi * 3 + 1] = 1.0 * (1 - hairMask) + 0.018 * hairMask;
                      colors[vi * 3 + 2] = 1.0 * (1 - hairMask) + 0.024 * hairMask;
                    }
                    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
                    const clonedMat = m.clone();
                    clonedMat.vertexColors = true;
                    clonedMat.needsUpdate = true;
                    mesh.material = clonedMat;
                  }
                }
              }
            }
          }
        });

        inst.root.add(model);
        inst.headBone = headFound;
        inst.neckBone = neckFound;
        inst.jawBone = jawFound;
        inst.spineBone = spineFound;
        inst.armL = armLFound;
        inst.armR = armRFound;
        inst.lowerArmL = lowerArmLFound;
        inst.lowerArmR = lowerArmRFound;
        inst.legL = legLFound;
        inst.legR = legRFound;

        // Attach unmodified base-origin prop_shopping_basket.glb directly to BasketMount_R at local identity
        const basketMount = new THREE.Group();
        basketMount.name = `${cfg.id}_basket_mount`;
        const basketProp = spawnProp('prop_shopping_basket', {
          scale: 1.0,
          castShadow: true,
          receiveShadow: true,
        });
        basketProp.position.set(0, 0, 0);
        basketProp.rotation.set(0, 0, 0);
        basketProp.scale.set(1, 1, 1);
        basketProp.traverse((child) => {
          child.userData.interactableId = `npc_${cfg.id}`;
        });

        const socketMount =
          model.getObjectByName('BasketMount_R') || model.getObjectByName('BasketGripSocket_R');
        if (socketMount) {
          basketMount.position.set(0, 0, 0);
          basketMount.rotation.set(0, 0, 0);
          basketMount.scale.set(1, 1, 1);
          socketMount.add(basketMount);
        } else {
          const s = cfg.height / 1.72;
          basketMount.position.set(-0.24 * s, 0.82 * s, 0.22 * s);
          inst.root.add(basketMount);
        }
        basketMount.add(basketProp);
        basketMount.visible = inst.carryingBasket && inst.active;
        inst.basketMount = basketMount;

        // Capture rest quaternions so post-mixer additive rotations never drift
        inst.restRot.head = headFound ? (headFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
        inst.restRot.neck = neckFound ? (neckFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
        inst.restRot.jaw = jawFound ? (jawFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
        inst.restRot.spine = spineFound ? (spineFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
        inst.restRot.armL = armLFound ? (armLFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
        inst.restRot.armR = armRFound ? (armRFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
        inst.restRot.legL = legLFound ? (legLFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
        inst.restRot.legR = legRFound ? (legRFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();

        inst.animOffsets.legL = 0;
        inst.animOffsets.legR = 0;
        inst.animOffsets.armL = 0;
        inst.animOffsets.armR = 0;
        inst.animOffsets.spineX = 0;
        inst.animOffsets.headX = 0;
        inst.animOffsets.headY = 0;
        inst.animOffsets.headZ = 0;

        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          inst.mixer = mixer;
          inst.actions = {};
          inst.currentAction = null;
          inst.oneShotActive = false;
          inst.oneShotClampHold = false;

          for (const clip of gltf.animations) {
            const raw = clip.name.toLowerCase();
            let matched: ActorClipName | undefined =
              CLIP_NAMES.find((cn) => raw === cn) ??
              CLIP_NAMES.find((cn) => raw.endsWith(cn) || raw.includes(cn));

            if (!matched) {
              if (raw === 'carry_walk' || raw.includes('carry_walk')) matched = 'carry_basket';
              else if (raw === 'reach_counter' || raw.includes('reach_counter')) matched = 'place_basket';
              else if (raw === 'twitch') matched = 'neck_twitch';
            }
            if (!matched) continue;

            const action = mixer.clipAction(clip);
            if (
              matched === 'place_basket' ||
              matched === 'face_lunge' ||
              matched === 'neck_twitch' ||
              matched === 'turn_leave'
            ) {
              action.setLoop(THREE.LoopOnce, 1);
              action.clampWhenFinished = matched !== 'turn_leave';
            } else {
              action.setLoop(THREE.LoopRepeat, Infinity);
              action.clampWhenFinished = false;
            }
            inst.actions[matched] = action;
          }

          mixer.addEventListener('finished', () => {
            if (!inst.oneShotActive) return;
            if (inst.oneShotClampHold) {
              // Hold clamped final pose (e.g. face_lunge claw frame during PEAK_STRIKE) until explicitly released
              return;
            }
            inst.oneShotActive = false;
            if (inst.actions.lunge) {
              inst.actions.lunge.setLoop(THREE.LoopRepeat, Infinity);
              inst.actions.lunge.clampWhenFinished = false;
            }
            const nextState = this.resolveLocomotionClip(inst, inst.waypoints.length > 0);
            this.fadeToAction(inst, nextState, 0.22, 1.0, true);
          });

          const initialClip = this.resolveLocomotionClip(inst, inst.waypoints.length > 0);
          this.fadeToAction(inst, initialClip, 0.01, 1.0, true);
          mixer.update(0.001);
        }
      },
      undefined,
      () => {
        // Keep stylized placeholder seamlessly if model file is absent
      }
    );
  }

  private resolveLocomotionClip(inst: ActorInstance, walking: boolean): ActorClipName {
    if (inst.loopClipOverride === 'hover_glide' || inst.uncannyBehavior === 'hover_glide') {
      return 'hover_glide';
    }
    if (inst.telegraphing || (walking && inst.lastMoveSpeed >= 2.6)) {
      return 'lunge';
    }
    if (walking && inst.carryingBasket) {
      return 'carry_basket';
    }
    if (walking) {
      return 'walk';
    }
    if (inst.loopClipOverride) {
      return inst.loopClipOverride;
    }
    if (inst.ceilingMode) {
      return 'hover_glide';
    }
    if (inst.id === 'outside' && inst.actions.window_peek) {
      return 'window_peek';
    }
    if (inst.talking) {
      return 'talk';
    }
    if (inst.uncannyBehavior !== 'none' && inst.actions.uncanny_idle) {
      return 'uncanny_idle';
    }
    return 'idle';
  }

  private resolveFootstepKind(id: ActorId): SpatialFootstepKind {
    if (id === 'outside' || id === 'unfolder') return 'wet_drag';
    if (id === 'boss_manager' || id === 'watcher' || id === 'red_guest') return 'heavy';
    return 'tile';
  }

  public get(id: ActorId): ActorInstance {
    return this.actors.get(id)!;
  }

  public spawnAt(id: ActorId, x: number, y: number, z: number, yaw = 0): ActorInstance {
    const a = this.get(id);
    a.root.position.set(x, y, z);
    a.root.rotation.set(0, yaw, 0);
    a.root.visible = true;
    a.active = true;
    a.waypoints = [];
    a.headTwist = 0;
    a.animOffsets.headX = 0;
    a.animOffsets.headY = 0;
    a.animOffsets.headZ = 0;
    a.uncannyBehavior = 'none';
    a.uncannyHeadYaw = 0;
    a.uncannyHeadPitch = 0;
    a.uncannyHeadZ = 0;
    a.twitchCooldown = 2.6 + Math.random() * 2.2;
    a.twitchSnapTimer = 0;
    a.twitchTargetZ = 0;
    a.turnPivotTimer = 0;
    a.yOverride = null;
    a.stepPhaseAccum = 0;
    a.loopClipOverride = null;
    a.telegraphing = false;
    a.talking = false;
    a.oneShotActive = false;
    a.oneShotClampHold = false;
    a.jumpscarePeakActive = false;
    a.carryingBasket = false;
    a.basketExplicit = false;
    a.lastMoveSpeed = a.speed;
    if (a.basketMount) {
      a.basketMount.visible = false;
    }
    a.ceilingMode = id === 'watcher' && y > 2.2;
    if (a.mixer) {
      const initial = this.resolveLocomotionClip(a, false);
      this.fadeToAction(a, initial, 0.05, 1.0, true);
      a.mixer.update(0.001);
    }
    return a;
  }

  public hide(id: ActorId): void {
    const a = this.get(id);
    a.root.visible = false;
    a.active = false;
    a.waypoints = [];
    a.oneShotActive = false;
    a.oneShotClampHold = false;
    a.jumpscarePeakActive = false;
    a.loopClipOverride = null;
    a.uncannyBehavior = 'none';
    a.turnPivotTimer = 0;
    a.yOverride = null;
    a.talking = false;
    a.carryingBasket = false;
    a.basketExplicit = false;
    if (a.basketMount) {
      a.basketMount.visible = false;
    }
  }

  public hideAll(): void {
    for (const a of this.actors.values()) {
      a.root.visible = false;
      a.active = false;
      a.waypoints = [];
      a.oneShotActive = false;
      a.oneShotClampHold = false;
      a.loopClipOverride = null;
      a.uncannyBehavior = 'none';
      a.turnPivotTimer = 0;
      a.yOverride = null;
      a.talking = false;
      a.carryingBasket = false;
      a.basketExplicit = false;
      if (a.basketMount) {
        a.basketMount.visible = false;
      }
    }
  }

  public setTalking(id: ActorId, talking: boolean): void {
    const a = this.get(id);
    a.talking = talking;
    if (a.mixer && !a.oneShotActive && a.waypoints.length === 0 && !a.movingThisFrame) {
      const clip = this.resolveLocomotionClip(a, false);
      this.fadeToAction(a, clip, 0.22, 1.0);
    }
  }

  public setCarryingBasket(id: ActorId, carrying: boolean): void {
    const a = this.get(id);
    a.carryingBasket = carrying;
    a.basketExplicit = true;
    if (a.basketMount) {
      a.basketMount.visible = carrying && a.active;
    }
  }

  public playOneShotClip(
    id: ActorId,
    clip: ActorClipName,
    clampWhenFinished = false,
    startTimeSec = 0,
    timeScale = 1.0
  ): void {
    const a = this.get(id);
    if (!a.mixer) return;
    const resolved = this.resolveAvailableClip(a, clip);
    if (!resolved) return;
    const action = a.actions[resolved];
    if (!action) return;

    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = clampWhenFinished;
    a.oneShotActive = true;
    a.oneShotClampHold = clampWhenFinished;
    const fadeDur = clip === 'face_lunge' ? 0.04 : 0.14;
    this.fadeToAction(a, resolved, fadeDur, timeScale, true);
    if (startTimeSec > 0) {
      const dur = action.getClip().duration;
      action.time = Math.min(startTimeSec, Math.max(0, dur - 0.02));
      a.mixer.update(0.0001);
      a.root.updateMatrixWorld(true);
    }
  }

  public ensureOneShotMinTime(
    id: ActorId,
    clip: ActorClipName,
    minTimeSec: number,
    timeScale = 1.0
  ): void {
    const a = this.get(id);
    if (!a.mixer) return;
    const resolved = this.resolveAvailableClip(a, clip);
    if (!resolved) return;
    const action = a.actions[resolved];
    if (!action) return;

    if (a.currentAction !== resolved || !action.isRunning()) {
      this.playOneShotClip(id, clip, true, minTimeSec, timeScale);
      return;
    }
    action.setEffectiveTimeScale(timeScale);
    if (action.time < minTimeSec) {
      const dur = action.getClip().duration;
      action.time = Math.min(minTimeSec, Math.max(0, dur - 0.02));
      a.mixer.update(0.0001);
      a.root.updateMatrixWorld(true);
    }
  }

  public playOneShot(
    id: ActorId,
    clipName: 'place_basket' | 'lunge' | 'face_lunge' | 'neck_twitch' | 'turn_leave'
  ): void {
    this.playOneShotClip(id, clipName, false);
  }

  public setClipExactTime(id: ActorId, clip: ActorClipName, timeSec: number): void {
    const a = this.get(id);
    if (!a.mixer) return;
    const resolved = this.resolveAvailableClip(a, clip);
    if (!resolved) return;
    const action = a.actions[resolved];
    if (!action) return;
    if (a.currentAction !== resolved || !action.isRunning()) {
      this.playOneShotClip(id, clip, true, timeSec, 0);
      return;
    }
    const dur = action.getClip().duration;
    action.setEffectiveTimeScale(0);
    action.time = THREE.MathUtils.clamp(timeSec, 0, Math.max(0, dur - 0.02));
    a.mixer.update(0.0001);
    a.root.updateMatrixWorld(true);
  }

  public applyJumpscarePeakPose(id: ActorId, elapsed: number): void {
    const a = this.get(id);
    a.jumpscarePeakActive = true;
    a.jumpscarePeakElapsed = elapsed;
    this.applyJumpscarePeakBones(a, elapsed);
  }

  private applyJumpscarePeakBones(a: ActorInstance, elapsed: number): void {
    const spasm = Math.sin(elapsed * 54.0);
    // Lift bowed head/neck so pale eyes stare dead-level into the camera lens
    if (a.neckBone) {
      a.neckBone.rotateX(-0.14);
    }
    if (a.headBone) {
      a.headBone.rotateX(-0.26 + spasm * 0.035);
      a.headBone.rotateZ(spasm * 0.065);
    }
    if (a.jawBone) {
      a.jawBone.rotateX(0.32 + Math.abs(spasm) * 0.08);
    }
    // Swing upper arms forward toward camera (+Z) so clawed hands frame the left/right edges instead of T-bar sleeves
    if (a.armL) {
      a.armL.rotateX(0.85);
      a.armL.rotateZ(-0.28 + spasm * 0.05);
    }
    if (a.armR) {
      a.armR.rotateX(0.85);
      a.armR.rotateZ(0.28 - spasm * 0.05);
    }
    if (a.lowerArmL) {
      a.lowerArmL.rotateX(0.45);
      a.lowerArmL.rotateZ(-0.22);
    }
    if (a.lowerArmR) {
      a.lowerArmR.rotateX(0.45);
      a.lowerArmR.rotateZ(0.22);
    }
    a.root.updateMatrixWorld(true);
  }

  public clearOneShotHold(id: ActorId): void {
    const a = this.get(id);
    if (!a.oneShotActive && !a.oneShotClampHold) return;
    a.oneShotActive = false;
    a.oneShotClampHold = false;
    a.jumpscarePeakActive = false;
    if (a.actions.lunge) {
      a.actions.lunge.setLoop(THREE.LoopRepeat, Infinity);
      a.actions.lunge.clampWhenFinished = false;
    }
    if (a.mixer && a.active && a.root.visible) {
      const next = this.resolveLocomotionClip(a, a.waypoints.length > 0);
      this.fadeToAction(a, next, 0.18, 1.0, true);
    }
  }

  public setLoopClipOverride(id: ActorId, clip: ActorClipName | null): void {
    const a = this.get(id);
    a.loopClipOverride = clip;
    a.oneShotActive = false;
    a.oneShotClampHold = false;
    a.jumpscarePeakActive = false;
    if (a.mixer && a.active && a.root.visible && a.waypoints.length === 0) {
      const desired = this.resolveLocomotionClip(a, false);
      this.fadeToAction(a, desired, 0.2, 1.0);
    }
  }

  public setVerticalOffset(id: ActorId, y: number | null): void {
    const a = this.get(id);
    a.yOverride = y;
    if (y !== null) {
      a.root.position.y = y;
    } else if (!a.ceilingMode) {
      a.root.position.y = 0;
    }
  }

  public setUncannyBehavior(id: ActorId, behavior: UncannyBehavior): void {
    const a = this.get(id);
    if (a.uncannyBehavior === behavior) return;
    a.uncannyBehavior = behavior;
    a.twitchCooldown = 2.5 + Math.random() * 2.4;
    a.twitchSnapTimer = 0;
    a.twitchTargetZ = 0;
    if (behavior === 'none') {
      a.uncannyHeadYaw = 0;
      a.uncannyHeadPitch = 0;
      a.uncannyHeadZ = 0;
    }
    if (a.mixer && a.active && !a.oneShotActive && a.waypoints.length === 0) {
      const next = this.resolveLocomotionClip(a, false);
      this.fadeToAction(a, next, 0.24, 1.0);
    }
  }

  public getUncannyBehavior(id: ActorId): UncannyBehavior {
    return this.get(id).uncannyBehavior;
  }

  public getHeadWorldPosition(id: ActorId, out = new THREE.Vector3()): THREE.Vector3 {
    const a = this.get(id);
    a.root.updateMatrixWorld(true);
    if (a.headBone) {
      a.headBone.getWorldPosition(out);
      out.y += 0.045 * (a.cfgHeight / 1.74);
      return out;
    }
    return out.set(
      a.root.position.x,
      a.root.position.y + a.cfgHeight * 0.86,
      a.root.position.z
    );
  }

  public startTurnAndWalkPath(
    id: ActorId,
    points: [number, number][],
    speed = 1.6,
    onArrive?: () => void
  ): void {
    this.walkPath(id, points, speed, onArrive);
  }

  public walkPath(
    id: ActorId,
    points: [number, number][],
    speed = 1.6,
    onArrive?: () => void
  ): void {
    const a = this.get(id);
    a.waypoints = points.map(([x, z]) => new THREE.Vector3(x, a.root.position.y, z));
    a.speed = speed;
    a.lastMoveSpeed = speed;
    a.onArrive = onArrive;
    a.oneShotClampHold = false;
    a.stepPhaseAccum = 0;

    // Automatically equip shopping basket for aisle-browsing shoppers heading to counter unless overridden
    if (!a.basketExplicit && SHOPPER_BASKET_ACTORS.has(id) && points.length >= 3) {
      const lastPt = points[points.length - 1];
      if (lastPt[0] < -3.5 && Math.abs(lastPt[1] - 4.4) < 1.2) {
        a.carryingBasket = true;
        if (a.basketMount) {
          a.basketMount.visible = a.active;
        }
      }
    }

    // Trigger natural turn_leave clip when turning away from the counter (> 1.4 rad heading change)
    if (a.active && a.root.visible && points.length > 0 && !a.carryingBasket) {
      const dx = points[0][0] - a.root.position.x;
      const dz = points[0][1] - a.root.position.z;
      if (Math.hypot(dx, dz) > 0.1) {
        const targetYaw = Math.atan2(dx, dz);
        const yawDiff = Math.abs(
          Math.atan2(Math.sin(targetYaw - a.root.rotation.y), Math.cos(targetYaw - a.root.rotation.y))
        );
        if (yawDiff > 1.4 && a.mixer && a.actions.turn_leave) {
          const turnAct = a.actions.turn_leave;
          turnAct.setLoop(THREE.LoopOnce, 1);
          turnAct.clampWhenFinished = false;
          a.oneShotActive = true;
          a.oneShotClampHold = false;
          a.turnPivotTimer = 0.28;
          this.fadeToAction(a, 'turn_leave', 0.12, 1.45, true);
        }
      }
    }
  }

  public setTelegraphing(id: ActorId, active: boolean): void {
    const a = this.get(id);
    a.telegraphing = active;
    if (!active && a.actions.lunge) {
      a.actions.lunge.setLoop(THREE.LoopRepeat, Infinity);
      a.actions.lunge.clampWhenFinished = false;
    }
  }

  private collidesAt(x: number, z: number, colliders: AABB[], radius = 0.34): boolean {
    for (const c of colliders) {
      if (c.active === false) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  public moveToward(
    id: ActorId,
    targetX: number,
    targetZ: number,
    speed: number,
    dt: number,
    colliders?: AABB[]
  ): number {
    const a = this.get(id);
    const dx = targetX - a.root.position.x;
    const dz = targetZ - a.root.position.z;
    const dist = Math.hypot(dx, dz);
    a.movingThisFrame = false;
    a.lastMoveSpeed = speed;
    if (dist > 0.08 && speed > 0) {
      const step = Math.min(dist, speed * dt);
      const vx = (dx / dist) * step;
      const vz = (dz / dist) * step;

      if (colliders && !a.ceilingMode) {
        const nx = a.root.position.x + vx;
        if (!this.collidesAt(nx, a.root.position.z, colliders)) {
          a.root.position.x = nx;
          a.movingThisFrame = true;
        }
        const nz = a.root.position.z + vz;
        if (!this.collidesAt(a.root.position.x, nz, colliders)) {
          a.root.position.z = nz;
          a.movingThisFrame = true;
        }
      } else {
        a.root.position.x += vx;
        a.root.position.z += vz;
        a.movingThisFrame = true;
      }
      const turnRate = a.telegraphing || speed >= 2.1 ? 14.0 : 7.5;
      a.root.rotation.y = this.lerpAngle(a.root.rotation.y, Math.atan2(dx, dz), turnRate, dt);
    }
    return Math.hypot(targetX - a.root.position.x, targetZ - a.root.position.z);
  }

  public facePoint(id: ActorId, x: number, z: number): void {
    const a = this.get(id);
    const dx = x - a.root.position.x;
    const dz = z - a.root.position.z;
    a.root.rotation.y = Math.atan2(dx, dz);
  }

  public setHeadTwist(id: ActorId, radians: number): void {
    const a = this.get(id);
    a.headTwist = radians;
  }

  private emitAutomaticFootstep(a: ActorInstance, dt: number, currentSpeed: number): void {
    if (!this.onSpatialFootstep) return;
    if (a.uncannyBehavior === 'hover_glide' || a.ceilingMode) {
      if (a.id === 'outside' || a.id === 'unfolder') {
        a.stepPhaseAccum += dt * 0.85;
        if (a.stepPhaseAccum >= 1.0) {
          a.stepPhaseAccum -= 1.0;
          this.onSpatialFootstep(a.id, a.root.position.x, a.root.position.y, a.root.position.z, 'wet_drag');
        }
      }
      return;
    }

    const cadence = Math.max(1.25, currentSpeed * 1.85);
    a.stepPhaseAccum += dt * cadence;
    if (a.stepPhaseAccum >= 1.0) {
      a.stepPhaseAccum -= 1.0;
      const kind = this.resolveFootstepKind(a.id);
      this.onSpatialFootstep(a.id, a.root.position.x, a.root.position.y, a.root.position.z, kind);
    }
  }

  private stepUncannyTells(
    a: ActorInstance,
    dt: number,
    walking: boolean,
    playerPos?: THREE.Vector3,
    playerLookDir?: THREE.Vector3,
    lookingAtCounter = false
  ): void {
    const beh = a.uncannyBehavior;
    if (beh === 'none') {
      const relax = 1 - Math.exp(-8 * dt);
      a.uncannyHeadYaw += (0 - a.uncannyHeadYaw) * relax;
      a.uncannyHeadPitch += (0 - a.uncannyHeadPitch) * relax;
      a.uncannyHeadZ += (0 - a.uncannyHeadZ) * relax;
      return;
    }

    if (beh === 'neck_twitch') {
      if (a.twitchSnapTimer > 0) {
        a.twitchSnapTimer -= dt;
        const snapRate = 1 - Math.exp(-32 * dt);
        a.uncannyHeadZ += (a.twitchTargetZ - a.uncannyHeadZ) * snapRate;
        if (a.twitchSnapTimer <= 0) {
          a.twitchTargetZ = 0;
        }
      } else {
        const returnRate = 1 - Math.exp(-16 * dt);
        a.uncannyHeadZ += (0 - a.uncannyHeadZ) * returnRate;
        a.twitchCooldown -= dt;
        if (a.twitchCooldown <= 0) {
          a.twitchCooldown = 2.5 + Math.random() * 2.7;
          const sign = Math.random() < 0.5 ? 1 : -1;
          if (!walking && !a.oneShotActive && a.actions.neck_twitch && Math.random() < 0.42) {
            this.playOneShotClip(a.id, 'neck_twitch', false);
          } else if (Math.random() < 0.62) {
            // Sharp 0.30 rad snap for 110ms
            a.twitchTargetZ = sign * 0.3;
            a.twitchSnapTimer = 0.11;
          } else {
            // Eerie 0.32 rad sustained head tilt hold
            a.twitchTargetZ = sign * 0.32;
            a.twitchSnapTimer = 1.15;
          }
        }
      }
      a.uncannyHeadYaw += (0 - a.uncannyHeadYaw) * Math.min(1, dt * 8);
      a.uncannyHeadPitch += (0 - a.uncannyHeadPitch) * Math.min(1, dt * 8);
      return;
    }

    if (beh === 'head_snap_180') {
      let playerLookingAway = lookingAtCounter;
      let playerLookingDirectAtFace = false;

      if (playerPos && playerLookDir) {
        this.getHeadWorldPosition(a.id, this.tmpHeadWorld);
        this.tmpToActor.subVectors(this.tmpHeadWorld, playerPos);
        const dLen = this.tmpToActor.length();
        if (dLen > 0.05) {
          this.tmpToActor.divideScalar(dLen);
          const dot = playerLookDir.dot(this.tmpToActor);
          if (dot < 0.55) playerLookingAway = true;
          if (dot > 0.86 && !lookingAtCounter) playerLookingDirectAtFace = true;
        }
      } else if (!lookingAtCounter) {
        playerLookingDirectAtFace = true;
      }

      if (playerLookingAway && !walking) {
        const twistBlend = 1 - Math.exp(-6.5 * dt);
        a.uncannyHeadYaw += (Math.PI - a.uncannyHeadYaw) * twistBlend;
      } else if (playerLookingDirectAtFace || walking) {
        const snapBackBlend = 1 - Math.exp(-16.0 * dt);
        a.uncannyHeadYaw += (0 - a.uncannyHeadYaw) * snapBackBlend;
      }
      a.uncannyHeadPitch += (0 - a.uncannyHeadPitch) * Math.min(1, dt * 10);
      a.uncannyHeadZ += (0 - a.uncannyHeadZ) * Math.min(1, dt * 10);
      return;
    }

    if (beh === 'eye_lock_stare') {
      const refPos = playerPos ?? DEFAULT_COUNTER_PLAYER_POS;
      const headY = a.root.position.y + a.cfgHeight * 0.86;
      const dx = refPos.x - a.root.position.x;
      const dy = refPos.y - headY;
      const dz = refPos.z - a.root.position.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz < 6.8 && horiz > 0.15) {
        const worldYaw = Math.atan2(dx, dz);
        const relYaw = Math.atan2(
          Math.sin(worldYaw - a.root.rotation.y),
          Math.cos(worldYaw - a.root.rotation.y)
        );
        const clampedYaw = THREE.MathUtils.clamp(relYaw, -0.65, 0.65);
        const clampedPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz), -0.35, 0.35);
        const trackBlend = 1 - Math.exp(-9.0 * dt);
        a.uncannyHeadYaw += (clampedYaw - a.uncannyHeadYaw) * trackBlend;
        a.uncannyHeadPitch += (clampedPitch - a.uncannyHeadPitch) * trackBlend;
      } else {
        const relax = 1 - Math.exp(-6.0 * dt);
        a.uncannyHeadYaw += (0 - a.uncannyHeadYaw) * relax;
        a.uncannyHeadPitch += (0 - a.uncannyHeadPitch) * relax;
      }
      a.uncannyHeadZ += (0 - a.uncannyHeadZ) * Math.min(1, dt * 8);
      return;
    }

    // hover_glide keeps head steady while vertical sine float runs on root Y
    a.uncannyHeadYaw += (0 - a.uncannyHeadYaw) * Math.min(1, dt * 6);
    a.uncannyHeadPitch += (0 - a.uncannyHeadPitch) * Math.min(1, dt * 6);
    a.uncannyHeadZ += (0 - a.uncannyHeadZ) * Math.min(1, dt * 6);
  }

  public update(
    dt: number,
    elapsed: number,
    paused?: boolean,
    playerPos?: THREE.Vector3,
    playerLookDir?: THREE.Vector3,
    lookingAtCounter?: boolean
  ): void;
  public update(
    dt: number,
    playerPos: THREE.Vector3,
    colliders?: AABB[],
    playerLookDir?: THREE.Vector3,
    lookingAtCounter?: boolean,
    paused?: boolean
  ): void;
  public update(
    dt: number,
    arg2?: number | THREE.Vector3,
    arg3?: boolean | AABB[],
    arg4?: THREE.Vector3,
    arg5?: THREE.Vector3 | boolean,
    arg6?: boolean
  ): void {
    this.internalElapsed += dt;

    let elapsed = this.internalElapsed;
    let paused = false;
    let playerPos: THREE.Vector3 | undefined;
    let playerLookDir: THREE.Vector3 | undefined;
    let lookingAtCounter = false;

    if (typeof arg2 === 'number') {
      elapsed = arg2;
      paused = typeof arg3 === 'boolean' ? arg3 : false;
      playerPos = arg4;
      playerLookDir = arg5 instanceof THREE.Vector3 ? arg5 : undefined;
      lookingAtCounter = typeof arg6 === 'boolean' ? arg6 : false;
    } else if (arg2 instanceof THREE.Vector3) {
      playerPos = arg2;
      playerLookDir = arg4;
      lookingAtCounter = typeof arg5 === 'boolean' ? arg5 : false;
      paused = typeof arg6 === 'boolean' ? arg6 : false;
    }

    if (paused) return;

    for (const a of this.actors.values()) {
      if (!a.active || !a.root.visible) continue;

      let walking = a.movingThisFrame;
      let currentSpeed = a.lastMoveSpeed;
      a.movingThisFrame = false;

      if (a.turnPivotTimer > 0) {
        a.turnPivotTimer = Math.max(0, a.turnPivotTimer - dt);
      }

      if (a.waypoints.length > 0) {
        const next = a.waypoints[0];
        const dx = next.x - a.root.position.x;
        const dz = next.z - a.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.14) {
          a.waypoints.shift();
          if (a.waypoints.length === 0) {
            const wasCarrying = a.carryingBasket;
            if (wasCarrying) {
              a.carryingBasket = false;
              if (a.basketMount) {
                a.basketMount.visible = false;
              }
              this.playOneShotClip(a.id, 'place_basket', false);
            }
            if (a.onArrive) {
              const cb = a.onArrive;
              a.onArrive = undefined;
              cb();
            }
          }
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          const turnRate = a.telegraphing || a.speed >= 2.6 ? 14.0 : 7.5;
          a.root.rotation.y = this.lerpAngle(a.root.rotation.y, desiredYaw, turnRate, dt);

          // During turn_leave initial pivot, blend forward stride in smoothly so feet never slide backward
          const strideScale = a.turnPivotTimer > 0 ? 0.25 : 1.0;
          const step = Math.min(dist, a.speed * strideScale * dt);
          a.root.position.x += (dx / dist) * step;
          a.root.position.z += (dz / dist) * step;
          walking = true;
          currentSpeed = a.speed;
          a.lastMoveSpeed = a.speed;

          // Crossfade turn_leave cleanly into walk once aligned toward exit path
          if (
            a.oneShotActive &&
            !a.oneShotClampHold &&
            a.currentAction === 'turn_leave' &&
            a.turnPivotTimer <= 0
          ) {
            const remYaw = Math.abs(
              Math.atan2(Math.sin(desiredYaw - a.root.rotation.y), Math.cos(desiredYaw - a.root.rotation.y))
            );
            if (remYaw < 0.32) {
              a.oneShotActive = false;
            }
          }
        }
      }

      if (walking) {
        this.emitAutomaticFootstep(a, dt, currentSpeed);
      } else {
        a.stepPhaseAccum = 0;
      }

      if (a.basketMount) {
        a.basketMount.visible = a.carryingBasket && a.active;
      }

      this.stepUncannyTells(a, dt, walking, playerPos, playerLookDir, lookingAtCounter);

      const blendUpper = Math.min(1, dt * 8);
      const o = a.animOffsets;
      const isHovering =
        a.uncannyBehavior === 'hover_glide' || a.loopClipOverride === 'hover_glide';

      if (a.mixer) {
        if (a.yOverride !== null) {
          a.root.position.y = a.yOverride;
        } else if (isHovering && !a.ceilingMode) {
          a.root.position.y = 0.038 + Math.sin(elapsed * 2.2) * 0.035;
        } else if (!a.ceilingMode) {
          a.root.position.y = 0;
        }

        if (!a.oneShotActive) {
          const desiredClip = this.resolveLocomotionClip(a, walking);
          let timeScale = 1.0;
          if (desiredClip === 'lunge') {
            timeScale = walking ? THREE.MathUtils.clamp(currentSpeed / 2.8, 0.9, 1.45) : 0.78;
          } else if (desiredClip === 'walk' || desiredClip === 'carry_basket') {
            timeScale = THREE.MathUtils.clamp(currentSpeed / 1.6, 0.75, 1.4);
          }
          this.fadeToAction(a, desiredClip, 0.22, timeScale);
        }

        // Restore rest rotations before mixer.update(dt) so clips missing head/neck/jaw tracks never spin
        if (a.headBone) a.headBone.quaternion.copy(a.restRot.head);
        if (a.neckBone) a.neckBone.quaternion.copy(a.restRot.neck);
        if (a.jawBone) a.jawBone.quaternion.copy(a.restRot.jaw);

        a.mixer.update(dt);

        // Subtle natural conversational motion for actors lacking a dedicated talk clip (e.g. boss_manager)
        const proceduralTalk = a.talking && !a.actions.talk && !walking && !a.oneShotActive;
        const talkPitch = proceduralTalk ? Math.sin(elapsed * 5.4) * 0.045 : 0;
        const talkYaw = proceduralTalk ? Math.sin(elapsed * 2.3) * 0.06 : 0;
        if (proceduralTalk && a.jawBone) {
          const jawOpen = Math.max(0, Math.sin(elapsed * 11.5)) * 0.14;
          this.tmpEuler.set(jawOpen, 0, 0, 'XYZ');
          this.tmpQuat.setFromEuler(this.tmpEuler);
          a.jawBone.quaternion.multiply(this.tmpQuat);
        }

        const targetHeadY = a.headTwist + a.uncannyHeadYaw + talkYaw;
        const targetHeadX = a.uncannyHeadPitch + talkPitch;
        const eerieTilt = (a.telegraphing ? 0.14 : 0) + a.uncannyHeadZ;

        o.headY += (targetHeadY - o.headY) * Math.min(1, dt * 14);
        o.headX += (targetHeadX - o.headX) * blendUpper;
        o.headZ += (eerieTilt - o.headZ) * Math.min(1, dt * 18);

        if (a.neckBone && Math.abs(o.headZ) > 0.01) {
          this.tmpEuler.set(0, o.headY * 0.22, THREE.MathUtils.clamp(o.headZ * 0.4, -0.2, 0.2), 'YXZ');
          this.tmpQuat.setFromEuler(this.tmpEuler);
          a.neckBone.quaternion.multiply(this.tmpQuat);
        }

        if (
          a.headBone &&
          (Math.abs(o.headX) > 1e-4 || Math.abs(o.headY) > 1e-4 || Math.abs(o.headZ) > 1e-4)
        ) {
          this.tmpEuler.set(
            THREE.MathUtils.clamp(o.headX, -0.45, 0.45),
            o.headY,
            THREE.MathUtils.clamp(o.headZ, -0.38, 0.38),
            'YXZ'
          );
          this.tmpQuat.setFromEuler(this.tmpEuler);
          a.headBone.quaternion.multiply(this.tmpQuat);
        }
        if (a.jumpscarePeakActive) {
          this.applyJumpscarePeakBones(a, a.jumpscarePeakElapsed);
        }
        continue;
      }

      // Seamless fallback procedural bone offsets while GLB is still loading
      if (a.yOverride !== null) {
        a.root.position.y = a.yOverride;
      } else if (isHovering && !a.ceilingMode) {
        a.root.position.y = 0.038 + Math.sin(elapsed * 2.2) * 0.035;
      } else if (!a.ceilingMode) {
        a.root.position.y = walking ? Math.abs(Math.sin(elapsed * 7.2)) * 0.025 : 0;
      }

      const blendLimb = Math.min(1, dt * 10);
      const stride = walking && !isHovering ? Math.sin(elapsed * 7.2) * 0.3 : 0;
      o.legL += (stride - o.legL) * blendLimb;
      o.legR += (-stride - o.legR) * blendLimb;

      if (a.legL) {
        this.tmpEuler.set(THREE.MathUtils.clamp(o.legL, -0.35, 0.35), 0, 0, 'XYZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        a.legL.quaternion.copy(a.restRot.legL).multiply(this.tmpQuat);
      }
      if (a.legR) {
        this.tmpEuler.set(THREE.MathUtils.clamp(o.legR, -0.35, 0.35), 0, 0, 'XYZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        a.legR.quaternion.copy(a.restRot.legR).multiply(this.tmpQuat);
      }
      if (a.headBone) {
        const tilt = (a.telegraphing ? 0.18 : 0) + a.uncannyHeadZ;
        o.headY += (a.headTwist + a.uncannyHeadYaw - o.headY) * blendUpper;
        o.headX += (a.uncannyHeadPitch - o.headX) * blendUpper;
        o.headZ += (tilt - o.headZ) * blendUpper;
        this.tmpEuler.set(
          THREE.MathUtils.clamp(o.headX, -0.4, 0.4),
          o.headY,
          THREE.MathUtils.clamp(o.headZ, -0.38, 0.38),
          'YXZ'
        );
        this.tmpQuat.setFromEuler(this.tmpEuler);
        a.headBone.quaternion.copy(a.restRot.head).multiply(this.tmpQuat);
      }
    }
  }
}
