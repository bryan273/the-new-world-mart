import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { spawnProp } from '../world/PropCatalog';

export type HandClipName =
  | 'idle_low'
  | 'pickup'
  | 'scan_bag'
  | 'polite_bow_flip'
  | 'uv_aim'
  | 'punch_card';

const ALL_HAND_CLIPS: readonly HandClipName[] = [
  'idle_low',
  'pickup',
  'scan_bag',
  'polite_bow_flip',
  'uv_aim',
  'punch_card',
];

export class CashierHands {
  public readonly root = new THREE.Group();
  public readonly itemGripAnchor = new THREE.Group();

  private viewmodelPivot = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Partial<Record<HandClipName, THREE.AnimationAction>> = {};
  private currentClip: HandClipName | null = null;
  private oneShotActive = false;

  private uvPenlightProp: THREE.Group;
  private uvBeamLight: THREE.SpotLight;
  private uvTarget: THREE.Object3D;
  private scannerLaserLight: THREE.PointLight;

  private holdingItem = false;
  private uvLightOn = false;
  private laserFlashTimer = 0;
  private idleDropY = -0.075;
  private idleDropPitch = -0.045;

  constructor() {
    this.root.name = 'cashier_first_person_hands';
    this.itemGripAnchor.name = 'CashierHeldItemAnchor';

    // Temporary fallback position until RightPalmGripSocket loads from GLB
    this.itemGripAnchor.position.set(0.24, -0.22, -0.46);
    this.viewmodelPivot.add(this.itemGripAnchor);

    // Sculpted Astra V4 UV Verification Penlight (reparented to LeftHandUVSocket at local identity!)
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
    this.uvBeamLight.position.set(-0.14, -0.14, -0.42);
    this.uvBeamLight.target = this.uvTarget;

    // Subtle red laser bounce flash when sweeping items across barcode scanner
    this.scannerLaserLight = new THREE.PointLight(0xff2436, 0, 1.9, 1.8);
    this.scannerLaserLight.position.set(0.0, -0.22, -0.52);

    // Gentle local viewmodel fill so sculpted Penguin Mart sleeves & hands remain crisp in dim aisles
    const handFill = new THREE.PointLight(0xe6f7fc, 0.36, 1.3, 1.8);
    handFill.position.set(0, -0.04, -0.26);

    this.root.add(this.viewmodelPivot, this.uvBeamLight, this.scannerLaserLight, handFill);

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

        // Exact Socket 1: RightPalmGripSocket -> parent itemGripAnchor at local identity (0,0,0)
        const rightSocket = model.getObjectByName('RightPalmGripSocket');
        if (rightSocket) {
          this.itemGripAnchor.position.set(0, 0, 0);
          this.itemGripAnchor.rotation.set(0, 0, 0);
          this.itemGripAnchor.scale.set(1, 1, 1);
          rightSocket.add(this.itemGripAnchor);
        }

        // Exact Socket 2: LeftHandUVSocket -> parent prop_uv_penlight.glb at local identity (0,0,0)
        const leftSocket = model.getObjectByName('LeftHandUVSocket');
        if (leftSocket) {
          this.uvPenlightProp.position.set(0, 0, 0);
          this.uvPenlightProp.rotation.set(0, 0, 0);
          this.uvPenlightProp.scale.set(1, 1, 1);
          leftSocket.add(this.uvPenlightProp);
        } else {
          this.viewmodelPivot.add(this.uvPenlightProp);
        }

        // Wire all 6 embedded clips via THREE.AnimationMixer
        if (gltf.animations && gltf.animations.length > 0) {
          this.mixer = new THREE.AnimationMixer(model);
          this.actions = {};
          for (const clip of gltf.animations) {
            const raw = clip.name.toLowerCase();
            const matched = ALL_HAND_CLIPS.find((c) => raw === c || raw.endsWith(c) || raw.includes(c));
            if (!matched) continue;
            const act = this.mixer.clipAction(clip);
            if (matched === 'idle_low' || matched === 'uv_aim') {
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
            this.oneShotActive = false;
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

  private fadeToClip(name: HandClipName, duration = 0.16, forceRestart = false): void {
    if (!this.mixer) return;
    const next = this.actions[name];
    if (!next) return;
    if (this.currentClip === name && !forceRestart) return;

    const prev = this.currentClip ? this.actions[this.currentClip] : undefined;
    next.enabled = true;
    next.reset();
    next.setEffectiveWeight(1);
    next.setEffectiveTimeScale(1);

    if (prev && prev !== next) {
      prev.fadeOut(duration);
      next.fadeIn(duration);
    }
    next.play();
    this.currentClip = name;
  }

  private fadeToBasePose(duration = 0.18): void {
    if (this.uvLightOn && this.actions.uv_aim) {
      this.fadeToClip('uv_aim', duration);
    } else {
      this.fadeToClip('idle_low', duration);
    }
  }

  private playOneShot(name: HandClipName, duration = 0.12): void {
    if (!this.mixer || !this.actions[name]) return;
    this.oneShotActive = true;
    this.fadeToClip(name, duration, true);
  }

  public setHeldState(holding: boolean, _twoHanded = false): void {
    if (holding && !this.holdingItem) {
      this.playOneShot('pickup', 0.12);
    } else if (!holding && this.holdingItem && !this.oneShotActive) {
      this.fadeToBasePose(0.18);
    }
    this.holdingItem = holding;
  }

  public setUvLight(on: boolean): void {
    this.uvLightOn = on;
    this.uvPenlightProp.visible = on;
    this.uvBeamLight.intensity = on ? 12.5 : 0;
    if (!this.oneShotActive) {
      this.fadeToBasePose(0.16);
    }
  }

  public triggerScanAndBag(): void {
    this.playOneShot('scan_bag', 0.1);
    this.laserFlashTimer = 0.26;
  }

  public triggerPoliteBow(): void {
    this.playOneShot('polite_bow_flip', 0.12);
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

  public update(dt: number, bobPhase: number, moving: boolean, visible = true): void {
    this.root.visible = visible;
    if (!visible) {
      this.scannerLaserLight.intensity = 0;
      this.uvBeamLight.intensity = 0;
      return;
    }

    this.uvBeamLight.intensity = this.uvLightOn ? 12.5 : 0;

    if (this.laserFlashTimer > 0) {
      this.laserFlashTimer = Math.max(0, this.laserFlashTimer - dt);
      const pulse = Math.sin((this.laserFlashTimer / 0.26) * Math.PI);
      this.scannerLaserLight.intensity = pulse * 3.6;
    } else {
      this.scannerLaserLight.intensity = 0;
    }

    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Relax arms lower during pure idle so POS $0.00 display & customer sightline stay wide open,
    // while smoothly raising back to 0.0 whenever holding an item, aiming UV, or playing a one-shot clip!
    const isPureIdle = !this.holdingItem && !this.uvLightOn && !this.oneShotActive;
    const targetDropY = isPureIdle ? -0.075 : 0;
    const targetDropPitch = isPureIdle ? -0.045 : 0;
    const lerp = 1 - Math.exp(-10 * dt);
    this.idleDropY += (targetDropY - this.idleDropY) * lerp;
    this.idleDropPitch += (targetDropPitch - this.idleDropPitch) * lerp;

    // Gentle organic walk sway on the root viewmodel pivot
    const swayAmp = moving ? 0.011 : 0.0025;
    this.viewmodelPivot.position.x = Math.cos(bobPhase * 0.5) * swayAmp;
    this.viewmodelPivot.position.y = this.idleDropY - Math.abs(Math.sin(bobPhase)) * swayAmp;
    this.viewmodelPivot.rotation.x = this.idleDropPitch;
  }
}
