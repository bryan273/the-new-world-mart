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

export type ActorClipName = 'idle' | 'walk' | 'carry_basket' | 'place_basket' | 'lunge';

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

const CLIP_NAMES: readonly ActorClipName[] = ['idle', 'walk', 'carry_basket', 'place_basket', 'lunge'];

export interface BoneRestQuats {
  head: THREE.Quaternion;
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
  headY: number;
  headZ: number;
}

export interface ActorInstance {
  id: ActorId;
  root: THREE.Group;
  headBone: THREE.Object3D | null;
  spineBone: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  lowerArmR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  restRot: BoneRestQuats;
  animOffsets: BoneAnimOffsets;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<ActorClipName, THREE.AnimationAction>>;
  currentAction: ActorClipName | null;
  oneShotActive: boolean;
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
  movingThisFrame: boolean;
  onArrive?: () => void;
}

export class ActorManager {
  private scene: THREE.Scene;
  private loader = new GLTFLoader();
  private actors = new Map<ActorId, ActorInstance>();
  private tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  private tmpQuat = new THREE.Quaternion();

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

    const bodyH = cfg.height * 0.62;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, bodyH, 12),
      new THREE.MeshStandardMaterial({ color: cfg.fallbackColor, roughness: 0.72 })
    );
    body.position.y = bodyH * 0.5 + 0.35;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.14 * (cfg.height / 1.7), 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xd8c8ba, roughness: 0.65 })
    );
    head.position.y = cfg.height - 0.16;

    const accent = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: cfg.accentColor, roughness: 0.6 })
    );
    accent.position.set(0, bodyH * 0.85, 0.08);

    root.add(body, head, accent);
    root.traverse((o) => {
      o.userData.interactableId = `npc_${cfg.id}`;
    });

    return {
      id: cfg.id,
      root,
      headBone: head,
      spineBone: null,
      armL: null,
      armR: null,
      lowerArmR: null,
      legL: null,
      legR: null,
      restRot: {
        head: head.quaternion.clone(),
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
        headY: 0,
        headZ: 0,
      },
      mixer: null,
      actions: {},
      currentAction: null,
      oneShotActive: false,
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
      movingThisFrame: false,
    };
  }

  private fadeToAction(
    inst: ActorInstance,
    nextName: ActorClipName,
    duration = 0.22,
    timeScale = 1.0,
    forceRestart = false
  ): void {
    if (!inst.mixer) return;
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
        let spineFound: THREE.Object3D | null = null;
        let armLFound: THREE.Object3D | null = null;
        let armRFound: THREE.Object3D | null = null;
        let lowerArmRFound: THREE.Object3D | null = null;
        let legLFound: THREE.Object3D | null = null;
        let legRFound: THREE.Object3D | null = null;

        model.traverse((obj) => {
          obj.userData.interactableId = `npc_${cfg.id}`;
          const n = obj.name.toLowerCase();
          if (n === 'head' || (!headFound && n.includes('head'))) headFound = obj;
          else if (n === 'chest' || (!spineFound && n === 'spine')) spineFound = obj;
          else if (n === 'upperarm_l' || n.includes('upperarm_l')) armLFound = obj;
          else if (n === 'upperarm_r' || n.includes('upperarm_r')) armRFound = obj;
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
                m.metalness = Math.min(m.metalness, 0.20);
              }
            }
          }
        });

        inst.root.add(model);
        inst.headBone = headFound;
        inst.spineBone = spineFound;
        inst.armL = armLFound;
        inst.armR = armRFound;
        inst.lowerArmR = lowerArmRFound;
        inst.legL = legLFound;
        inst.legR = legRFound;

        // Attach unmodified base-origin prop_shopping_basket.glb directly to Astra V4 BasketMount_R at local identity!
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

        // Capture rest quaternions for procedural fallback
        inst.restRot.head = headFound ? (headFound as THREE.Object3D).quaternion.clone() : new THREE.Quaternion();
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
        inst.animOffsets.headY = 0;
        inst.animOffsets.headZ = 0;

        // Initialize AnimationMixer for the 5 embedded clips (idle, walk, carry_basket, place_basket, lunge)
        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          inst.mixer = mixer;
          inst.actions = {};
          inst.currentAction = null;
          inst.oneShotActive = false;

          for (const clip of gltf.animations) {
            const raw = clip.name.toLowerCase();
            let matched: ActorClipName | undefined = CLIP_NAMES.find(
              (cn) => raw === cn || raw.endsWith(cn) || raw.includes(cn)
            );
            // Astra V5 clip name aliases (carry_walk -> carry_basket, reach_counter -> place_basket)
            if (!matched) {
              if (raw === 'carry_walk' || raw.includes('carry_walk')) matched = 'carry_basket';
              else if (raw === 'reach_counter' || raw.includes('reach_counter')) matched = 'place_basket';
            }
            if (!matched) continue;
            const action = mixer.clipAction(clip);
            if (matched === 'place_basket') {
              action.setLoop(THREE.LoopOnce, 1);
              action.clampWhenFinished = true;
            } else {
              action.setLoop(THREE.LoopRepeat, Infinity);
              action.clampWhenFinished = false;
            }
            inst.actions[matched] = action;
          }

          mixer.addEventListener('finished', () => {
            if (!inst.oneShotActive) return;
            inst.oneShotActive = false;
            // Reconfigure lunge back to LoopRepeat in case it was triggered as a one-shot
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
    if (inst.telegraphing || (walking && inst.lastMoveSpeed >= 2.6)) {
      return 'lunge';
    }
    if (walking && inst.carryingBasket) {
      return 'carry_basket';
    }
    if (walking) {
      return 'walk';
    }
    return 'idle';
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
    a.animOffsets.headY = 0;
    a.animOffsets.headZ = 0;
    a.telegraphing = false;
    a.oneShotActive = false;
    a.carryingBasket = false;
    a.basketExplicit = false;
    a.lastMoveSpeed = a.speed;
    if (a.basketMount) {
      a.basketMount.visible = false;
    }
    a.ceilingMode = id === 'watcher' && y > 2.2;
    if (a.mixer) {
      this.fadeToAction(a, 'idle', 0.05, 1.0, true);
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
      a.carryingBasket = false;
      a.basketExplicit = false;
      if (a.basketMount) {
        a.basketMount.visible = false;
      }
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

  public playOneShot(id: ActorId, clipName: 'place_basket' | 'lunge'): void {
    const a = this.get(id);
    if (!a.mixer) return;
    const action = a.actions[clipName];
    if (!action) return;

    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    a.oneShotActive = true;
    this.fadeToAction(a, clipName, 0.14, 1.0, true);
  }

  public walkPath(id: ActorId, points: [number, number][], speed = 1.6, onArrive?: () => void): void {
    const a = this.get(id);
    a.waypoints = points.map(([x, z]) => new THREE.Vector3(x, a.root.position.y, z));
    a.speed = speed;
    a.lastMoveSpeed = speed;
    a.onArrive = onArrive;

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
  }

  public setTelegraphing(id: ActorId, active: boolean): void {
    const a = this.get(id);
    a.telegraphing = active;
    if (!active && a.actions.lunge) {
      a.actions.lunge.setLoop(THREE.LoopRepeat, Infinity);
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
      a.root.rotation.y = Math.atan2(dx, dz);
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

  public update(dt: number, elapsed: number, paused = false): void {
    if (paused) return;
    for (const a of this.actors.values()) {
      if (!a.active || !a.root.visible) continue;

      let walking = a.movingThisFrame;
      let currentSpeed = a.lastMoveSpeed;
      a.movingThisFrame = false;

      if (a.waypoints.length > 0) {
        const next = a.waypoints[0];
        const dx = next.x - a.root.position.x;
        const dz = next.z - a.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.14) {
          a.waypoints.shift();
          if (a.waypoints.length === 0) {
            // Automatically hide carried basket and play counter reach animation upon arrival
            const wasCarrying = a.carryingBasket;
            if (wasCarrying) {
              a.carryingBasket = false;
              if (a.basketMount) {
                a.basketMount.visible = false;
              }
              this.playOneShot(a.id, 'place_basket');
            }
            if (a.onArrive) {
              const cb = a.onArrive;
              a.onArrive = undefined;
              cb();
            }
          }
        } else {
          const step = Math.min(dist, a.speed * dt);
          a.root.position.x += (dx / dist) * step;
          a.root.position.z += (dz / dist) * step;
          a.root.rotation.y = Math.atan2(dx, dz);
          walking = true;
          currentSpeed = a.speed;
          a.lastMoveSpeed = a.speed;
        }
      }

      if (a.basketMount) {
        a.basketMount.visible = a.carryingBasket && a.active;
      }

      const blendUpper = Math.min(1, dt * 8);
      const o = a.animOffsets;

      if (a.mixer) {
        if (!a.ceilingMode) {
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

        // Advance embedded skeletal AnimationClips first
        a.mixer.update(dt);

        // Apply headTwist (including 180-deg CCTV NV back-head tell!) cleanly AFTER mixer.update(dt)
        if (a.headBone) {
          o.headY += (a.headTwist - o.headY) * blendUpper;
          const eerieTilt = a.telegraphing ? 0.14 : 0;
          o.headZ += (eerieTilt - o.headZ) * blendUpper;
          if (Math.abs(o.headY) > 1e-4 || Math.abs(o.headZ) > 1e-4) {
            this.tmpEuler.set(0, o.headY, THREE.MathUtils.clamp(o.headZ, -0.22, 0.22), 'XYZ');
            this.tmpQuat.setFromEuler(this.tmpEuler);
            a.headBone.quaternion.multiply(this.tmpQuat);
          }
        }
        continue;
      }

      // Seamless fallback procedural bone offsets while GLB is still loading
      if (!a.ceilingMode) {
        a.root.position.y = walking ? Math.abs(Math.sin(elapsed * 7.2)) * 0.025 : 0;
      }

      const blendLimb = Math.min(1, dt * 10);
      const stride = walking ? Math.sin(elapsed * 7.2) * 0.3 : 0;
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
        const tilt = a.telegraphing ? 0.18 : 0;
        o.headY += (a.headTwist - o.headY) * blendUpper;
        o.headZ += (tilt - o.headZ) * blendUpper;
        this.tmpEuler.set(0, o.headY, THREE.MathUtils.clamp(o.headZ, -0.18, 0.18), 'XYZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        a.headBone.quaternion.copy(a.restRot.head).multiply(this.tmpQuat);
      }
    }
  }
}
