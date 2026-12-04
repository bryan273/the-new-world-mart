import * as THREE from 'three';

export type HandActionType = 'none' | 'pickup' | 'scan_bag' | 'bell_slam' | 'shutter_pull' | 'hand_over';

function createUniformSleeveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1d5560';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle ripstop/twill weave lines
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 128; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }

  // Crisp convenience-store cuff stripe near wrist (top of cylinder)
  ctx.fillStyle = '#e6f2f5';
  ctx.fillRect(0, 8, 128, 10);
  ctx.fillStyle = '#5ad6e6';
  ctx.fillRect(0, 18, 128, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CashierHands {
  public readonly root = new THREE.Group();
  public readonly itemGripAnchor = new THREE.Group();

  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftFingers = new THREE.Group();
  private rightFingers = new THREE.Group();
  private scannerLaserLight: THREE.PointLight;

  private holdingItem = false;
  private holdingTwoHanded = false;
  private activeAction: HandActionType = 'none';
  private actionTime = 0;
  private actionDuration = 0.45;
  private laserFlashTimer = 0;

  constructor() {
    this.root.name = 'cashier_first_person_hands';

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xc89a7b,
      roughness: 0.66,
      metalness: 0.02,
    });
    const nailMat = new THREE.MeshStandardMaterial({
      color: 0xdab49b,
      roughness: 0.42,
      metalness: 0.04,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      map: createUniformSleeveTexture(),
      roughness: 0.72,
      metalness: 0.05,
    });
    const watchMat = new THREE.MeshStandardMaterial({
      color: 0x1a2228,
      roughness: 0.35,
      metalness: 0.28,
    });

    this.leftArm = this.buildArmRig(-1, skinMat, nailMat, sleeveMat, watchMat);
    this.rightArm = this.buildArmRig(1, skinMat, nailMat, sleeveMat, watchMat);

    // Attach held-item grip anchor inside right palm so held 3D items move naturally with the hand!
    this.itemGripAnchor.position.set(-0.035, 0.05, -0.15);
    this.rightArm.add(this.itemGripAnchor);

    // Subtle red laser bounce flash when sweeping items across the barcode scanner
    this.scannerLaserLight = new THREE.PointLight(0xff2436, 0, 1.9, 1.8);
    this.scannerLaserLight.position.set(0.0, -0.22, -0.52);

    // Gentle local viewmodel fill so hands remain readable in dim stockroom without affecting store scene
    const handFill = new THREE.PointLight(0xdff4fa, 0.28, 1.15, 2.0);
    handFill.position.set(0, -0.08, -0.28);

    this.root.add(this.leftArm, this.rightArm, this.scannerLaserLight, handFill);
    this.root.traverse((obj) => {
      obj.frustumCulled = false;
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).castShadow = false;
        (obj as THREE.Mesh).receiveShadow = true;
      }
    });

    this.applyPoses(0, false, 0);
  }

  private buildArmRig(
    side: -1 | 1,
    skinMat: THREE.Material,
    nailMat: THREE.Material,
    sleeveMat: THREE.Material,
    watchMat: THREE.Material
  ): THREE.Group {
    const arm = new THREE.Group();

    // Uniform forearm sleeve extending back toward camera shoulder
    const sleeveGeo = new THREE.CylinderGeometry(0.046, 0.058, 0.34, 14);
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.set(0, -0.02, 0.19);
    arm.add(sleeve);

    // Exposed wrist
    const wristGeo = new THREE.CylinderGeometry(0.036, 0.041, 0.09, 14);
    wristGeo.rotateX(Math.PI / 2);
    const wrist = new THREE.Mesh(wristGeo, skinMat);
    wrist.position.set(0, -0.008, 0.01);
    arm.add(wrist);

    // Digital night-shift wristwatch on left wrist
    if (side === -1) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.022, 14), watchMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, -0.008, 0.018);
      const face = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.01, 0.026),
        new THREE.MeshStandardMaterial({
          color: 0x0b1c20,
          emissive: 0x28b8a0,
          emissiveIntensity: 0.65,
          roughness: 0.25,
        })
      );
      face.position.set(0.006, 0.03, 0.018);
      arm.add(band, face);
    }

    // Sculpted rounded palm
    const palmGeo = new THREE.SphereGeometry(0.046, 14, 12);
    palmGeo.scale(0.95, 0.56, 1.22);
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, -0.004, -0.062);
    arm.add(palm);

    // Opposable thumb
    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(-side * 0.038, 0.004, -0.055);
    thumbPivot.rotation.set(0.12, side * 0.48, side * 0.22);
    const thumbSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.032, 6, 10), skinMat);
    thumbSeg1.rotation.x = Math.PI / 2;
    thumbSeg1.position.z = -0.022;
    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), nailMat);
    thumbTip.position.set(0, 0.005, -0.04);
    thumbPivot.add(thumbSeg1, thumbTip);
    arm.add(thumbPivot);

    // 4 articulated fingers (curled together in fingerGroup for grip/press animations)
    const fingerGroup = new THREE.Group();
    fingerGroup.position.set(0, 0.0, -0.102);
    const lengths = [0.044, 0.05, 0.046, 0.036];
    const offsetsX = [-0.026, -0.009, 0.009, 0.025];
    for (let i = 0; i < 4; i++) {
      const fLen = lengths[i];
      const f = new THREE.Group();
      f.position.set(offsetsX[i] * side, -0.002 - Math.abs(i - 1.5) * 0.002, 0);
      const phalanx = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, fLen, 6, 10), skinMat);
      phalanx.rotation.x = Math.PI / 2;
      phalanx.position.z = -fLen * 0.52;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 8), nailMat);
      tip.position.set(0, 0.004, -fLen * 0.95);
      f.add(phalanx, tip);
      fingerGroup.add(f);
    }
    arm.add(fingerGroup);

    if (side === -1) this.leftFingers = fingerGroup;
    else this.rightFingers = fingerGroup;

    return arm;
  }

  public setHeldState(holding: boolean, twoHanded = false): void {
    if (holding && !this.holdingItem && this.activeAction === 'none') {
      this.playAction('pickup', 0.32);
    }
    this.holdingItem = holding;
    this.holdingTwoHanded = holding && twoHanded;
  }

  public triggerScanAndBag(): void {
    this.playAction('scan_bag', 0.54);
    this.laserFlashTimer = 0.24;
  }

  public triggerBellSlam(): void {
    this.playAction('bell_slam', 0.38);
  }

  public triggerShutterPull(): void {
    this.playAction('shutter_pull', 0.46);
  }

  public triggerHandOver(): void {
    this.playAction('hand_over', 0.42);
  }

  private playAction(kind: HandActionType, duration: number): void {
    this.activeAction = kind;
    this.actionTime = 0;
    this.actionDuration = duration;
  }

  public update(dt: number, bobPhase: number, moving: boolean, visible = true): void {
    this.root.visible = visible;
    if (!visible) {
      this.scannerLaserLight.intensity = 0;
      return;
    }

    if (this.laserFlashTimer > 0) {
      this.laserFlashTimer = Math.max(0, this.laserFlashTimer - dt);
      const pulse = Math.sin((this.laserFlashTimer / 0.24) * Math.PI);
      this.scannerLaserLight.intensity = pulse * 3.4;
    } else {
      this.scannerLaserLight.intensity = 0;
    }

    let u = 0;
    if (this.activeAction !== 'none') {
      this.actionTime += dt;
      u = Math.min(1, this.actionTime / this.actionDuration);
      if (this.actionTime >= this.actionDuration) {
        this.activeAction = 'none';
        u = 0;
      }
    }

    this.applyPoses(bobPhase, moving, u);
  }

  private applyPoses(bobPhase: number, moving: boolean, u: number): void {
    const swayAmp = moving ? 0.016 : 0.004;
    const swayX = Math.cos(bobPhase * 0.5) * swayAmp;
    const swayY = Math.abs(Math.sin(bobPhase)) * swayAmp;

    // Default low-profile cashier rest pose (bottom corners, 100% clear of center view & POS!)
    let lx = -0.27 + swayX;
    let ly = -0.31 - swayY;
    let lz = -0.42;
    let lrx = 0.24;
    let lry = -0.22;
    let lrz = 0.14;
    let lCurl = 0.35;

    let rx = 0.27 + swayX;
    let ry = -0.30 - swayY;
    let rz = -0.42;
    let rrx = 0.24;
    let rry = 0.22;
    let rrz = -0.14;
    let rCurl = 0.35;

    // Raised right-hand grip pose when holding a 3D store product, crate, mop, or badge
    if (this.holdingItem) {
      rx = 0.24 + swayX * 0.7;
      ry = -0.23 - swayY * 0.7;
      rz = -0.48;
      rrx = 0.42;
      rry = 0.34;
      rrz = -0.22;
      rCurl = 0.78;

      if (this.holdingTwoHanded) {
        lx = -0.22 + swayX * 0.7;
        ly = -0.24 - swayY * 0.7;
        lz = -0.48;
        lrx = 0.42;
        lry = -0.34;
        lrz = 0.22;
        lCurl = 0.78;
      }
    }

    // Procedural cashier interaction animations
    if (this.activeAction === 'pickup') {
      const dip = Math.sin(u * Math.PI);
      ry -= (1 - u) * 0.09;
      rz -= dip * 0.08;
      rrx += dip * 0.16;
    } else if (this.activeAction === 'scan_bag') {
      // Beat 1 (0..0.48): sweep across red laser scanner | Beat 2 (0.48..1): arc right into plastic bag!
      if (u < 0.48) {
        const k = Math.sin((u / 0.48) * (Math.PI / 2));
        rx = THREE.MathUtils.lerp(0.24, -0.02, k);
        ry = THREE.MathUtils.lerp(-0.23, -0.19, k);
        rz = THREE.MathUtils.lerp(-0.48, -0.54, k);
        rry = THREE.MathUtils.lerp(0.34, 0.62, k);
        rCurl = 0.82;
      } else {
        const k = (u - 0.48) / 0.52;
        const arc = Math.sin(k * Math.PI);
        rx = THREE.MathUtils.lerp(-0.02, 0.33, Math.min(1, k * 1.25));
        ry = THREE.MathUtils.lerp(-0.19, -0.29, k) + arc * 0.05;
        rz = THREE.MathUtils.lerp(-0.54, -0.46, k);
        rrx = 0.35 - arc * 0.22;
        rCurl = THREE.MathUtils.lerp(0.82, 0.25, k);
      }
      // Left hand steadies bag rim subtly
      const lSupport = Math.sin(u * Math.PI);
      lx += lSupport * 0.04;
      ly += lSupport * 0.05;
    } else if (this.activeAction === 'bell_slam') {
      // Quick raise -> decisive palm strike onto Red Reject Bell!
      const strike = u < 0.32 ? -Math.sin((u / 0.32) * (Math.PI / 2)) * 0.09 : Math.sin(((u - 0.32) / 0.68) * Math.PI) * 0.11;
      rx = 0.21;
      ry = -0.22 - strike;
      rz = -0.51 - Math.sin(u * Math.PI) * 0.07;
      rrx = 0.12 - strike * 1.4;
      rCurl = 0.12; // Open flat palm slamming bell plunger!
    } else if (this.activeAction === 'shutter_pull') {
      // Two-handed overhead grab & yank downward!
      const pull = Math.sin(u * Math.PI);
      const heightCurve = Math.cos(u * Math.PI) * 0.16;
      ly = -0.19 + heightCurve;
      ry = -0.19 + heightCurve;
      lz = -0.49 - pull * 0.06;
      rz = -0.49 - pull * 0.06;
      lrx = 0.65 - u * 0.5;
      rrx = 0.65 - u * 0.5;
      lCurl = 0.92;
      rCurl = 0.92;
    } else if (this.activeAction === 'hand_over') {
      const ext = Math.sin(u * Math.PI);
      rx = 0.18 - ext * 0.06;
      ry = -0.23 + ext * 0.04;
      rz = -0.44 - ext * 0.14;
      rrx = 0.32;
      rCurl = 0.55;
    }

    this.leftArm.position.set(lx, ly, lz);
    this.leftArm.rotation.set(lrx, lry, lrz);
    this.leftFingers.rotation.x = lCurl;

    this.rightArm.position.set(rx, ry, rz);
    this.rightArm.rotation.set(rrx, rry, rrz);
    this.rightFingers.rotation.x = rCurl;
  }
}
