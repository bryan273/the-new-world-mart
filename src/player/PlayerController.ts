import * as THREE from 'three';
import { InputFrame } from '../input/InputManager';
import { AABB } from '../world/StoreWorld';
import { CashierHands } from './CashierHands';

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

  private velX = 0;
  private velZ = 0;
  private bobPhase = 0;
  private stepAccum = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;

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

  public teleport(x: number, z: number, yaw = this.yaw, pitch = 0): void {
    this.isHiding = false;
    this.eyeHeight = this.standingEyeHeight;
    this.position.set(x, this.eyeHeight, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.syncCamera();
  }

  public setHiding(hiding: boolean, alcoveX = -5.0, alcoveZ = 3.31): void {
    if (hiding && !this.isHiding) {
      this.savedStandingPos.copy(this.position);
      this.isHiding = true;
      this.eyeHeight = 0.48;
      this.position.set(alcoveX, this.eyeHeight, alcoveZ);
      this.yaw = Math.PI; // Peer out directly through louver slats (z=3.43) onto glossy customer floor!
      this.pitch = -0.05;
      this.syncCamera();
    } else if (!hiding && this.isHiding) {
      this.isHiding = false;
      this.eyeHeight = this.standingEyeHeight;
      this.position.set(this.savedStandingPos.x, this.eyeHeight, Math.min(1.85, this.savedStandingPos.z));
      this.yaw = Math.PI;
      this.pitch = -0.05;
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

  public update(dt: number, input: InputFrame, colliders: AABB[], speedMult = 1): void {
    // Look rotation
    this.yaw -= input.lookDeltaX;
    this.pitch = Math.max(-1.32, Math.min(1.32, this.pitch - input.lookDeltaY));

    // Movement vector in camera horizontal plane
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const move = new THREE.Vector3();
    move.addScaledVector(forward, -input.moveZ);
    move.addScaledVector(right, input.moveX);

    const hasInput = !this.isHiding && move.lengthSq() > 0.0001;
    let targetVx = 0;
    let targetVz = 0;
    if (hasInput) {
      move.normalize();
      const speed = (input.sprint ? 6.5 : 4.3) * speedMult;
      targetVx = move.x * speed;
      targetVz = move.z * speed;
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

    this.hands.update(dt, this.bobPhase, moving, !this.isHiding);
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
    const bobAmp = moving ? 0.032 : 0.007;
    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    this.camera.position.set(
      this.position.x + shakeX,
      this.eyeHeight + Math.sin(this.bobPhase) * bobAmp + shakeY,
      this.position.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }
}
