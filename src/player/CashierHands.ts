import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { spawnProp } from '../world/PropCatalog';

export type HandClipName =
  | 'idle_low'
  | 'pickup'
  | 'scan_bag'
  | 'polite_bow_flip'
  | 'uv_aim'
  | 'punch_card'
  | 'fear_tremble'
  | 'hide_peek'
  | 'jumpscare_recoil';

const ALL_HAND_CLIPS: readonly HandClipName[] = [
  'idle_low',
  'pickup',
  'scan_bag',
  'polite_bow_flip',
  'uv_aim',
  'punch_card',
  'fear_tremble',
  'hide_peek',
  'jumpscare_recoil',
];

export class CashierHands {
  public readonly root = new THREE.Group();
  public readonly itemGripAnchor = new THREE.Group();

  private viewmodelPivot = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Partial<Record<HandClipName, THREE.AnimationAction>> = {};
  private currentClip: HandClipName | null = null;
  private oneShotActive = false;
  private oneShotClip: HandClipName | null = null;

  private uvPenlightProp: THREE.Group;
  private uvBeamLight: THREE.SpotLight;
  private uvTarget: THREE.Object3D;

  private explicitReactionPose: 'hide_peek' | 'fear_tremble' | null = null;
  private hidingPose = false;
  private composure = 100;
  private tremorClock = 0;

  private holdingItem = false;
  private uvLightOn = false;
  private idleDropY = -0.095;
  private idleDropZ = 0;
  private idleDropPitch = -0.045;

  private rightFingerBones: THREE.Object3D[] = [];
  private forearmL: THREE.Object3D | null = null;
  private forearmR: THREE.Object3D | null = null;
  private forearmLRestPos = new THREE.Vector3(-0.281, -0.29, -0.154);
  private forearmRRestPos = new THREE.Vector3(0.281, -0.29, -0.154);
  private forearmLRestQuat = new THREE.Quaternion();
  private forearmRRestQuat = new THREE.Quaternion();

  private leftArmSpread = 0;
  private rightArmSpread = 0;
  private screenTuckBlend = 0;

  constructor() {
    this.root.name = 'cashier_first_person_hands';
    this.itemGripAnchor.name = 'CashierHeldItemAnchor';

    // Lower-right fallback position until RightPalmGripSocket loads from GLB
    this.itemGripAnchor.position.set(0.29, -0.27, -0.48);
    this.viewmodelPivot.add(this.itemGripAnchor);

    // Sculpted UV Verification Penlight (reparented to LeftHandUVSocket once GLB loads)
    this.uvPenlightProp = spawnProp('prop_uv_penlight', {
      scale: 1.0,
      castShadow: false,
      receiveShadow: true,
    });
    this.uvPenlightProp.visible = false;
    this.uvPenlightProp.position.set(0, 0, 0);
    this.uvPenlightProp.rotation.set(0, 0, 0);

    // Violet UV SpotLight (0x8a3dff) cast toward crosshair / cash tray / rule sheet
    this.uvTarget = new THREE.Object3D();
    this.uvTarget.position.set(0, -0.14, -2.6);
    this.root.add(this.uvTarget);

    this.uvBeamLight = new THREE.SpotLight(0x8a3dff, 0, 6.8, Math.PI / 5.2, 0.55, 1.3);
    this.uvBeamLight.position.set(-0.2, -0.22, -0.42);
    this.uvBeamLight.target = this.uvTarget;

    this.root.add(this.viewmodelPivot, this.uvBeamLight);

    this.loadViewmodelGlb();
  }

  private loadViewmodelGlb(): void {
    const loader = new GLTFLoader();
    loader.load(
      './models/props/cashier_viewmodel_hands.glb',
      (gltf) => {
        const model = gltf.scene;
        model.name = 'cashier_viewmodel_hands_glb';
        model.traverse((obj) => {
          obj.frustumCulled = false;
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                m.metalness = Math.min(m.metalness, 0.25);
              }
            }
          }
        });

        this.viewmodelPivot.add(model);
        this.forearmL = model.getObjectByName('Forearm_L') ?? null;
        this.forearmR = model.getObjectByName('Forearm_R') ?? null;
        this.rightFingerBones = [];
        for (const fname of [
          'R_Index_1',
          'R_Index_2',
          'R_Middle_1',
          'R_Middle_2',
          'R_Ring_1',
          'R_Ring_2',
          'R_Pinky_1',
        ]) {
          const fb = model.getObjectByName(fname);
          if (fb) this.rightFingerBones.push(fb);
        }
        if (this.forearmL) {
          this.forearmLRestPos.copy(this.forearmL.position);
          this.forearmLRestQuat.copy(this.forearmL.quaternion);
        }
        if (this.forearmR) {
          this.forearmRRestPos.copy(this.forearmR.position);
          this.forearmRRestQuat.copy(this.forearmR.quaternion);
        }

        // Socket 1: RightPalmGripSocket -> place upright item forward under fingertips, clear of forearm sleeve!
        const rightSocket = model.getObjectByName('RightPalmGripSocket');
        if (rightSocket) {
          this.itemGripAnchor.position.set(-0.088, 0.052, -0.098);
          this.itemGripAnchor.quaternion.set(-0.2941, -0.2218, -0.8945, 0.2532).normalize();
          this.itemGripAnchor.scale.set(1, 1, 1);
          rightSocket.add(this.itemGripAnchor);
        }

        // Socket 2: LeftHandUVSocket -> low peripheral grip angled smoothly toward crosshair
        const leftSocket = model.getObjectByName('LeftHandUVSocket');
        if (leftSocket) {
          this.uvPenlightProp.position.set(-0.014, -0.02, -0.01);
          this.uvPenlightProp.rotation.set(0.08, -0.14, 0);
          this.uvPenlightProp.scale.set(1, 1, 1);
          leftSocket.add(this.uvPenlightProp);
        } else {
          this.viewmodelPivot.add(this.uvPenlightProp);
        }

        // Wire all 9 embedded clips via THREE.AnimationMixer (no primitive sleeve geometry needed)
        if (gltf.animations && gltf.animations.length > 0) {
          this.mixer = new THREE.AnimationMixer(model);
          this.actions = {};
          for (const clip of gltf.animations) {
            const raw = clip.name.toLowerCase();
            const matched =
              ALL_HAND_CLIPS.find((c) => raw === c) ??
              ALL_HAND_CLIPS.find((c) => raw.endsWith(c) || raw.includes(c));
            if (!matched) continue;
            const act = this.mixer.clipAction(clip);
            if (
              matched === 'idle_low' ||
              matched === 'uv_aim' ||
              matched === 'fear_tremble' ||
              matched === 'hide_peek'
            ) {
              act.setLoop(THREE.LoopRepeat, Infinity);
              act.clampWhenFinished = false;
            } else {
              act.setLoop(THREE.LoopOnce, 1);
              act.clampWhenFinished = true;
            }
            this.actions[matched] = act;
          }

          this.mixer.addEventListener('finished', () => {
            if (!this.oneShotActive) return;
            if (this.oneShotClip === 'jumpscare_recoil') {
              // Keep defensive palm-raise clamped briefly until jumpscare blackout or next base pose transition
              this.oneShotActive = false;
              this.oneShotClip = null;
              this.fadeToBasePose(0.28);
              return;
            }
            this.oneShotActive = false;
            this.oneShotClip = null;
            this.fadeToBasePose(0.18);
          });

          this.fadeToBasePose(0.01);
        }
      },
      undefined,
      () => {
        // Keep graceful fallback anchor if GLB fails
      }
    );
  }

  private resolveEffectiveReactionPose(): 'hide_peek' | 'fear_tremble' | null {
    if (this.hidingPose || this.explicitReactionPose === 'hide_peek') {
      return 'hide_peek';
    }
    if (
      this.explicitReactionPose === 'fear_tremble' ||
      (this.composure < 65 && !this.uvLightOn && !this.holdingItem)
    ) {
      return 'fear_tremble';
    }
    return null;
  }

  private fadeToClip(name: HandClipName, duration = 0.16, forceRestart = false): void {
    if (!this.mixer) return;
    const next = this.actions[name];
    if (!next) return;
    if (this.currentClip === name && !forceRestart) return;

    const prev = this.currentClip ? this.actions[this.currentClip] : undefined;
    next.enabled = true;
    next.reset();
    next.setEffectiveWeight(1);

    let timeScale = 1.0;
    if (name === 'idle_low') {
      timeScale = 0.22;
    } else if (name === 'uv_aim') {
      timeScale = 0.35;
    } else if (name === 'fear_tremble') {
      const stress = THREE.MathUtils.clamp((65 - this.composure) / 65, 0.25, 1.0);
      timeScale = 0.75 + stress * 0.65;
    }
    next.setEffectiveTimeScale(timeScale);

    if (prev && prev !== next) {
      prev.fadeOut(duration);
      next.fadeIn(duration);
    }
    next.play();
    this.currentClip = name;
  }

  private fadeToBasePose(duration = 0.18): void {
    const pose = this.resolveEffectiveReactionPose();
    if (pose && this.actions[pose]) {
      this.fadeToClip(pose, duration);
    } else if (this.uvLightOn && this.actions.uv_aim) {
      this.fadeToClip('uv_aim', duration);
    } else {
      this.fadeToClip('idle_low', duration);
    }
  }

  public playOneShot(name: HandClipName, duration?: number): void {
    if (!this.mixer || !this.actions[name]) return;
    const fadeDur = duration ?? (name === 'jumpscare_recoil' ? 0.04 : 0.12);
    this.oneShotActive = true;
    this.oneShotClip = name;
    this.fadeToClip(name, fadeDur, true);
  }

  public setHeldState(holding: boolean, _twoHanded = false): void {
    if (holding && !this.holdingItem && !this.hidingPose) {
      this.playOneShot('pickup', 0.12);
    } else if (!holding && this.holdingItem && !this.oneShotActive) {
      this.fadeToBasePose(0.18);
    }
    this.holdingItem = holding;
    this.syncPropVisibility();
  }

  public setUvLight(on: boolean): void {
    this.uvLightOn = on;
    this.syncPropVisibility();
    if (!this.oneShotActive) {
      this.fadeToBasePose(0.16);
    }
  }

  public setComposure(composure: number): void {
    const next = THREE.MathUtils.clamp(composure, 0, 100);
    const crossedThreshold = (this.composure < 65) !== (next < 65);
    this.composure = next;
    if (this.currentClip === 'fear_tremble' && this.actions.fear_tremble) {
      const stress = THREE.MathUtils.clamp((65 - this.composure) / 65, 0.25, 1.0);
      this.actions.fear_tremble.setEffectiveTimeScale(0.75 + stress * 0.65);
    }
    if (crossedThreshold && !this.oneShotActive) {
      this.fadeToBasePose(0.22);
    }
  }

  public setHidingPose(hiding: boolean): void {
    if (this.hidingPose === hiding) return;
    this.hidingPose = hiding;
    this.syncPropVisibility();
    if (!this.oneShotActive) {
      this.fadeToBasePose(0.16);
    }
  }

  public setHorrorState(composure: number, isHiding: boolean): void {
    this.setHidingPose(isHiding);
    this.setComposure(composure);
  }

  private syncPropVisibility(): void {
    const peeking = this.hidingPose || this.explicitReactionPose === 'hide_peek';
    this.itemGripAnchor.visible = !peeking;
    this.uvPenlightProp.visible = this.uvLightOn && !peeking;
    this.uvBeamLight.intensity = this.uvLightOn && !peeking && this.root.visible ? 12.5 : 0;
  }

  public triggerScanAndBag(): void {
    this.playOneShot('scan_bag', 0.1);
  }

  public triggerPoliteBow(): void {
    this.playOneShot('polite_bow_flip', 0.12);
  }

  public setReactionPose(pose: 'hide_peek' | 'fear_tremble' | null): void {
    if (this.explicitReactionPose === pose && this.hidingPose === (pose === 'hide_peek')) return;
    this.explicitReactionPose = pose;
    this.hidingPose = pose === 'hide_peek';
    this.syncPropVisibility();
    if (!this.oneShotActive) {
      this.fadeToBasePose(0.18);
    }
  }

  public triggerJumpscareRecoil(): void {
    this.playOneShot('jumpscare_recoil', 0.04);
  }

  public triggerPunchCard(): void {
    this.playOneShot('punch_card', 0.12);
  }

  public triggerBellSlam(): void {
    this.playOneShot('polite_bow_flip', 0.12);
  }

  public triggerHandOver(): void {
    this.playOneShot('scan_bag', 0.14);
  }

  public update(
    dt: number,
    bobPhase: number,
    moving: boolean,
    visible = true,
    lookingAtScreen = false
  ): void {
    this.root.visible = visible;
    if (!visible) {
      this.uvBeamLight.intensity = 0;
      return;
    }

    this.tremorClock += dt;
    const effectivePose = this.resolveEffectiveReactionPose();
    const isPeeking = effectivePose === 'hide_peek';
    const isRecoil = this.oneShotActive && this.oneShotClip === 'jumpscare_recoil';
    this.itemGripAnchor.visible = !isPeeking;
    this.uvPenlightProp.visible = this.uvLightOn && !isPeeking;
    this.uvBeamLight.intensity = this.uvLightOn && !isPeeking ? 12.5 : 0;

    if (this.mixer) {
      // Restore rest transforms before advancing mixer so additive offsets never accumulate
      if (this.forearmL) {
        this.forearmL.position.copy(this.forearmLRestPos);
        this.forearmL.quaternion.copy(this.forearmLRestQuat);
      }
      if (this.forearmR) {
        this.forearmR.position.copy(this.forearmRRestPos);
        this.forearmR.quaternion.copy(this.forearmRRestQuat);
      }
      this.mixer.update(dt);
    }

      if (this.holdingItem && !isPeeking && !isRecoil) {
        for (const fb of this.rightFingerBones) {
          fb.rotation.x = Math.min(fb.rotation.x, -0.34);
        }
      }

      const lerp = 1 - Math.exp(-9.5 * dt);

    // Keep held items and UV penlight comfortably in lower peripheral frame so POS LCD & CRT stay 100% clear
    const wantScreenTuck = lookingAtScreen && !isPeeking && !isRecoil ? 1 : 0;
    this.screenTuckBlend += (wantScreenTuck - this.screenTuckBlend) * lerp;

    const wantLeftSpread = !isPeeking && !isRecoil && this.uvLightOn ? 1 : 0;
    const wantRightSpread = !isPeeking && !isRecoil && this.holdingItem ? 1 : 0;
    this.leftArmSpread += (wantLeftSpread - this.leftArmSpread) * lerp;
    this.rightArmSpread += (wantRightSpread - this.rightArmSpread) * lerp;

    if (this.forearmL && !isPeeking && !isRecoil) {
      // Frame UV penlight visibly in lower-left corner while staying completely left of center POS LCD & CRT
      this.forearmL.position.x -= 0.135 * this.leftArmSpread + 0.045 * this.screenTuckBlend;
      this.forearmL.position.y += 0.022 * this.leftArmSpread - 0.055 * this.screenTuckBlend;
      this.forearmL.rotation.x -= 0.08 * this.screenTuckBlend;
    }

    if (this.forearmR && !isPeeking && !isRecoil) {
      // Frame held bread/items visibly in lower-right corner while keeping POS display & center sightline open
      const actionActive = this.oneShotActive && this.oneShotClip !== 'pickup';
      const spreadScale = actionActive ? 0.45 : 1.0;
      this.forearmR.position.x += (0.145 * this.rightArmSpread + 0.04 * this.screenTuckBlend) * spreadScale;
      this.forearmR.position.y += (0.032 * this.rightArmSpread - 0.05 * this.screenTuckBlend) * spreadScale;
      this.forearmR.rotation.x -= 0.07 * this.screenTuckBlend * spreadScale;
    }

    const tuckEmptyHands =
      lookingAtScreen && !this.uvLightOn && !this.oneShotActive && !this.holdingItem && !isPeeking;
    const tuckOccupiedHands =
      lookingAtScreen && (this.uvLightOn || this.holdingItem) && !isRecoil && !isPeeking;
    const isPunchOneShot = this.oneShotActive && this.oneShotClip === 'punch_card';

    let targetDropY = -0.045;
    if (isRecoil) {
      targetDropY = -0.015;
    } else if (isPeeking) {
      targetDropY = -0.035;
    } else if (tuckEmptyHands) {
      targetDropY = -0.34;
    } else if (tuckOccupiedHands) {
      targetDropY = -0.075;
    } else if (isPunchOneShot) {
      targetDropY = -0.045;
    } else if (this.holdingItem || this.uvLightOn) {
      targetDropY = -0.032;
    } else if (moving) {
      targetDropY = -0.115;
    } else {
      targetDropY = -0.075;
    }

    const targetDropZ = isPunchOneShot ? 0.075 : isRecoil ? 0.03 : 0;
    const targetDropPitch = tuckEmptyHands
      ? -0.24
      : tuckOccupiedHands
        ? -0.11
        : isRecoil || isPeeking
          ? 0
          : moving
            ? -0.055
            : -0.045;

    this.idleDropY += (targetDropY - this.idleDropY) * lerp;
    this.idleDropZ += (targetDropZ - this.idleDropZ) * lerp;
    this.idleDropPitch += (targetDropPitch - this.idleDropPitch) * lerp;

    // Subtle horror hand tremor when composure drops below 65
    const tremorStrength =
      !isRecoil && this.composure < 65
        ? THREE.MathUtils.clamp((65 - this.composure) / 65, 0, 1)
        : 0;
    const t = this.tremorClock;
    const tremorX =
      tremorStrength > 0
        ? (Math.sin(t * 43.0) * 0.6 + Math.cos(t * 31.0) * 0.4) * 0.0048 * tremorStrength
        : 0;
    const tremorY =
      tremorStrength > 0
        ? (Math.cos(t * 49.0) * 0.6 + Math.sin(t * 37.0) * 0.4) * 0.0042 * tremorStrength
        : 0;
    const tremorRoll =
      tremorStrength > 0 ? Math.sin(t * 46.0) * 0.016 * tremorStrength : 0;

    // Minimal organic sway (avoids double-bobbing against camera head-bob)
    const swayAmp = moving ? 0.0028 : 0.0012;
    this.viewmodelPivot.position.x = Math.cos(bobPhase * 0.5) * swayAmp + tremorX;
    this.viewmodelPivot.position.y =
      this.idleDropY - Math.abs(Math.sin(bobPhase)) * swayAmp + tremorY;
    this.viewmodelPivot.position.z = this.idleDropZ;
    this.viewmodelPivot.rotation.x = this.idleDropPitch;
    this.viewmodelPivot.rotation.z = tremorRoll;
  }
}
