import * as THREE from 'three';
import { settingsStore } from './Settings';
import { ActorId, ActorManager } from '../entities/ActorManager';
import { PlayerController } from '../player/PlayerController';
import type { AABB } from '../world/StoreWorld';

export type JumpscarePhase =
  | 'IDLE'
  | 'LOCK_AND_SILENCE'
  | 'SNAP_AND_LUNGE'
  | 'PEAK_STRIKE'
  | 'HARD_BLACKOUT'
  | 'OUTCOME_RESOLVE';

export type JumpscareFxState = 'none' | 'silence' | 'lunge' | 'peak' | 'blackout';

export interface JumpscareCallbacks {
  onDeadAir: (durationSec: number) => void;
  onPreScareRiser?: () => void;
  onLayeredJumpscare: (actorId: ActorId, reducedIntensity: boolean) => void;
  onFxChange: (fx: JumpscareFxState, intensity: number, reducedIntensity: boolean) => void;
  onHideHudAndTouch: (hidden: boolean) => void;
  onResolve: (actorId: ActorId, reason: string) => void;
}

export interface JumpscareTriggerOptions {
  skipSilence?: boolean;
}

const CANDIDATE_YAW_OFFSETS: readonly number[] = [
  0,
  -0.52,
  0.52,
  -1.08,
  1.08,
  -1.65,
  1.65,
  Math.PI,
  -2.35,
  2.35,
];

export class JumpscareDirector {
  private static readonly BASE_FOV = 68;
  // Root starts at 0.84m so at peak forward lunge (+0.26..0.30m) face + raised claws frame lens at ~0.55m
  private static readonly LUNGE_DIST_M = 0.84;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly scene: THREE.Scene;
  private readonly player: PlayerController;
  private readonly actors: ActorManager;
  private readonly callbacks: JumpscareCallbacks;

  private readonly scareLight: THREE.SpotLight;
  private readonly scareLightTarget: THREE.Object3D;

  private phase: JumpscarePhase = 'IDLE';
  private activeActorId: ActorId | null = null;
  private activeReason = '';
  private elapsed = 0;
  private silenceDuration = 0.35;
  private fastTestMode = false;
  private colliders: AABB[] | null = null;

  private readonly tmpHeadPos = new THREE.Vector3();
  private readonly tmpLocalTarget = new THREE.Vector3();
  private readonly tmpShakeVec = new THREE.Vector3();

  constructor(
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
    player: PlayerController,
    actors: ActorManager,
    callbacks: JumpscareCallbacks
  ) {
    this.camera = camera;
    this.scene = scene;
    this.player = player;
    this.actors = actors;
    this.callbacks = callbacks;

    if (!this.camera.parent) {
      this.scene.add(this.camera);
    }

    // Pre-allocate ONE camera-mounted emergency SpotLight + target for zero shader recompile lag
    this.scareLightTarget = new THREE.Object3D();
    this.scareLightTarget.name = 'jumpscare_spotlight_target';
    this.scareLightTarget.position.set(0, -0.02, -0.62);

    this.scareLight = new THREE.SpotLight(
      0xffd8de,
      0,
      2.6,
      Math.PI / 4.2,
      0.45,
      1.35
    );
    this.scareLight.name = 'jumpscare_face_rim_light';
    this.scareLight.castShadow = false;
    this.scareLight.position.set(0, 0.05, 0.06);
    this.scareLight.target = this.scareLightTarget;

    this.camera.add(this.scareLight, this.scareLightTarget);
  }

  public setColliders(colliders: AABB[]): void {
    this.colliders = colliders;
  }

  public setFastTestMode(fast: boolean): void {
    this.fastTestMode = fast;
  }

  public isFastTestMode(): boolean {
    return this.fastTestMode;
  }

  public isActive(): boolean {
    return this.phase !== 'IDLE';
  }

  public getPhase(): JumpscarePhase {
    return this.phase;
  }

  public getActiveActorId(): ActorId | null {
    return this.activeActorId;
  }

  public getActiveReason(): string {
    return this.activeReason;
  }

  public trigger(
    actorId: ActorId,
    reason: string,
    options?: JumpscareTriggerOptions
  ): boolean {
    if (this.phase !== 'IDLE') {
      return false;
    }

    const reduced = settingsStore.get().reducedIntensity;
    this.activeActorId = actorId;
    this.activeReason = reason;
    this.elapsed = 0;
    this.silenceDuration = options?.skipSilence ? 0.06 : this.fastTestMode ? 0.14 : 0.35;

    // Pull player cleanly out of cabinet hiding if needed so eye level & face lock are unobstructed
    if (this.player.isHiding) {
      this.player.setHiding(false);
    }
    this.player.setInspecting(false);
    this.player.setCameraLocked(true);
    this.player.clearJumpscareCameraOverride();

    // Ensure target entity is active, unencumbered by shopping baskets, and ready for lunge
    const inst = this.actors.get(actorId);
    inst.waypoints = [];
    inst.talking = false;
    this.actors.setCarryingBasket(actorId, false);
    this.actors.setTelegraphing(actorId, true);
    if (!inst.active || !inst.root.visible) {
      const fwd = this.player.getForwardXZ();
      this.actors.spawnAt(
        actorId,
        this.player.position.x + fwd.x * 1.45,
        0,
        this.player.position.z + fwd.z * 1.45,
        Math.atan2(-fwd.x, -fwd.z)
      );
      this.actors.setTelegraphing(actorId, true);
    }

    this.phase = 'LOCK_AND_SILENCE';
    this.scareLight.intensity = 0;
    this.callbacks.onHideHudAndTouch(true);
    this.callbacks.onDeadAir(this.silenceDuration);
    this.callbacks.onPreScareRiser?.();
    this.callbacks.onFxChange('silence', 0.35, reduced);

    return true;
  }

  public cancel(): void {
    if (this.phase === 'IDLE') return;
    const reduced = settingsStore.get().reducedIntensity;
    const actorId = this.activeActorId;

    this.scareLight.intensity = 0;
    if (Math.abs(this.camera.fov - JumpscareDirector.BASE_FOV) > 0.01) {
      this.camera.fov = JumpscareDirector.BASE_FOV;
      this.camera.updateProjectionMatrix();
    }

    if (actorId) {
      this.actors.clearOneShotHold(actorId);
      this.actors.setVerticalOffset(actorId, null);
      this.actors.setTelegraphing(actorId, false);
    }

    this.player.clearJumpscareCameraOverride();
    this.player.setCameraLocked(false);
    this.callbacks.onFxChange('none', 0, reduced);
    this.callbacks.onHideHudAndTouch(false);

    this.phase = 'IDLE';
    this.activeActorId = null;
    this.activeReason = '';
    this.elapsed = 0;
  }

  private isSpotObstructed(px: number, pz: number, cx: number, cz: number): boolean {
    // Store perimeter safety margin
    if (cx < -8.25 || cx > 8.25 || cz < -10.05 || cz > 9.75) {
      return true;
    }

    // Prevent placing entity inside or across the checkout counter / POS / CRT slab
    const inCounterX = cx > -7.02 && cx < -2.98;
    const inCounterZ = cz > 2.26 && cz < 3.46;
    if (inCounterX && inCounterZ) {
      return true;
    }

    // If clerk is behind counter (z < 2.42) and candidate crosses counter plane (cz > 2.26), reject
    const playerBehindCounter = px > -7.05 && px < -2.95 && pz < 2.42;
    if (playerBehindCounter && inCounterX && cz > 2.24) {
      return true;
    }

    // Check optional world AABB colliders with a compact clearance radius
    if (this.colliders) {
      const r = 0.22;
      for (const box of this.colliders) {
        if (box.active === false) continue;
        if (cx + r > box.minX && cx - r < box.maxX && cz + r > box.minZ && cz - r < box.maxZ) {
          return true;
        }
      }
    }

    return false;
  }

  private computeUnobstructedLungeSpot(): { x: number; z: number; sightYaw: number } {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const baseYaw = this.player.yaw;
    const dist = JumpscareDirector.LUNGE_DIST_M;

    // If behind counter facing +Z directly into counter slab, bias search toward open behind-counter sightlines
    for (const offset of CANDIDATE_YAW_OFFSETS) {
      const candYaw = baseYaw + offset;
      const dirX = -Math.sin(candYaw);
      const dirZ = -Math.cos(candYaw);
      const cx = px + dirX * dist;
      const cz = pz + dirZ * dist;
      if (!this.isSpotObstructed(px, pz, cx, cz)) {
        return { x: cx, z: cz, sightYaw: candYaw };
      }
    }

    // Guaranteed fallback: place 0.58m along -Z or +X open aisle within store bounds
    const fallbackYaw = pz > 1.2 ? 0 : Math.PI;
    const fx = THREE.MathUtils.clamp(px - Math.sin(fallbackYaw) * dist, -8.1, 8.1);
    const fz = THREE.MathUtils.clamp(pz - Math.cos(fallbackYaw) * dist, -9.9, 9.6);
    return { x: fx, z: fz, sightYaw: fallbackYaw };
  }

  private aimScareLightAtWorldPos(worldPos: THREE.Vector3, intensity: number): void {
    this.scareLight.intensity = intensity;
    this.tmpLocalTarget.copy(worldPos);
    this.camera.updateMatrixWorld(true);
    this.camera.worldToLocal(this.tmpLocalTarget);
    this.scareLightTarget.position.copy(this.tmpLocalTarget);
    this.scareLightTarget.updateMatrixWorld(true);
  }

  private alignHeadToEyeLevel(actorId: ActorId): void {
    const inst = this.actors.get(actorId);
    const curOffset = inst.root.position.y;
    this.actors.getHeadWorldPosition(actorId, this.tmpHeadPos);
    // Align eye/nose center dead-level with camera eyeHeight so eyes fill center frame instead of top scalp
    const desiredHeadBoneY = this.player.eyeHeight - 0.028;
    const deltaY = desiredHeadBoneY - this.tmpHeadPos.y;
    const nextOffset = THREE.MathUtils.clamp(curOffset + deltaY, -0.48, 0.66);
    this.actors.setVerticalOffset(actorId, nextOffset);
    this.actors.getHeadWorldPosition(actorId, this.tmpHeadPos);
    this.tmpHeadPos.y += 0.035;
  }

  private enterSnapAndLunge(actorId: ActorId, reduced: boolean): void {
    this.phase = 'SNAP_AND_LUNGE';
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const spot = this.computeUnobstructedLungeSpot();

    const inst = this.actors.get(actorId);
    inst.active = true;
    inst.root.visible = true;
    inst.waypoints = [];
    inst.talking = false;
    this.actors.setCarryingBasket(actorId, false);
    this.actors.setHeadTwist(actorId, 0);
    this.actors.setUncannyBehavior(actorId, 'none');
    this.actors.setVerticalOffset(actorId, 0);

    inst.root.position.set(spot.x, 0, spot.z);
    this.actors.facePoint(actorId, px, pz);

    // Trigger face_lunge rushing from 0.14s into 0.47s eye-level claw apex across SNAP_AND_LUNGE
    this.actors.playOneShotClip(actorId, 'face_lunge', true, 0.14, 1.95);
    this.player.hands.playOneShot('jumpscare_recoil');

    this.alignHeadToEyeLevel(actorId);
    this.player.setJumpscareLookTarget(this.tmpHeadPos, 20);
    this.aimScareLightAtWorldPos(this.tmpHeadPos, reduced ? 2.0 : 3.4);
    this.callbacks.onFxChange('lunge', 0.65, reduced);
  }

  private enterPeakStrike(actorId: ActorId, reduced: boolean): void {
    this.phase = 'PEAK_STRIKE';
    // Lock face_lunge right in its upright eye-level face + lens-framing claw apex (~0.47s)
    this.actors.setClipExactTime(actorId, 'face_lunge', 0.47);
    this.actors.applyJumpscarePeakPose(actorId, this.elapsed);
    const targetFov = reduced ? 60 : 76;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.alignHeadToEyeLevel(actorId);
    this.player.setJumpscareLookTarget(this.tmpHeadPos, 28);
    this.player.stepJumpscareLook(0.05, false);
    this.callbacks.onLayeredJumpscare(actorId, reduced);
    this.callbacks.onFxChange('peak', reduced ? 0.45 : 1.0, reduced);
  }

  private enterHardBlackout(actorId: ActorId, reduced: boolean): void {
    this.phase = 'HARD_BLACKOUT';
    this.scareLight.intensity = 0;
    this.camera.fov = JumpscareDirector.BASE_FOV;
    this.camera.updateProjectionMatrix();
    this.player.clearJumpscareCameraOverride();
    this.actors.setVerticalOffset(actorId, null);
    this.callbacks.onFxChange('blackout', 1.0, reduced);
  }

  private enterOutcomeResolve(actorId: ActorId, reduced: boolean): void {
    this.phase = 'OUTCOME_RESOLVE';
    const resolvedReason = this.activeReason;

    this.scareLight.intensity = 0;
    if (Math.abs(this.camera.fov - JumpscareDirector.BASE_FOV) > 0.01) {
      this.camera.fov = JumpscareDirector.BASE_FOV;
      this.camera.updateProjectionMatrix();
    }

    this.actors.clearOneShotHold(actorId);
    this.actors.setVerticalOffset(actorId, null);
    this.actors.setTelegraphing(actorId, false);

    this.player.clearJumpscareCameraOverride();
    this.player.setCameraLocked(false);
    this.callbacks.onFxChange('none', 0, reduced);
    this.callbacks.onHideHudAndTouch(false);

    this.phase = 'IDLE';
    this.activeActorId = null;
    this.activeReason = '';
    this.elapsed = 0;

    this.callbacks.onResolve(actorId, resolvedReason);
  }

  public update(dt: number): void {
    if (this.phase === 'IDLE' || !this.activeActorId) return;

    const clampedDt = Math.min(0.08, Math.max(0.0001, dt));
    this.elapsed += clampedDt;

    const actorId = this.activeActorId;
    const reduced = settingsStore.get().reducedIntensity;

    const tSilenceEnd = this.silenceDuration; // 0.35s standard (0.06s if skipSilence)
    const lungeDur = this.fastTestMode ? 0.12 : 0.17;
    const peakDur = this.fastTestMode ? 0.42 : 0.83;
    const blackoutDur = this.fastTestMode ? 0.35 : 1.3;

    const tLungeEnd = tSilenceEnd + lungeDur; // 0.52s standard
    const tPeakEnd = tLungeEnd + peakDur; // 1.35s standard
    const tBlackoutEnd = tPeakEnd + blackoutDur; // 2.65s standard

    // Stage 5: OUTCOME_RESOLVE (2.65s+)
    if (this.elapsed >= tBlackoutEnd) {
      this.enterOutcomeResolve(actorId, reduced);
      return;
    }

    // Stage 4: HARD_BLACKOUT (1.35s - 2.65s)
    if (this.elapsed >= tPeakEnd) {
      if (this.phase !== 'HARD_BLACKOUT') {
        if (this.phase === 'LOCK_AND_SILENCE') {
          this.enterSnapAndLunge(actorId, reduced);
        }
        if (this.phase === 'SNAP_AND_LUNGE') {
          this.enterPeakStrike(actorId, reduced);
        }
        this.enterHardBlackout(actorId, reduced);
      }
      return;
    }

    // Stage 3: PEAK_STRIKE (0.52s - 1.35s)
    if (this.elapsed >= tLungeEnd) {
      if (this.phase === 'LOCK_AND_SILENCE') {
        this.enterSnapAndLunge(actorId, reduced);
      }
      if (this.phase !== 'PEAK_STRIKE') {
        this.enterPeakStrike(actorId, reduced);
      }

      // Hold upright eye-level claw apex with frantic 24Hz micro-spasm so head/claws never bow out of frame
      const spasmTime = 0.468 + Math.sin(this.elapsed * 46.0) * 0.022;
      this.actors.setClipExactTime(actorId, 'face_lunge', spasmTime);
      this.actors.applyJumpscarePeakPose(actorId, this.elapsed);
      this.alignHeadToEyeLevel(actorId);
      this.aimScareLightAtWorldPos(this.tmpHeadPos, reduced ? 2.4 : 4.2);

      // High-frequency 18-26 Hz micro-shake locked onto entity face
      const amp = reduced ? 0.015 : 0.065;
      const t = this.elapsed;
      this.tmpShakeVec.set(
        (Math.sin(t * 148.0) * 0.6 + Math.cos(t * 119.0) * 0.4) * amp,
        (Math.cos(t * 161.0) * 0.6 + Math.sin(t * 126.0) * 0.4) * amp * 0.85,
        Math.sin(t * 135.0) * amp * 0.32
      );

      this.player.setJumpscareCameraOverride({
        targetWorldPos: this.tmpHeadPos,
        slerpSpeed: 22,
        shakeOffset: this.tmpShakeVec,
      });
      this.player.stepJumpscareLook(clampedDt, false);
      return;
    }

    // Stage 2: SNAP_AND_LUNGE (0.35s - 0.52s)
    if (this.elapsed >= tSilenceEnd) {
      if (this.phase !== 'SNAP_AND_LUNGE') {
        this.enterSnapAndLunge(actorId, reduced);
      }

      this.alignHeadToEyeLevel(actorId);
      this.aimScareLightAtWorldPos(this.tmpHeadPos, reduced ? 2.2 : 3.6);
      this.player.setJumpscareLookTarget(this.tmpHeadPos, 18);
      this.player.stepJumpscareLook(clampedDt, false);

      const localT = this.elapsed - tSilenceEnd;
      const splitT = lungeDur * (0.09 / 0.17); // 0.44s standard inflection point
      let nextFov: number;
      if (reduced) {
        const u = THREE.MathUtils.clamp(localT / lungeDur, 0, 1);
        const s = u * u * (3 - 2 * u);
        nextFov = JumpscareDirector.BASE_FOV + (60 - JumpscareDirector.BASE_FOV) * s;
      } else if (localT <= splitT) {
        // 0.35s - 0.44s: snap narrow 68 -> 46
        const u = THREE.MathUtils.clamp(localT / Math.max(0.001, splitT), 0, 1);
        nextFov = 68 + (46 - 68) * u;
      } else {
        // 0.44s - 0.52s: slam wide 46 -> 80
        const u = THREE.MathUtils.clamp(
          (localT - splitT) / Math.max(0.001, lungeDur - splitT),
          0,
          1
        );
        nextFov = 46 + (80 - 46) * u;
      }

      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
