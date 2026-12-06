import * as THREE from 'three';
import { InputFrame } from '../input/InputManager';
import { AABB } from '../world/StoreWorld';
import { CashierHands } from './CashierHands';

export interface JumpscareCameraOverride {
  targetWorldPos?: THREE.Vector3 | null;
  slerpSpeed?: number;
  shakeOffset?: THREE.Vector3 | null;
}

export class PlayerController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly position = new THREE.Vector3(-5.0, 1.66, 1.65);
  public yaw = Math.PI; // Math.PI looks toward +Z (Entrance, Street, Aisles)
  public pitch = -0.05;
  public readonly radius = 0.26;
  public readonly standingEyeHeight = 1.66;
  public eyeHeight = 1.66;
  public isHiding = false;
  private savedStandingPos = new THREE.Vector3(-5.0, 1.66, 1.65);

  private static readonly BASE_FOV = 68;
  private static readonly INSPECT_FOV = 48;
  private static readonly INSPECT_LEAN_DIST = 0.18;

  private cameraLocked = false;
  private inspecting = false;
  private inspectBlend = 0;
  private composure = 100;

  private jumpscareTargetPos: THREE.Vector3 | null = null;
  private readonly jumpscareTargetBuf = new THREE.Vector3();
  private jumpscareSlerpSpeed = 18;
  private readonly jumpscareShakeOffset = new THREE.Vector3();
  private hasJumpscareShake = false;
  private jumpscareSteppedThisTick = false;

  private velX = 0;
  private velZ = 0;
  private bobPhase = 0;
  private stepAccum = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private readonly tmpAimDir = new THREE.Vector3();
  private readonly tmpToScreen = new THREE.Vector3();
  private readonly tmpAimEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpMove = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private static readonly CRT_SCREEN_POS = new THREE.Vector3(-3.38, 1.28, 2.86);
  private static readonly POS_SCREEN_POS = new THREE.Vector3(-4.75, 1.22, 2.88);

  // First-person 3D cashier hands viewmodel + held item grip anchor
  public readonly hands = new CashierHands();
  public readonly holdAnchor: THREE.Group;

  public onFootstep?: () => void;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.holdAnchor = this.hands.itemGripAnchor;
    this.camera.add(this.hands.root);
    this.syncCamera();
  }

  public setCameraLocked(locked: boolean): void {
    this.cameraLocked = locked;
    if (locked) {
      this.velX = 0;
      this.velZ = 0;
      this.inspecting = false;
      this.inspectBlend = 0;
    } else {
      this.clearJumpscareCameraOverride();
    }
  }

  public isCameraLocked(): boolean {
    return this.cameraLocked;
  }

  public setInspecting(active: boolean): void {
    this.inspecting = active;
  }

  public isInspecting(): boolean {
    return this.inspecting && !this.cameraLocked && !this.isHiding;
  }

  public setHorrorState(composure: number, isHiding = this.isHiding): void {
    this.composure = composure;
    this.hands.setHorrorState(this.composure, isHiding);
  }

  public setJumpscareLookTarget(
    targetWorldPos: THREE.Vector3 | null,
    slerpSpeed = 18,
    shakeOffset?: THREE.Vector3
  ): void {
    if (targetWorldPos) {
      this.jumpscareTargetBuf.copy(targetWorldPos);
      this.jumpscareTargetPos = this.jumpscareTargetBuf;
    } else {
      this.jumpscareTargetPos = null;
    }
    this.jumpscareSlerpSpeed = slerpSpeed;
    if (shakeOffset) {
      this.jumpscareShakeOffset.copy(shakeOffset);
      this.hasJumpscareShake = true;
    } else {
      this.jumpscareShakeOffset.set(0, 0, 0);
      this.hasJumpscareShake = false;
    }
    this.syncCamera(false);
  }

  public setJumpscareCameraOverride(override: JumpscareCameraOverride | null): void {
    if (!override) {
      this.clearJumpscareCameraOverride();
      return;
    }
    this.setJumpscareLookTarget(
      override.targetWorldPos ?? null,
      override.slerpSpeed ?? 18,
      override.shakeOffset ?? undefined
    );
  }

  public clearJumpscareCameraOverride(): void {
    this.jumpscareTargetPos = null;
    this.jumpscareShakeOffset.set(0, 0, 0);
    this.hasJumpscareShake = false;
    this.jumpscareSteppedThisTick = false;
  }

  public stepJumpscareLook(dt: number, advanceHands = false): void {
    if (this.jumpscareTargetPos) {
      const dx = this.jumpscareTargetPos.x - this.position.x;
      const dy = this.jumpscareTargetPos.y - this.eyeHeight;
      const dz = this.jumpscareTargetPos.z - this.position.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz > 0.001 || Math.abs(dy) > 0.001) {
        const desiredYaw = Math.atan2(-dx, -dz);
        const desiredPitch = THREE.MathUtils.clamp(
          Math.atan2(dy, Math.max(0.001, horiz)),
          -1.32,
          1.32
        );
        const alpha = 1 - Math.exp(-this.jumpscareSlerpSpeed * dt);
        const yawDelta = Math.atan2(
          Math.sin(desiredYaw - this.yaw),
          Math.cos(desiredYaw - this.yaw)
        );
        this.yaw += yawDelta * alpha;
        this.pitch += (desiredPitch - this.pitch) * alpha;
      }
    }
    if (advanceHands) {
      this.bobPhase += dt * 1.4;
      this.hands.update(dt, this.bobPhase, false, true, false);
    }
    this.jumpscareSteppedThisTick = true;
    this.syncCamera(false);
  }

  public teleport(x: number, z: number, yaw = this.yaw, pitch = 0): void {
    this.isHiding = false;
    this.hands.setHidingPose(false);
    this.eyeHeight = this.standingEyeHeight;
    this.position.set(x, this.eyeHeight, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.velX = 0;
    this.velZ = 0;
    this.syncCamera();
  }

  public setHiding(hiding: boolean, alcoveX = -5.0, alcoveZ = 3.31): void {
    if (hiding && !this.isHiding) {
      this.savedStandingPos.copy(this.position);
      this.isHiding = true;
      this.inspecting = false;
      this.inspectBlend = 0;
      this.eyeHeight = 0.48;
      this.position.set(alcoveX, this.eyeHeight, alcoveZ);
      this.yaw = Math.PI; // Peer out directly through louver slats (z=3.43) onto glossy customer floor
      this.pitch = -0.05;
      this.hands.setHidingPose(true);
      this.syncCamera();
    } else if (!hiding && this.isHiding) {
      this.isHiding = false;
      this.eyeHeight = this.standingEyeHeight;
      this.position.set(
        this.savedStandingPos.x,
        this.eyeHeight,
        Math.min(1.85, this.savedStandingPos.z)
      );
      this.yaw = Math.PI;
      this.pitch = -0.05;
      this.hands.setHidingPose(false);
      this.syncCamera();
    }
  }

  public addCameraShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  public getForwardXZ(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  public getLookDirection(out = new THREE.Vector3()): THREE.Vector3 {
    this.tmpAimEuler.set(this.pitch, this.yaw, 0, 'YXZ');
    return out.set(0, 0, -1).applyEuler(this.tmpAimEuler).normalize();
  }

  public isLookingAtCounterScreen(): boolean {
    // Only tuck when behind/at the checkout counter facing the CRT or POS display
    if (
      this.position.x < -7.0 ||
      this.position.x > -2.4 ||
      this.position.z < 0.75 ||
      this.position.z > 2.95
    ) {
      return false;
    }
    this.tmpAimEuler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.tmpAimDir.set(0, 0, -1).applyEuler(this.tmpAimEuler).normalize();

    for (const targetPos of [PlayerController.CRT_SCREEN_POS, PlayerController.POS_SCREEN_POS]) {
      this.tmpToScreen.subVectors(targetPos, this.position);
      const dist = this.tmpToScreen.length();
      if (dist > 0.05 && dist < 2.25) {
        this.tmpToScreen.divideScalar(dist);
        // Require tight direct aim (dot > 0.962) so normal counter gaze at customer keeps hands visible!
        if (this.tmpAimDir.dot(this.tmpToScreen) > 0.962) {
          return true;
        }
      }
    }
    return false;
  }

  public update(
    dt: number,
    input: InputFrame,
    colliders: AABB[],
    speedMult = 1,
    targetIsScreen = false
  ): void {
    if (this.cameraLocked) {
      this.velX = 0;
      this.velZ = 0;
      if (!this.jumpscareSteppedThisTick && this.jumpscareTargetPos) {
        this.stepJumpscareLook(dt, false);
      }
      this.jumpscareSteppedThisTick = false;
      this.bobPhase += dt * 1.4;
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (this.shakeTime === 0) this.shakeIntensity = 0;
      }
      this.hands.update(dt, this.bobPhase, false, true, false);
      this.syncCamera(false);
      return;
    }

    this.jumpscareSteppedThisTick = false;

    // Look rotation (scaled proportionally during Close-Up [Q] / RMB zoom for steady inspection)
    const zoomLookScale = 1 - 0.3 * this.inspectBlend;
    this.yaw -= input.lookDeltaX * zoomLookScale;
    this.pitch = Math.max(-1.32, Math.min(1.32, this.pitch - input.lookDeltaY * zoomLookScale));

    // Close-Up Inspection FOV & forward lean interpolation (only update projection matrix while changing)
    const targetInspect = this.inspecting && !this.isHiding ? 1 : 0;
    if (Math.abs(targetInspect - this.inspectBlend) > 0.0005) {
      const fovLerp = 1 - Math.exp(-11 * dt);
      this.inspectBlend += (targetInspect - this.inspectBlend) * fovLerp;
      if (Math.abs(targetInspect - this.inspectBlend) < 0.001) {
        this.inspectBlend = targetInspect;
      }
      const nextFov =
        PlayerController.BASE_FOV +
        (PlayerController.INSPECT_FOV - PlayerController.BASE_FOV) * this.inspectBlend;
      if (Math.abs(this.camera.fov - nextFov) > 0.005) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    } else if (this.inspectBlend === 0 && Math.abs(this.camera.fov - PlayerController.BASE_FOV) > 0.01) {
      this.camera.fov = PlayerController.BASE_FOV;
      this.camera.updateProjectionMatrix();
    }

    // Movement vector in camera horizontal plane
    this.tmpForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this.tmpMove.set(0, 0, 0);
    this.tmpMove.addScaledVector(this.tmpForward, -input.moveZ);
    this.tmpMove.addScaledVector(this.tmpRight, input.moveX);

    const hasInput = !this.isHiding && this.tmpMove.lengthSq() > 0.0001;
    let targetVx = 0;
    let targetVz = 0;
    if (hasInput) {
      this.tmpMove.normalize();
      const inspectSlowdown = this.inspectBlend > 0.05 ? 1 - 0.35 * this.inspectBlend : 1;
      const speed = (input.sprint && this.inspectBlend < 0.2 ? 5.65 : 3.85) * speedMult * inspectSlowdown;
      targetVx = this.tmpMove.x * speed;
      targetVz = this.tmpMove.z * speed;
    }

    // Smooth exponential acceleration & deceleration for fluid FPS feel
    const damp = 1 - Math.exp(-(hasInput ? 16 : 14) * dt);
    this.velX += (targetVx - this.velX) * damp;
    this.velZ += (targetVz - this.velZ) * damp;
    if (Math.hypot(this.velX, this.velZ) < 0.02 && !hasInput) {
      this.velX = 0;
      this.velZ = 0;
    }

    const moving = !this.isHiding && Math.hypot(this.velX, this.velZ) > 0.08;
    if (moving) {
      const dx = this.velX * dt;
      const dz = this.velZ * dt;

      // Axis-separated slide collision against store AABBs
      const nextX = this.position.x + dx;
      if (!this.collides(nextX, this.position.z, colliders)) {
        this.position.x = nextX;
      } else {
        this.velX = 0;
      }
      const nextZ = this.position.z + dz;
      if (!this.collides(this.position.x, nextZ, colliders)) {
        this.position.z = nextZ;
      } else {
        this.velZ = 0;
      }

      // Clamp inside overall store footprint
      this.position.x = Math.max(-8.55, Math.min(8.55, this.position.x));
      this.position.z = Math.max(-10.4, Math.min(10.0, this.position.z));

      const bobRate = input.sprint ? 12.0 : 8.2;
      this.bobPhase += dt * bobRate;
      this.stepAccum += dt * (input.sprint ? 2.5 : 1.75);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.onFootstep?.();
      }
    } else {
      this.bobPhase += dt * 1.4; // Subtle breathing
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    const lookingAtScreen = targetIsScreen || this.isLookingAtCounterScreen();
    this.hands.update(dt, this.bobPhase, moving, true, !this.isHiding && lookingAtScreen);
    this.syncCamera(moving);
  }

  private collides(x: number, z: number, colliders: AABB[]): boolean {
    const r = this.radius;
    for (const c of colliders) {
      if (c.active === false) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private syncCamera(moving = false): void {
    const bobAmp = this.cameraLocked ? 0.002 : moving ? 0.032 : 0.007;
    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    const jsX = this.hasJumpscareShake ? this.jumpscareShakeOffset.x : 0;
    const jsY = this.hasJumpscareShake ? this.jumpscareShakeOffset.y : 0;
    const jsZ = this.hasJumpscareShake ? this.jumpscareShakeOffset.z : 0;

    const leanDist = !this.cameraLocked ? this.inspectBlend * PlayerController.INSPECT_LEAN_DIST : 0;
    const leanX = -Math.sin(this.yaw) * leanDist;
    const leanZ = -Math.cos(this.yaw) * leanDist;

    this.camera.position.set(
      this.position.x + leanX + shakeX + jsX,
      this.eyeHeight + Math.sin(this.bobPhase) * bobAmp + shakeY + jsY,
      this.position.z + leanZ + jsZ
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }
}
