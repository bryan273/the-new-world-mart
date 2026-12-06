import * as THREE from 'three';
import { getDict, getLocale, LocaleCode, RuleId, setLocale } from '../i18n';
import { settingsStore } from './Settings';
import {
  ALL_V2_ENDINGS,
  ChapterId,
  clearCheckpoint,
  createInitialSnapshot,
  EndingId,
  loadCheckpoint,
  recordShiftCleared,
  saveCheckpoint,
  setHighestUnlockedShift,
  ShiftSnapshot,
  V2EndingCode,
} from './ShiftState';
import { JumpscareDirector } from './JumpscareDirector';
import { InputManager } from '../input/InputManager';
import { Soundscape } from '../audio/Soundscape';
import { CounterPaymentKind, PickableItem, StoreInteractable, StoreWorld } from '../world/StoreWorld';
import { CursedMaskVariant, spawnProp } from '../world/PropCatalog';
import { CCTVRenderer } from '../world/CCTVRenderer';
import { PlayerController } from '../player/PlayerController';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { ActorId, ActorManager } from '../entities/ActorManager';
import { getChangeOptionsForCheckout, UIManager } from '../ui/UIManager';
import {
  buildShiftQueue,
  getShiftConfig,
  KOPDES_SHIFT_QUEUE,
  ShopperProfile,
} from '../systems/AnomalyRegistry';
import { CheckoutSession } from '../systems/CheckoutSession';

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(renderer);
  } catch {
    return false;
  }
}

interface HeldState {
  kind: 'item' | 'mop' | 'badge' | 'crate';
  item?: PickableItem;
  tempMesh?: THREE.Object3D;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: StoreWorld;
  private cctvRenderer: CCTVRenderer;
  private player: PlayerController;
  private interaction: InteractionSystem;
  private actors: ActorManager;
  private input: InputManager;
  private audio: Soundscape;
  private ui: UIManager;
  private jumpscare: JumpscareDirector;
  private checkout = new CheckoutSession();

  public state: ShiftSnapshot = createInitialSnapshot();
  private selectedShiftNumber = 1;
  private activeShiftQueue: ShopperProfile[] = [...KOPDES_SHIFT_QUEUE];
  private activeMaskObj: THREE.Group | null = null;
  private activeMaskActorId: ActorId | null = null;
  private flashlightBeam: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightEquipped = false;
  private triggeredClockEvents = new Set<string>();
  private shelfPeekActive = false;
  private shelfPeekTimer = 0;
  private windowPeekerActive = false;
  private windowPeekerTimer = 0;
  private blackoutFailTimer = 0;
  private baitSwitchTriggeredForId: string | null = null;
  private shopperWaitSec = 0;
  private breathExhaustCount = 0;
  private breathWasZero = false;
  private pendingJumpscareEnding: V2EndingCode | null = null;
  private pendingJumpscareStrikeReason: string | null = null;
  private pendingJumpscareAdvanceQueue = false;
  private debugInspectOverride = false;
  private readonly tmpCamLookDir = new THREE.Vector3();
  private held: HeldState | null = null;
  private lastTime = performance.now();
  private elapsed = 0;
  private fpsSamples: number[] = [];
  private currentFps = 60;

  // Dynamic timers & rule/monster states
  private awayFromCounterSec = 0;
  private microwaveRunning = false;
  private microwaveTimer = 0;
  private microwaveStartYaw = 0;
  private fridgeKnocking = false;
  private fridgeKnockTimer = 0;
  private fridgeGrabActive = false;
  private fridgeEscapeMashes = 0;
  private fridgeGrabTimeoutSec = 0;
  private bellRingCount = 0;
  private bellRingWindow = 0;
  private trickPhoneRinging = false;
  private activeChase: {
    entity: ActorId;
    ruleId: RuleId | 'BOSS';
    telegraphSec: number;
    remainingSec: number;
    speed: number;
    recoveryHint: string;
  } | null = null;
  private pendingTimeouts: number[] = [];
  private bossAuditStep = 0;
  private bossAuditMistakes = 0;
  private bossTeleportTimer = 0;
  private footstepSoundTimer = 0;
  private cctvRefreshAccum = 0;
  private deskCctvAccum = 0.5;
  private counterCctvCamIndex = 1;
  private lightningCooldown = 26;
  private warehouseBreathCooldown = 6;
  private scannedTotal = 0;
  private currentTarget: StoreInteractable | null = null;
  private inspectSpin = false;
  private hideBreathProgress = 0;
  private wasHoldingBreath = false;
  private heartbeatAccum = 0;
  private redGuestHideTimer = 0;
  private tutorialHideTestedInCabinet = false;
  private preferredTargetId: string | null = null;
  private openingElapsed = 0;
  private openingStartMs = 0;
  private openingDoorOpened = false;
  private openingManagerLeft = false;
  private isSoftwareGl = false;
  private wpProjVec = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 45);
    this.scene.add(this.camera);

    this.world = new StoreWorld(this.scene);
    this.cctvRenderer = new CCTVRenderer();
    this.player = new PlayerController(this.camera);
    this.interaction = new InteractionSystem();
    this.actors = new ActorManager(this.scene);
    this.input = new InputManager(canvas);
    this.audio = new Soundscape();

    // Pre-allocate guard flashlight beam on camera for zero shader-compile stutter during 02:00 AM blackout
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, -0.06, -4.5);
    this.flashlightBeam = new THREE.SpotLight(0xfff1cf, 0, 15.5, Math.PI / 4.3, 0.52, 1.25);
    this.flashlightBeam.castShadow = false;
    this.flashlightBeam.position.set(0.16, -0.14, -0.25);
    this.flashlightBeam.target = this.flashlightTarget;
    this.camera.add(this.flashlightBeam, this.flashlightTarget);

    this.actors.onSpatialFootstep = (_id, x, y, z, kind) => {
      this.audio.playSpatialFootstep({ x, y, z }, this.player.position, this.player.yaw, kind);
    };

    this.ui = new UIManager(uiRoot, {
      onStartNewShift: () => this.startNewShift(),
      onContinueShift: () => this.continueFromCheckpoint(),
      onReturnToTitle: () => this.returnToTitle(),
      onRestartCheckpoint: () => this.restartCurrentChapter(),
      onSelectShift: (shiftNum) => {
        this.selectedShiftNumber = shiftNum;
      },
      onToggleAssistMode: (enabled) => {
        this.state.assistMode = enabled;
      },
      onInteract: () => this.handleInteract(),
      onDrop: () => this.handleDrop(),
      onInspect: () => this.handleInspect(),
      onRingBell: () => this.handleServiceBell(),
      onPoliteRefusal: () => this.handlePoliteRefusal(),
      onToggleUvLight: () => this.toggleUvLight(),
      onToggleHide: () => this.toggleHideUnderCounter(),
      onToggleFullscreen: () => this.input.toggleFullscreenSafe(true),
      onToggleNightVision: () => this.toggleNightVision(),
      onCrossOutFakeRule6: () => this.handleCrossOutFakeRule6(),
      onIntroVideoStart: () => this.audio.playLocalizedVo('intro_narrator'),
      onIntroVideoStop: () => this.audio.stopLocalizedVo(),
      onGiveChange: (amt) => this.handleGiveChange(amt),
      onHandPackedBag: () => this.handleCompleteHandBag(),
      onOpenRulebook: () => this.openRulebook(),
      onOpenCctv: () => this.openCctv(),
      onSelectCctvCam: (idx) => this.renderCctvFrame(idx),
      onTerminalAction: (act) => this.handleTerminalAction(act),
      onManifestAction: (act) => this.handleManifestAction(act),
      onEscapeMash: () => this.handleEscapeMash(),
      onOverlayStateChange: (open) => this.input.setOverlayOpen(open),
      onVirtualJoystick: (x, y, sprint) => this.input.setVirtualJoystick(x, y, sprint),
      onUserGesture: () => this.audio.unlock(),
    });

    this.jumpscare = new JumpscareDirector(
      this.camera,
      this.scene,
      this.player,
      this.actors,
      {
        onDeadAir: (sec) => this.audio.triggerDeadAir(sec),
        onPreScareRiser: () => this.audio.playPreScareRiser(),
        onLayeredJumpscare: (actorId, reduced) => this.audio.playLayeredJumpscare(actorId, reduced),
        onFxChange: (fx, intensity, reduced) => this.ui.setJumpscareFx(fx, intensity, reduced),
        onHideHudAndTouch: (hidden) => this.ui.setJumpscareHudHidden(hidden),
        onResolve: (actorId, reason) => this.handleJumpscareResolved(actorId, reason),
      }
    );
    this.jumpscare.setColliders(this.world.colliders);

    this.wireInputAndSettings();
    this.registerNpcInteractables();
    this.exposeDebugApi();
    this.returnToTitle();

    requestAnimationFrame((t) => this.loop(t));
  }

  private wireInputAndSettings(): void {
    this.player.onFootstep = () => this.audio.playPlayerFootstep();
    this.input.onInteract = () => this.handleInteract();
    this.input.onDrop = () => this.handleDrop();
    this.input.onInspect = () => this.handleInspect();
    this.input.onPoliteRefusal = () => this.handlePoliteRefusal();
    this.input.onToggleUvLight = () => this.toggleUvLight();
    this.input.onToggleHide = () => this.toggleHideUnderCounter();
    this.input.onPointerLockChange = (locked) => this.ui.setPointerLocked(locked);
    this.input.onDigitKey = (idx) => {
      if (!this.ui.isModalOpen() && this.checkout.phase === 'awaiting_change' && this.checkout.activeShopper) {
        const amounts = getChangeOptionsForCheckout(this.checkout.activeShopper.expectedChange);
        if (idx >= 0 && idx < amounts.length) this.handleGiveChange(amounts[idx]);
      }
    };
    this.input.onToggleRulebook = () => {
      if (this.ui.getActiveModal() === 'rulebook') this.ui.closeModal();
      else if (!this.ui.isModalOpen()) this.openRulebook();
    };
    this.input.onToggleCctv = () => {
      if (this.ui.getActiveModal() === 'cctv') this.ui.closeModal();
      else if (!this.ui.isModalOpen()) this.openCctv(1); // Default CAM02 Counter Rear Angle!
    };
    this.input.onTogglePause = () => {
      const m = this.ui.getActiveModal();
      if (m === 'none') this.ui.openPause();
      else if (m !== 'title' && m !== 'opening' && m !== 'ending' && this.ui.isActiveChoiceCancellable()) {
        this.ui.closeModal();
      }
    };
    this.input.onAdjustSensitivity = (delta) => {
      const next = settingsStore.adjustSensitivity(delta);
      const d = getDict();
      this.ui.showSubtitle(d.speakers.system, `${d.settings.sensitivity}: ${next.toFixed(2)}x`, 1600);
    };
    this.input.onChoiceKey = (idx) => this.ui.selectChoiceIndex(idx);
    this.input.onUserGesture = () => this.audio.unlock();
    this.input.onPortraitChange = (blocked) => this.ui.setPortraitBlocked(blocked);
    this.input.onViewportChange = () => this.ui.refreshLayoutForViewport();
    this.ui.setPortraitBlocked(this.input.isPortraitBlocked());

    const applyGraphics = () => {
      const s = settingsStore.get();
      const dprCap = this.isSoftwareGl ? 1.0 : Math.min(1.5, s.dprScale);
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      this.renderer.setPixelRatio(dpr);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl && s.shadows && s.graphicsPreset === 'high';
      this.world.setRainVisible(s.rainVfx);
    };
    applyGraphics();
    settingsStore.subscribe(applyGraphics);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private registerNpcInteractables(): void {
    const ids: ActorId[] = [
      'wattan',
      'student',
      'polite',
      'delivery',
      'mother',
      'red_guest',
      'duplicate_clerk',
      'boss_manager',
    ];
    for (const id of ids) {
      this.world.registerInteractable({
        id: `npc_${id}`,
        object: this.actors.get(id).root,
        range: 3.1,
        kind: 'npc',
      });
    }
  }

  private scheduleTimeout(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.pendingTimeouts = this.pendingTimeouts.filter((t) => t !== id);
      fn();
    }, ms);
    this.pendingTimeouts.push(id);
  }

  private clearPendingTimeouts(): void {
    for (const id of this.pendingTimeouts) {
      window.clearTimeout(id);
    }
    this.pendingTimeouts = [];
  }

  private detachShopperMask(): void {
    if (this.activeMaskObj && this.activeMaskObj.parent) {
      this.activeMaskObj.parent.remove(this.activeMaskObj);
    }
    this.activeMaskObj = null;
    this.activeMaskActorId = null;
  }

  private attachShopperMask(actorId: ActorId, variant?: CursedMaskVariant): void {
    this.detachShopperMask();
    if (!variant) return;
    const inst = this.actors.get(actorId);
    const mask = this.world.spawnCursedMask(variant);
    mask.position.set(0, 0.02, 0.085);
    mask.scale.setScalar(1.0);
    if (inst.headBone) {
      inst.headBone.add(mask);
    } else {
      mask.position.set(0, 1.56, 0.11);
      inst.root.add(mask);
    }
    this.activeMaskObj = mask;
    this.activeMaskActorId = actorId;
  }

  private setFlashlightEquipped(equipped: boolean): void {
    this.flashlightEquipped = equipped;
    this.world.setBlackoutFlashlightTaken(equipped);
    this.flashlightBeam.intensity = equipped ? 6.5 : 0;
  }

  public triggerTrueJumpscare(
    actorId: ActorId,
    reason: string,
    opts?: {
      ending?: V2EndingCode;
      strikeReason?: string;
      advanceQueue?: boolean;
      skipSilence?: boolean;
    }
  ): boolean {
    if (this.jumpscare.isActive() || this.state.chapter === 'ending') return false;
    this.pendingJumpscareEnding = opts?.ending ?? null;
    this.pendingJumpscareStrikeReason = opts?.strikeReason ?? null;
    this.pendingJumpscareAdvanceQueue = Boolean(opts?.advanceQueue);
    this.player.setInspecting(false);
    this.state.inspectingCloseUp = false;
    const started = this.jumpscare.trigger(actorId, reason, {
      skipSilence: opts?.skipSilence,
    });
    if (!started) {
      this.handleJumpscareResolved(actorId, reason);
    }
    return started;
  }

  private handleJumpscareResolved(actorId: ActorId, _reason: string): void {
    const ending = this.pendingJumpscareEnding;
    const strikeReason = this.pendingJumpscareStrikeReason;
    const advanceQueue = this.pendingJumpscareAdvanceQueue;
    this.pendingJumpscareEnding = null;
    this.pendingJumpscareStrikeReason = null;
    this.pendingJumpscareAdvanceQueue = false;

    this.actors.clearOneShotHold(actorId);
    this.actors.setLoopClipOverride(actorId, null);
    this.actors.hide(actorId);

    if (ending) {
      this.triggerV2Ending(ending);
      return;
    }

    if (strikeReason) {
      this.addStrike(strikeReason, true);
      if (this.state.chapter === 'ending') return;
    }

    this.player.teleport(-5.0, 1.65, Math.PI, -0.05);
    if (advanceQueue && this.state.chapter === 'kopdes_queue') {
      this.scheduleTimeout(() => {
        if (this.state.chapter === 'kopdes_queue') this.spawnNextQueueShopper();
      }, 450);
    }
  }

  private clearTransientThreatState(): void {
    this.clearPendingTimeouts();
    if (this.jumpscare?.isActive()) {
      this.jumpscare.cancel();
    }
    this.pendingJumpscareEnding = null;
    this.pendingJumpscareStrikeReason = null;
    this.pendingJumpscareAdvanceQueue = false;
    this.detachShopperMask();
    if (this.activeChase) {
      this.actors.setTelegraphing(this.activeChase.entity, false);
      this.activeChase = null;
    }
    this.shelfPeekActive = false;
    this.shelfPeekTimer = 0;
    this.windowPeekerActive = false;
    this.windowPeekerTimer = 0;
    this.blackoutFailTimer = 0;
    this.shopperWaitSec = 0;
    this.awayFromCounterSec = 0;
    this.fridgeGrabActive = false;
    this.fridgeKnocking = false;
    this.fridgeKnockTimer = 0;
    this.fridgeGrabTimeoutSec = 0;
    this.microwaveRunning = false;
    this.microwaveTimer = 0;
    this.trickPhoneRinging = false;
    this.player.setInspecting(false);
    this.state.inspectingCloseUp = false;
    this.audio.setProximityHeartbeat(null);
    this.audio.setMicrowaveRunning(false);
    this.audio.setRadioStatic(false);
    this.world.setMicrowaveActive(false);
    this.world.setRadioActive(false);
    this.world.setFridgeTremble(0, false);
    this.world.setFridgeOpen(false);
    this.world.setCounterWetClumpVisible(false);
    this.ui.setEscapeMashVisible(false);
    this.ui.setJumpscareFx('none', 0, false);
    this.ui.setJumpscareHudHidden(false);
    if (this.state.playerHiding) {
      this.state.playerHiding = false;
      this.player.setHiding(false);
    }
  }

  public returnToTitle(): void {
    this.state.chapter = 'title';
    this.checkout.clear();
    this.clearTransientThreatState();
    this.setFlashlightEquipped(false);
    this.world.setMidShiftBlackout(false);
    this.actors.hideAll();
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.world.setLockdownMode(false, false);
    this.world.setFrontDoorOpen(false);
    this.ui.setAlert(null);
    this.ui.showTitle(loadCheckpoint() !== null);
  }

  public startNewShift(): void {
    this.audio.unlock();
    this.input.requestFullscreenSafe(false);
    this.input.tryLockLandscape();
    clearCheckpoint();
    this.selectedShiftNumber = this.ui.getSelectedShift();
    const cfg = getShiftConfig(this.selectedShiftNumber);
    this.state = createInitialSnapshot();
    this.state.shiftNumber = cfg.shiftNumber;
    this.state.maxStrikes = cfg.maxStrikes;
    this.state.assistMode = this.ui.isAssistModeEnabled();
    this.activeShiftQueue = buildShiftQueue(cfg.shiftNumber);
    this.triggeredClockEvents.clear();
    this.baitSwitchTriggeredForId = null;
    this.breathExhaustCount = 0;
    this.breathWasZero = false;
    this.resetWorldObjects();
    this.state.chapter = 'opening';
    this.openingElapsed = 0;
    this.openingStartMs = performance.now();
    this.openingDoorOpened = false;
    this.openingManagerLeft = false;
    this.world.setFrontDoorOpen(false);
    // Outgoing Shift Supervisor (Astra V5 MakeHuman CC0 in Penguin Mart vest) awaits Lin Mo behind the counter
    this.actors.spawnAt('duplicate_clerk', -4.35, 0, 1.98, 0);
    this.actors.setCarryingBasket('duplicate_clerk', false);
    this.actors.setHeadTwist('duplicate_clerk', 0);
    this.actors.setTalking('duplicate_clerk', true);
    this.camera.position.set(0, 1.66, 15.6);
    this.camera.lookAt(0, 1.55, 10.2);

    this.ui.showOpeningCinematic(() => {
      this.actors.hide('duplicate_clerk');
      this.world.setFrontDoorOpen(false);
      if (this.state.shiftNumber >= 2) {
        this.state.clockedIn = true;
        this.state.readRulebook = true;
        this.state.rulesPinned = true;
        this.state.registerOn = true;
        this.state.scannedPractice = true;
        this.state.checkedCctv = true;
        this.state.testedUv = true;
        this.state.testedHide = true;
        this.world.setRegisterPowered(true);
        this.world.updateRegisterDisplay('$0.00', `SHIFT ${this.state.shiftNumber}`);
        this.player.teleport(-5.0, 1.65, Math.PI, -0.05);
        this.enterChapter('kopdes_queue');
      } else {
        this.enterChapter('tutorial');
      }
      this.audio.playLocalizedVo('phone_briefing');
      const d = getDict();
      this.ui.showSubtitle(d.speakers.mrVale, d.opening.phoneAutoMessage, 6500);
    });
  }

  public continueFromCheckpoint(): void {
    this.audio.unlock();
    this.input.requestFullscreenSafe(true);
    this.input.tryLockLandscape();
    const saved = loadCheckpoint();
    if (!saved) {
      this.startNewShift();
      return;
    }
    this.state = saved;
    this.selectedShiftNumber = saved.shiftNumber || 1;
    this.activeShiftQueue = buildShiftQueue(this.selectedShiftNumber);
    this.triggeredClockEvents.clear();
    this.resetWorldObjects();
    this.ui.closeModal();
    this.ui.setHudVisible(true);
    this.enterChapter(this.state.chapter);
  }

  public restartCurrentChapter(): void {
    const ch = this.state.chapter;
    this.clearTransientThreatState();
    this.ui.setAlert(null);
    this.enterChapter(ch === 'title' || ch === 'ending' ? 'tutorial' : ch);
  }

  private resetWorldObjects(): void {
    this.handleDrop();
    this.checkout.clear();
    for (const item of this.world.items.values()) {
      item.held = false;
      item.scanned = false;
      item.price = 5;
      item.mesh.position.copy(item.homePos);
      item.mesh.rotation.set(0, 0, 0);
      item.mesh.visible = true;
      this.scene.add(item.mesh);
    }
    this.setFlashlightEquipped(false);
    this.world.setMidShiftBlackout(false);
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.world.setCounterWetClumpVisible(false);
    this.world.syncShelfStockVisuals(this.state.shelfStock);
    this.world.flipMaintenancePlacard(false);
    this.world.setUvCashHighlight(false, false);
    this.player.hands.setUvLight(false);
    this.world.setFlyingAnomaly(false);
    this.world.setRadioActive(false);
    this.world.setFrontDoorLocked(false);
    this.world.setFrontDoorOpen(false);
    this.world.setRegisterPowered(false);
    this.world.updateRegisterDisplay('$0.00', 'OFFLINE');
    this.world.setMicrowaveActive(false);
    this.world.updateMicrowaveDisplay('00:00');
    this.world.setStockLight(true);
    this.world.setStaffDoorLocked(false);
    this.world.setAisleGateClosed(false);
    this.world.setFridgeOpen(false);
    this.world.setFridgeTremble(0, false);
    this.world.footprintsGroup.visible = false;
    this.world.reflectionGhost.visible = false;
    this.world.setLockdownMode(false, false);
    this.scannedTotal = 0;
  }

  private placeItemOnCounter(itemId: string, x: number, z: number): void {
    const item = this.world.items.get(itemId);
    if (!item) return;
    if (item.held && this.held?.item?.id === itemId) {
      this.player.holdAnchor.remove(item.mesh);
      this.held = null;
    }
    item.held = false;
    item.scanned = false;
    item.mesh.visible = true;
    item.mesh.scale.set(1, 1, 1);
    item.mesh.position.set(x, 1.03, z);
    item.mesh.rotation.set(0, 0, 0);
    this.scene.add(item.mesh);
  }

  // =========================================================================
  // KOPDES V2 QUEUE DIRECTOR + LEGACY CHAPTER COMPATIBILITY
  // =========================================================================
  public enterChapter(chapter: ChapterId): void {
    this.state.chapter = chapter;
    this.clearTransientThreatState();
    this.checkout.clear();
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.ui.setAlert(null);
    this.actors.hideAll();
    this.world.setLockdownMode(false, false);
    this.world.setFrontDoorLocked(this.state.frontDoorLocked);
    this.world.setRegisterPowered(this.state.registerOn);
    this.world.syncShelfStockVisuals(this.state.shelfStock);
    saveCheckpoint(this.state);

    const d = getDict();

    switch (chapter) {
      case 'tutorial':
        this.state.shiftMinutes = 0;
        this.tutorialHideTestedInCabinet = false;
        this.deskCctvAccum = 99;
        this.player.teleport(-5.0, 1.65, Math.PI, -0.05);
        // Place 1 practice milk bread right on the rotated counter for Step 3 onboarding
        this.placeItemOnCounter('item_bread', -5.65, 3.05);
        break;

      case 'kopdes_queue':
        this.deskCctvAccum = 99;
        this.spawnNextQueueShopper();
        break;

      // Direct chapter jumps map into the exact matching Kopdes queue shopper!
      case 'shift_wattan':
        this.state.queueIndex = 0;
        this.state.chapter = 'kopdes_queue';
        this.spawnNextQueueShopper();
        break;
      case 'shift_student':
        this.state.queueIndex = 1;
        this.state.chapter = 'kopdes_queue';
        this.spawnNextQueueShopper();
        break;
      case 'shift_delivery':
        this.state.queueIndex = 2;
        this.state.chapter = 'kopdes_queue';
        this.spawnNextQueueShopper();
        break;
      case 'shift_polite':
        this.state.queueIndex = 3;
        this.state.chapter = 'kopdes_queue';
        this.spawnNextQueueShopper();
        break;
      case 'shift_mother':
        this.state.queueIndex = 4;
        this.state.chapter = 'kopdes_queue';
        this.spawnNextQueueShopper();
        break;

      case 'shift_chime': {
        this.state.shiftMinutes = 180; // 03:00 AM Witching Hour!
        this.actors.spawnAt('outside', 0, 0, 11.8, Math.PI);
        this.state.rulePhases.R08 = 'warning';
        this.audio.playDoorChime();
        this.scheduleTimeout(() => this.audio.playDoorChime(), 450);
        this.scheduleTimeout(() => this.audio.playDoorChime(), 900);
        this.ui.setAlert(d.v2.alerts.witchingHour3Am);
        this.ui.showSubtitle(d.speakers.outsideCustomer, d.customers.outsideCustomer.trapLines[0], 6000);
        break;
      }

      case 'shift_final_call': {
        this.state.shiftMinutes = 335;
        this.audio.playPhoneRing();
        this.audio.playVoiceCadence('vale_warning');
        this.ui.showSubtitle(d.speakers.mrVale, d.branches.branchE.situation, 6000);
        break;
      }

      case 'boss_audit': {
        this.state.shiftMinutes = 350;
        this.bossAuditStep = 0;
        this.bossAuditMistakes = 0;
        this.world.setFrontDoorLocked(true);
        this.state.frontDoorLocked = true;
        this.world.setLockdownMode(true, true);
        this.actors.spawnAt('boss_manager', -5.0, 0, 4.15, Math.PI);
        this.player.teleport(-5.0, 1.65, Math.PI, 0);
        this.audio.playVoiceCadence('boss');
        this.ui.showSubtitle(d.speakers.storeManager, d.boss.introLines[0], 5500);
        this.ui.setAlert(d.boss.phase1.instructions);
        this.scheduleTimeout(() => {
          if (this.state.chapter === 'boss_audit') this.openBossAuditModal();
        }, 900);
        break;
      }

      case 'boss_lockdown': {
        this.state.shiftMinutes = 355;
        this.state.breakerTripped = true;
        this.state.exitAuthPrinted = false;
        this.world.setFrontDoorLocked(true);
        this.world.setLockdownMode(true, true);
        this.actors.spawnAt('boss_manager', 0, 0, 8.8, Math.PI);
        this.bossTeleportTimer = 4.5;
        this.audio.playBlackoutDrone();
        this.audio.playVoiceCadence('boss');
        this.ui.setAlert(d.boss.phase2.breakerObjective);
        break;
      }

      case 'boss_final_customer': {
        this.state.shiftMinutes = 359;
        this.world.setLockdownMode(true, false);
        this.actors.spawnAt('boss_manager', -5.0, 0, 4.15, Math.PI);
        this.player.teleport(-5.0, 1.65, Math.PI, 0);
        this.audio.playVoiceCadence('boss');
        this.ui.showSubtitle(d.speakers.storeManager, d.boss.phase3.dualVoiceLines[0], 6000);
        this.ui.setAlert(d.boss.phase3.instructions);
        this.scheduleTimeout(() => {
          if (this.state.chapter === 'boss_final_customer') this.openBossFinalModal();
        }, 900);
        break;
      }

      case 'ending':
        break;
    }
  }

  private getShopperPaymentKind(profile: ShopperProfile | null | undefined): CounterPaymentKind {
    if (!profile) return 'none';
    if (profile.tell === 'blood_leaf_money') return 'blood_leaf';
    if (profile.tell === 'leaf_money' || profile.tell === 'back_head_twist') return 'leaf';
    return 'cash';
  }

  private isShopperLeafPayment(profile: ShopperProfile | null | undefined): boolean {
    if (!profile) return false;
    return (
      profile.tell === 'leaf_money' ||
      profile.tell === 'blood_leaf_money' ||
      profile.tell === 'back_head_twist'
    );
  }

  public triggerClockHorrorEvent(
    eventId: '01:00_shelf_peek' | '02:00_blackout' | '02:30_window_slam' | '03:00_bait_switch' | '04:30_sabotage'
  ): void {
    const d = getDict();
    this.triggeredClockEvents.add(eventId);

    if (eventId === '01:00_shelf_peek') {
      // 01:00 AM - Shelf Peek around Gondola endcap (Aisle 2)
      this.shelfPeekActive = true;
      this.shelfPeekTimer = 9.0;
      this.actors.spawnAt('watcher', 2.42, 0, 3.35, -Math.PI * 0.65);
      this.actors.setLoopClipOverride('watcher', 'window_peek');
      this.audio.playShelfCreak({ x: 2.42, z: 3.35 }, this.player.position, this.player.yaw);
    } else if (eventId === '02:00_blackout') {
      // 02:00 AM - Mid-Shift Blackout & Fuse Breaker in Security Nook
      this.state.blackoutActive = true;
      this.state.breakerTripped = true;
      this.blackoutFailTimer = 50.0;
      this.world.setMidShiftBlackout(true);
      this.audio.playPowerDown();
      this.ui.setAlert(d.v5.blackoutAlert);
      if (!this.activeChase) {
        this.actors.spawnAt('watcher', 2.1, 0, -4.6, 0);
        this.actors.setUncannyBehavior('watcher', 'hover_glide');
      }
    } else if (eventId === '02:30_window_slam') {
      // 02:30 AM - Storefront Window Glass Slam / Peeker
      this.windowPeekerActive = true;
      this.windowPeekerTimer = 5.6;
      this.actors.spawnAt('outside', -3.85, 0, 12.08, Math.PI);
      this.actors.setLoopClipOverride('outside', 'window_peek');
      this.audio.playGlassSlam({ x: -3.85, z: 12.08 }, this.player.position, this.player.yaw);
      this.player.addCameraShake(settingsStore.get().reducedIntensity ? 0.015 : 0.048, 0.42);
    } else if (eventId === '03:00_bait_switch') {
      // 03:00 AM - Mid-Checkout Bait-Switch Phase Shift
      const active = this.checkout.activeShopper;
      if (active) {
        this.baitSwitchTriggeredForId = active.id;
        active.isAnomaly = true;
        if (active.tell === 'none' || active.tell === 'bait_switch_3am') {
          active.tell = 'blood_leaf_money';
        }
        this.attachShopperMask(active.actorId, 'wide_smile');
        this.actors.setUncannyBehavior(active.actorId, 'neck_twitch');
        this.actors.playOneShotClip(active.actorId, 'neck_twitch', false);
        this.world.setCounterPaymentVisual('blood_leaf');
        this.world.setCounterWetClumpVisible(true);
      }
      this.world.reflectionGhost.visible = true;
      this.audio.playWhisperBehindEar(2);
      this.audio.playCustomerBark('anomaly_lure_2');
      this.player.addCameraShake(settingsStore.get().reducedIntensity ? 0.015 : 0.04, 0.35);
    } else if (eventId === '04:30_sabotage') {
      // 04:30 AM - Doppelganger Phone & Radio Sabotage
      this.trickPhoneRinging = true;
      this.state.radioPlaying = true;
      this.state.rulesScrambledUntil = Date.now() + 28000;
      this.world.setRadioActive(true);
      this.audio.setRadioStatic(true);
      this.audio.playPhoneRing();
      this.audio.playWhisperBehindEar(1);
      this.ui.setAlert(d.v2.alerts.radioAnomaly);
    }
  }

  private checkScheduledClockEvents(prevMin: number, nextMin: number): void {
    const cfg = getShiftConfig(this.state.shiftNumber || 1);
    if (
      cfg.shelfPeekEnabled &&
      !this.triggeredClockEvents.has('01:00_shelf_peek') &&
      prevMin < 60 &&
      nextMin >= 60
    ) {
      this.triggerClockHorrorEvent('01:00_shelf_peek');
    }
    if (
      cfg.mandatoryBlackoutMinute !== null &&
      !this.triggeredClockEvents.has('02:00_blackout') &&
      prevMin < cfg.mandatoryBlackoutMinute &&
      nextMin >= cfg.mandatoryBlackoutMinute
    ) {
      this.triggerClockHorrorEvent('02:00_blackout');
    }
    if (
      cfg.windowSlamEnabled &&
      !this.triggeredClockEvents.has('02:30_window_slam') &&
      prevMin < 150 &&
      nextMin >= 150
    ) {
      this.triggerClockHorrorEvent('02:30_window_slam');
    }
    if (
      cfg.phoneRadioSabotageMinute !== null &&
      !this.triggeredClockEvents.has('04:30_sabotage') &&
      prevMin < cfg.phoneRadioSabotageMinute &&
      nextMin >= cfg.phoneRadioSabotageMinute
    ) {
      this.triggerClockHorrorEvent('04:30_sabotage');
    }
  }

  public spawnNextQueueShopper(): void {
    const d = getDict();
    const queue = this.activeShiftQueue.length > 0 ? this.activeShiftQueue : KOPDES_SHIFT_QUEUE;
    const shiftCfg = getShiftConfig(this.state.shiftNumber || 1);

    if (this.state.queueIndex >= queue.length) {
      // Completed full shift queue -> Boss Final Confrontation on Shift 1/5/10 or Direct Shift Clear!
      if (this.state.shiftNumber === 1 || shiftCfg.bossFinalAudit) {
        this.enterChapter('boss_audit');
      } else {
        this.completeShiftClearEnding(false);
      }
      return;
    }

    const baseProfile = queue[this.state.queueIndex];
    const profile: ShopperProfile = {
      ...baseProfile,
      items: [...baseProfile.items],
      itemPrices: baseProfile.itemPrices ? [...baseProfile.itemPrices] : undefined,
    };
    const prevMin = this.state.shiftMinutes;
    this.state.shiftMinutes = profile.shiftMinute;
    this.shopperWaitSec = 0;
    this.scannedTotal = 0;
    this.detachShopperMask();
    this.checkout.startBrowsing(profile);
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.world.setCounterWetClumpVisible(false);
    this.actors.hideAll();

    // Check clock-based horror events & accompanying Kopdes environmental disturbance
    this.checkScheduledClockEvents(prevMin, profile.shiftMinute);
    this.triggerEnvironmentalEvent(profile.triggersEnvEvent);

    // Shopper approaches from rainy exterior sidewalk (z=14.2), enters automatic sliding doors, browses, then stops at (-5.0, 4.15)
    this.world.flipMaintenancePlacard(false);
    this.state.composure = 100;
    this.redGuestHideTimer = 0;
    this.hideBreathProgress = 0;
    this.actors.spawnAt(profile.actorId, -3.2, 0, 14.2, Math.PI * 0.82);
    this.actors.setUncannyBehavior(profile.actorId, profile.uncannyBehavior ?? 'none');
    if (profile.maskVariant && profile.tell !== 'bait_switch_3am') {
      this.attachShopperMask(profile.actorId, profile.maskVariant);
    }

    this.scheduleTimeout(() => {
      this.world.setFrontDoorOpen(true);
      this.audio.playDoorChime();
    }, 1450);
    if (profile.companionActorId) {
      this.actors.spawnAt(profile.companionActorId, -2.5, 0, 14.6, Math.PI * 0.82);
      this.actors.walkPath(profile.companionActorId, [
        [0.45, 11.5],
        [0.4, 7.2],
        [-1.2, 5.2],
        [-4.2, 4.25],
      ], 1.75);
    }

    this.actors.walkPath(
      profile.actorId,
      [
        [0, 11.3],
        [0, 7.4],
        profile.browseWaypoint,
        [-1.6, 5.2],
        [-5.0, 4.15],
      ],
      1.85,
      () => {
        this.world.setFrontDoorOpen(false);
        this.actors.facePoint(profile.actorId, -5.0, 1.65); // Face -Z across counter directly at player (-5.0, 1.65)

        // Deplete 1 shelf stock unit from visited aisle
        const curStock = this.state.shelfStock[profile.aisleVisit] ?? 4;
        this.state.shelfStock[profile.aisleVisit] = Math.max(0, curStock - 1);
        this.world.syncShelfStockVisuals(this.state.shelfStock);
        if (this.state.shelfStock[profile.aisleVisit] <= 1) {
          this.ui.setAlert(d.v2.alerts.shelfLow);
        }

        // Place basket, physical 3D items, wet clump (if cursed), and cash/leaf/blood-leaf onto counter!
        this.checkout.arriveAtCounter();
        const payKind = this.getShopperPaymentKind(profile);
        const isLeaf = this.isShopperLeafPayment(profile);
        this.world.setCounterOrderVisuals(true, payKind, 0);
        this.world.setCounterWetClumpVisible(
          Boolean(profile.hasWetClump || profile.tell === 'wet_clump')
        );
        this.world.setUvCashHighlight(this.state.uvLightOn, isLeaf);
        profile.items.forEach((itemId, idx) => {
          const it = this.world.items.get(itemId);
          if (it) {
            it.price = profile.itemPrices?.[idx] ?? 5;
          }
          this.placeItemOnCounter(itemId, -5.58 + idx * 0.28, 3.16);
        });
        this.world.updateRegisterDisplay('$0.00', `${profile.items.length} ITEMS`);

        if (profile.tell === 'wet_clump' || profile.hasWetClump) {
          this.ui.setAlert(d.v5.wetClumpAlert);
        }
        if (profile.tell === 'back_head_twist') {
          this.actors.setHeadTwist('duplicate_clerk', 0.25);
          this.actors.setUncannyBehavior('duplicate_clerk', 'head_snap_180');
        }
        if (profile.tell === 'full_name_lure') {
          // Red Guest calls clerk's full name under crimson lights -> Hide immediately!
          this.world.setLockdownMode(false, true);
          this.redGuestHideTimer = shiftCfg.reactionWindowSec ? Math.max(7.0, shiftCfg.reactionWindowSec) : 10.5;
          this.ui.setAlert(`${d.v4.hideCabinetBtn} + ${d.v4.holdBreathHint}`);
        }

        const shopperInfo = d.v2.shoppers[profile.shopperKey];
        if (profile.isAnomaly && profile.tell !== 'bait_switch_3am') {
          this.audio.playCustomerBark(
            profile.tell === 'full_name_lure' || profile.tell === 'back_head_twist'
              ? 'anomaly_lure_2'
              : 'anomaly_lure_1'
          );
        } else {
          this.audio.playCustomerBark(
            profile.actorId === 'mother' || profile.actorId === 'polite' ? 'human_f' : 'human_m'
          );
        }
        this.ui.showSubtitle(shopperInfo.name, shopperInfo.line, 6000);
      }
    );
  }

  private triggerEnvironmentalEvent(
    ev?: 'flying_goods' | 'wet_footprints' | 'cursed_radio' | 'post_2am_phone' | 'witching_3am'
  ): void {
    if (!ev) return;
    const d = getDict();
    if (ev === 'flying_goods') {
      this.state.flyingAnomalyActive = true;
      this.world.setFlyingAnomaly(true);
      this.ui.setAlert(d.v2.alerts.flyingAnomaly);
    } else if (ev === 'wet_footprints') {
      this.world.footprintsGroup.visible = true;
      this.state.rulePhases.R07 = 'warning';
      this.fridgeKnocking = true;
      this.fridgeKnockTimer = 14;
      this.world.setFridgeTremble(1, true);
      this.audio.playSpatialKnock({ x: 7.7, y: 1.3, z: -1.1 }, 3);
      this.state.rulePhases.R06 = 'warning';
    } else if (ev === 'cursed_radio') {
      this.state.radioPlaying = true;
      this.world.setRadioActive(true);
      this.audio.setRadioStatic(true);
      this.ui.setAlert(d.v2.alerts.radioAnomaly);
    } else if (ev === 'post_2am_phone') {
      this.trickPhoneRinging = true;
      this.state.fakeRule6Active = true;
      this.audio.playPhoneRing();
      this.audio.playLocalizedVo('phone_2am_trap');
      this.ui.setAlert(d.v2.alerts.phoneAfter2Am);
    } else if (ev === 'witching_3am') {
      this.state.shiftMinutes = 180; // 03:00 AM!
      this.world.reflectionGhost.visible = true;
      this.audio.playBlackoutDrone();
      this.audio.playDoorChime();
      this.audio.playLocalizedVo('pa_3am_warning');
      this.ui.setAlert(d.v2.alerts.witchingHour3Am);
    }
  }

  // =========================================================================
  // V4.0 RULES-HORROR DECISIONS: [V] UV LIGHT, [R] POLITE REFUSAL, [H] HIDE
  // =========================================================================
  private walkShopperOutAndAdvance(
    actorId: ActorId,
    companionActorId?: ActorId,
    resetPlacard = false
  ): void {
    const exitPath: Array<[number, number]> = [
      [-2.1, 5.8],
      [0.0, 9.3],
      [0.0, 11.6],
      [3.8, 14.6],
    ];
    this.scheduleTimeout(() => {
      this.world.setFrontDoorOpen(true);
      this.audio.playDoorChime();
    }, 2400);

    if (companionActorId) {
      this.actors.walkPath(
        companionActorId,
        [
          [-1.5, 6.0],
          [0.45, 9.5],
          [0.45, 11.8],
          [4.3, 14.9],
        ],
        2.05,
        () => {
          this.actors.hide(companionActorId);
        }
      );
    }

    this.actors.walkPath(actorId, exitPath, 2.05, () => {
      this.actors.hide(actorId);
      this.world.setFrontDoorOpen(false);
      if (resetPlacard) this.world.flipMaintenancePlacard(false);
      if (this.state.chapter === 'kopdes_queue') {
        this.scheduleTimeout(() => {
          if (this.state.chapter === 'kopdes_queue') this.spawnNextQueueShopper();
        }, 650);
      }
    });
  }

  private walkShopperOutWithReaction(
    actorId: ActorId,
    companionActorId: ActorId | undefined,
    reaction: 'calm_hiss' | 'window_stare' | 'glass_slam_return',
    resetPlacard = false
  ): void {
    if (reaction === 'calm_hiss') {
      this.walkShopperOutAndAdvance(actorId, companionActorId, resetPlacard);
      return;
    }

    const windowPath: Array<[number, number]> = [
      [-2.1, 5.8],
      [0.0, 9.3],
      [0.0, 11.6],
      [-2.8, 12.15],
    ];
    this.scheduleTimeout(() => {
      this.world.setFrontDoorOpen(true);
      this.audio.playDoorChime();
    }, 2200);

    if (companionActorId) {
      this.actors.walkPath(
        companionActorId,
        [
          [-1.5, 6.0],
          [0.45, 9.5],
          [0.45, 11.8],
          [4.3, 14.9],
        ],
        2.05,
        () => this.actors.hide(companionActorId)
      );
    }

    this.actors.startTurnAndWalkPath(actorId, windowPath, 2.1, () => {
      this.world.setFrontDoorOpen(false);
      this.actors.facePoint(actorId, -5.0, 1.65);
      this.actors.setLoopClipOverride(actorId, 'window_peek');
      if (reaction === 'glass_slam_return') {
        this.audio.playGlassSlam({ x: -2.8, z: 12.15 }, this.player.position, this.player.yaw);
        this.player.addCameraShake(settingsStore.get().reducedIntensity ? 0.015 : 0.045, 0.38);
      }
      this.scheduleTimeout(() => {
        this.actors.setLoopClipOverride(actorId, null);
        this.actors.hide(actorId);
        if (resetPlacard) this.world.flipMaintenancePlacard(false);
        if (this.state.chapter === 'kopdes_queue') {
          this.spawnNextQueueShopper();
        }
      }, 2800);
    });
  }

  public handlePoliteRefusal(): void {
    if (this.ui.isModalOpen() || this.input.isPortraitBlocked() || this.jumpscare.isActive()) return;
    const d = getDict();
    const shiftCfg = getShiftConfig(this.state.shiftNumber || 1);
    this.player.hands.triggerPoliteBow();
    this.world.flipMaintenancePlacard(true);
    this.audio.playLocalizedVo('polite_excuse');
    this.ui.showSubtitle(d.speakers.player, d.v4.politeExcuseLine, 4200);

    const shopper = this.checkout.activeShopper;
    if (!shopper) {
      this.scheduleTimeout(() => this.world.flipMaintenancePlacard(false), 1800);
      return;
    }

    const departingActor = shopper.actorId;
    const departingCompanion = shopper.companionActorId;
    const reaction = shopper.kickOutReaction ?? 'calm_hiss';
    this.detachShopperMask();
    this.actors.setUncannyBehavior(departingActor, 'none');
    this.clearCounterItems(shopper);
    this.checkout.clear();
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.world.setCounterWetClumpVisible(false);
    this.world.setUvCashHighlight(false, false);
    this.world.setLockdownMode(false, false);
    this.redGuestHideTimer = 0;

    if (shopper.tell === 'nv_invisible') {
      // q2_nv_student pays real cash -> MUST serve calmly, refusing gives +1 Strike!
      this.audio.playKickOutReaction(false);
      this.addStrike(d.v4.nvRefusedStrike);
      if (this.state.chapter === 'ending' || this.jumpscare.isActive()) return;
    } else if (shopper.tell === 'full_name_lure') {
      // Red Guest requires hiding in Louver Cabinet, not talking -> Forbidden Name Jumpscare!
      this.state.queueIndex += 1;
      this.triggerTrueJumpscare('red_guest', 'red_guest_spoken', {
        ending: this.state.shiftNumber >= 2 ? 'E17' : undefined,
        strikeReason: d.v2.alerts.strikeAnomaly,
        advanceQueue: true,
      });
      return;
    } else if (shopper.isAnomaly) {
      // Correct Kick Out on an anomaly! Escalated hiss / window stare / glass slam!
      this.state.consecutiveHumanKicks = 0;
      this.audio.playKickOutReaction(true);
      const reward = Math.round(15 * shiftCfg.wageMultiplier);
      this.state.anomaliesRejected += 1;
      this.state.wagesEarned += reward;
      this.state.evidence += 1;
      this.world.updateRegisterDisplay(`+$${reward}.00`, 'MAINTENANCE');
      this.ui.setAlert(null);
      this.scheduleTimeout(() => {
        this.ui.showSubtitle(d.speakers.system, d.v4.politeRefusalSuccess, 4200);
      }, 900);
      this.state.queueIndex += 1;
      this.walkShopperOutWithReaction(departingActor, departingCompanion, reaction, true);
      return;
    } else {
      // Wrong: kicked out an innocent human customer -> angry vocal protest + Strike!
      this.state.consecutiveHumanKicks += 1;
      this.audio.playKickOutReaction(false);
      if (this.state.shiftNumber >= 2 && this.state.consecutiveHumanKicks >= 3) {
        this.triggerV2Ending('E14'); // Viral CCTV Staff Leak!
        return;
      }
      this.addStrike(d.v4.politeRefusalWrongHuman);
      if (this.state.chapter === 'ending' || this.jumpscare.isActive()) return;
    }

    this.state.queueIndex += 1;
    this.walkShopperOutAndAdvance(departingActor, departingCompanion, true);
  }

  public handleRejectBell(): void {
    this.handlePoliteRefusal();
  }

  public toggleUvLight(): void {
    if (this.ui.isModalOpen() || this.input.isPortraitBlocked() || this.jumpscare.isActive()) return;
    this.state.uvLightOn = !this.state.uvLightOn;
    this.player.hands.setUvLight(this.state.uvLightOn);
    this.audio.playSwitchClick();

    const shopper = this.checkout.activeShopper;
    const isLeaf = this.isShopperLeafPayment(shopper);
    this.world.setUvCashHighlight(this.state.uvLightOn, isLeaf);

    if (this.state.uvLightOn && this.state.chapter === 'tutorial' && !this.state.testedUv) {
      this.state.testedUv = true;
      this.checkTutorialProgress();
    }
  }

  private handleCrossOutFakeRule6(): void {
    if (!this.state.fakeRule6Active || this.state.fakeRule6Crossed || !this.state.uvLightOn) return;
    this.state.fakeRule6Crossed = true;
    this.state.evidence += 1;
    this.audio.playSwitchClick();
    this.ui.setAlert(null);
    this.ui.showSubtitle(getDict().speakers.system, getDict().v4.fakeRule6Crossed, 4200);
  }

  private handleGiveChange(amount: number): void {
    const shopper = this.checkout.activeShopper;
    if (!shopper) return;
    const d = getDict();

    // If they paid with cursed Leaf / Blood-Leaf Money and player still accepted it into cash drawer
    if (this.isShopperLeafPayment(shopper)) {
      this.state.handsDirty = true;
      this.state.leafMoneyKept += 1;
    }

    const res = this.checkout.selectChange(amount);
    this.player.hands.triggerHandOver();
    this.audio.playRegisterDrawer();
    if (!res.exactMatch) {
      this.state.wrongChangeCount += 1;
      this.state.wagesEarned = Math.max(0, this.state.wagesEarned - 5);
      this.ui.showSubtitle(d.speakers.system, d.v2.alerts.wrongChange, 3500);
      if (this.state.wrongChangeCount >= 3) {
        this.triggerV2Ending('E15'); // Bankrupt Register Deficit!
        return;
      }
    }
    this.world.updateRegisterDisplay(`CHG $${amount}`, 'HAND BAG');
  }

  private handleCompleteHandBag(): void {
    const shopper = this.checkout.activeShopper;
    if (!shopper || this.jumpscare.isActive()) return;
    const d = getDict();
    const shiftCfg = getShiftConfig(this.state.shiftNumber || 1);
    this.player.hands.triggerHandOver();
    this.audio.playBagRustle();

    const wasAnomaly = shopper.isAnomaly;
    const tell = shopper.tell;

    const departingActor = shopper.actorId;
    const departingCompanion = shopper.companionActorId;
    this.detachShopperMask();
    this.actors.setUncannyBehavior(departingActor, 'none');
    this.clearCounterItems(shopper);
    this.checkout.clear();
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.world.setCounterWetClumpVisible(false);
    this.world.setUvCashHighlight(false, false);

    if (tell === 'nv_invisible') {
      // q2_nv_student: Staying calm and serving with eyes down awards +$25!
      const wage = Math.round(25 * shiftCfg.wageMultiplier);
      this.state.customersServed += 1;
      this.state.trust += 1;
      this.state.wagesEarned += wage;
      this.state.composure = 100;
      this.world.updateRegisterDisplay(`+$${wage}.00`, 'CALM SERVE');
      this.ui.setAlert(null);
      this.ui.showSubtitle(d.speakers.system, d.v4.nvStayCalmServed, 4500);
    } else if (wasAnomaly) {
      // FATAL MISTAKE: Served an Anomaly instead of kicking out / hiding -> TRUE FACE-LOCK JUMPSCARE!
      this.state.anomaliesMissed += 1;
      this.state.queueIndex += 1;
      if (departingCompanion) this.actors.hide(departingCompanion);
      if (this.state.leafMoneyKept >= 3) {
        this.triggerTrueJumpscare(departingActor, 'leaf_collector', { ending: 'E21' });
        return;
      }
      const fatalEnding: V2EndingCode | undefined =
        tell === 'full_name_lure'
          ? 'E17'
          : this.state.strikes + 1 >= this.state.maxStrikes
            ? 'E03'
            : undefined;
      this.triggerTrueJumpscare(departingActor, `served_${tell}`, {
        ending: fatalEnding,
        strikeReason: d.v2.alerts.strikeAnomaly,
        advanceQueue: true,
      });
      return;
    } else {
      // Verified Human Served Cleanly!
      const wage = Math.round(20 * shiftCfg.wageMultiplier);
      this.state.consecutiveHumanKicks = 0;
      if (departingActor === 'wattan') {
        this.state.wattanClue = true;
      }
      this.state.customersServed += 1;
      this.state.trust += 1;
      this.state.wagesEarned += wage;
      this.world.updateRegisterDisplay(`+$${wage}.00`, 'THANK YOU');
    }

    this.state.queueIndex += 1;
    this.walkShopperOutAndAdvance(departingActor, departingCompanion, false);
  }

  private clearCounterItems(shopper: ShopperProfile): void {
    for (const id of shopper.items) {
      const it = this.world.items.get(id);
      if (it) {
        if (it.held && this.held?.item?.id === id) {
          this.player.holdAnchor.remove(it.mesh);
          this.held = null;
        }
        it.held = false;
        it.scanned = false;
        it.mesh.scale.set(1, 1, 1);
        it.mesh.position.copy(it.homePos);
        this.scene.add(it.mesh);
      }
    }
  }

  private addStrike(reason: string, fromJumpscare = false): void {
    this.state.strikes += 1;
    this.state.violations += 1;
    this.state.awareness += 2;
    if (!fromJumpscare) {
      this.audio.playScareSting('high');
      this.player.addCameraShake(settingsStore.get().reducedIntensity ? 0.03 : 0.085, 0.55);
    }
    this.ui.setAlert(`${reason} (${this.state.strikes}/${this.state.maxStrikes})`);

    if (this.state.strikes >= this.state.maxStrikes) {
      this.triggerV2Ending('E03'); // TERMINATED: MAX STRIKES!
    }
  }

  private toggleHideUnderCounter(): void {
    if (this.ui.isModalOpen()) return;
    const wasHiding = this.state.playerHiding;
    this.state.playerHiding = !wasHiding;
    this.player.setHiding(this.state.playerHiding);
    this.audio.setHidingAcoustics(this.state.playerHiding);
    this.audio.playSwitchClick();
    if (!this.state.playerHiding) {
      this.wasHoldingBreath = false;
      this.heartbeatAccum = 0;
    }
    if (this.state.playerHiding) {
      this.ui.showSubtitle(getDict().speakers.system, getDict().v4.holdBreathHint, 3200);
    } else if (wasHiding && this.state.chapter === 'tutorial' && this.tutorialHideTestedInCabinet && !this.state.testedHide) {
      this.state.testedHide = true;
      this.checkTutorialProgress();
    }
  }

  private toggleNightVision(): void {
    this.state.cctvNightVision = !this.state.cctvNightVision;
    this.audio.playSwitchClick();
    if (this.ui.getActiveModal() === 'cctv') {
      this.renderCctvFrame(this.ui.getCctvRefs().camIndex);
    }
    this.renderDeskCrtFrame();
  }

  // =========================================================================
  // PHYSICAL INTERACTIONS
  // =========================================================================
  private handleInteract(): void {
    if (this.ui.isModalOpen() || this.input.isPortraitBlocked()) return;
    if (this.fridgeGrabActive) {
      this.handleEscapeMash();
      return;
    }
    if (this.state.playerHiding) {
      this.toggleHideUnderCounter();
      return;
    }
    if (this.checkout.phase === 'ready_to_hand_bag') {
      this.handleCompleteHandBag();
      return;
    }

    const target = this.currentTarget;
    if (!target) return;
    const d = getDict();

    switch (target.kind) {
      case 'item': {
        const item = this.world.items.get(target.id);
        if (!item || item.held) return;
        if (this.held) this.handleDrop();
        item.held = true;
        item.mesh.position.set(0, 0, 0);
        item.mesh.rotation.set(0, 0, 0);
        const gripScale = item.id === 'item_bread' ? 0.56 : 0.62;
        item.mesh.scale.setScalar(gripScale);
        this.player.holdAnchor.add(item.mesh);
        this.held = { kind: 'item', item };
        this.player.hands.setHeldState(true, false);
        this.audio.playSwitchClick();
        break;
      }

      case 'scanner': {
        if (!this.state.registerOn) {
          this.ui.showSubtitle(d.speakers.system, d.opening.objectives.powerOnRegister, 3500);
          this.audio.playScannerBeep(false);
          return;
        }
        if (this.held?.kind === 'badge' && this.state.rulePhases.R02 === 'manifestation') {
          this.audio.playScannerBeep(true);
          this.recoverRule('R02');
          this.state.duplicateRecoveryUsed = true;
          this.actors.hide('duplicate_clerk');
          return;
        }
        if (this.held?.kind === 'item' && this.held.item) {
          const it = this.held.item;
          if (it.barcode === null) {
            this.audio.playScannerBeep(false);
            this.world.updateRegisterDisplay('ERR: NO CODE', 'RING RED BELL!');
            this.triggerScare('receiptHand');
            return;
          }
          if (!it.scanned) {
            it.scanned = true;
            this.scannedTotal += it.price;
            this.checkout.recordItemScanned(it.price);
          }
          this.world.updateRegisterDisplay(`$${this.scannedTotal.toFixed(2)}`, `${it.barcode} OK`);
          this.player.hands.triggerScanAndBag();
          this.audio.playScannerBeep(true);
          this.audio.playReceiptPrinter();
          if (this.state.chapter === 'tutorial' && !this.state.scannedPractice) {
            this.state.scannedPractice = true;
            this.checkTutorialProgress();
          }
          const scanText = d.hud.scanTotal
            .replace('{barcode}', it.barcode)
            .replace('{price}', it.price.toFixed(2))
            .replace('{total}', this.scannedTotal.toFixed(2));
          this.ui.showSubtitle(d.speakers.system, scanText, 3200);
        } else {
          this.audio.playScannerBeep(false);
        }
        break;
      }

      case 'bag_stand': {
        if (this.held?.kind === 'item' && this.held.item) {
          const it = this.held.item;
          if (!it.scanned && it.barcode !== null && this.state.registerOn) {
            // Friendly auto-scan assist if player brings item straight to bag near scanner
            it.scanned = true;
            this.scannedTotal += it.price;
            this.checkout.recordItemScanned(it.price);
            this.audio.playScannerBeep(true);
          }
          if (it.scanned) {
            it.held = false;
            this.player.holdAnchor.remove(it.mesh);
            it.mesh.visible = false;
            this.held = null;
            this.player.hands.triggerScanAndBag();
            this.audio.playBagRustle();
            const allBagged = this.checkout.recordItemBagged();
            const ratio =
              this.checkout.totalItems > 0
                ? this.checkout.baggedCount / this.checkout.totalItems
                : 0;
            const payKind = this.getShopperPaymentKind(this.checkout.activeShopper);
            this.world.setCounterOrderVisuals(!allBagged, payKind, ratio);
            if (
              this.checkout.activeShopper?.tell === 'bait_switch_3am' &&
              this.baitSwitchTriggeredForId !== this.checkout.activeShopper.id
            ) {
              this.triggerClockHorrorEvent('03:00_bait_switch');
            }
            const prog = d.v2.hud.bagProgress
              .replace('{done}', String(this.checkout.baggedCount))
              .replace('{total}', String(this.checkout.totalItems));
            this.world.updateRegisterDisplay(
              `$${this.checkout.totalPrice.toFixed(2)}`,
              allBagged ? 'CHECK CASH' : prog
            );
            this.ui.showSubtitle(d.speakers.system, prog, 2800);
          }
        }
        break;
      }

      case 'cash_tray': {
        if (!this.checkout.activeShopper) return;
        const info = this.checkout.inspectPaymentTray();
        this.audio.playSwitchClick();
        if (info.isLeafMoney) {
          this.ui.setAlert(this.state.uvLightOn ? d.v4.uvCashFake : d.v2.hud.cashLeafWarning);
          this.world.updateRegisterDisplay('FAKE CASH!', 'PRESS [R]');
        } else {
          const expectedChg = this.checkout.activeShopper.expectedChange;
          const msg = this.state.uvLightOn
            ? `${d.v4.uvCashReal} ($${info.tendered.toFixed(2)})`
            : `${d.v2.hud.cashValid} ($${info.tendered.toFixed(2)})`;
          this.ui.showSubtitle(d.speakers.system, msg, 3500);
          this.world.updateRegisterDisplay(
            `TOT $${this.checkout.totalPrice.toFixed(0)} PAID $${info.tendered}`,
            `CHG DUE: $${expectedChg.toFixed(2)}`
          );
        }
        break;
      }

      case 'reject_bell':
        this.handlePoliteRefusal();
        break;

      case 'counter_cctv':
        if (target.id === 'counter_cctv_cam') {
          this.counterCctvCamIndex = (this.counterCctvCamIndex + 1) % 4;
          this.audio.playSwitchClick();
          this.renderDeskCrtFrame();
        } else if (target.id === 'counter_cctv_nv') {
          this.toggleNightVision();
        } else {
          this.openCctv(this.counterCctvCamIndex);
        }
        break;

      case 'hide_alcove':
        this.toggleHideUnderCounter();
        break;

      case 'vintage_radio': {
        this.audio.playSwitchClick();
        this.state.radioTouchCount += 1;
        if (this.state.radioPlaying) {
          this.state.radioPlaying = false;
          this.world.setRadioActive(false);
          this.audio.setRadioStatic(false);
          this.ui.setAlert(null);
        } else if (this.state.radioTouchCount >= 3) {
          // Kopdes Cursed Radio Rule Break -> Ending E06: DEAD AIR!
          this.triggerV2Ending('E06');
        } else {
          this.ui.showSubtitle(d.speakers.system, d.v2.alerts.radioAnomaly, 3500);
        }
        break;
      }

      case 'restock_crate': {
        if (this.held) this.handleDrop();
        const crateMesh = spawnProp('prop_cardboard_crate', { scale: 0.62 });
        crateMesh.position.set(0, -0.1, 0);
        this.player.holdAnchor.add(crateMesh);
        this.held = { kind: 'crate', tempMesh: crateMesh };
        this.audio.playSwitchClick();
        break;
      }

      case 'shelf_slot': {
        const aisleKey = target.id.replace('shelf_', '');
        if (this.held?.kind === 'crate') {
          this.handleDrop();
          this.state.shelfStock[aisleKey] = 4;
          this.world.syncShelfStockVisuals(this.state.shelfStock);
          this.state.wagesEarned += 5;
          this.audio.playBagRustle();
          this.ui.setAlert(null);
          this.ui.showSubtitle(d.speakers.system, `${d.v2.hud.restockPrompt} (+$5.00)`, 3200);
        } else {
          const left = this.state.shelfStock[aisleKey] ?? 4;
          this.ui.showSubtitle(d.speakers.system, `Stock: ${left}/4 (${d.v2.hud.takeCratePrompt})`, 3200);
        }
        break;
      }

      case 'flying_goods': {
        this.state.flyingAnomalyActive = false;
        this.world.setFlyingAnomaly(false);
        this.state.wagesEarned += 5;
        this.state.evidence += 1;
        this.audio.playSwitchClick();
        this.ui.setAlert(null);
        break;
      }

      case 'register': {
        if (!this.state.registerOn) {
          this.state.registerOn = true;
          this.world.setRegisterPowered(true);
          this.world.updateRegisterDisplay('$0.00', 'READY');
          this.audio.playRegisterDrawer();
          if (this.state.chapter === 'tutorial') this.checkTutorialProgress();
          return;
        }
        if (this.state.chapter === 'boss_lockdown') {
          if (this.state.breakerTripped) {
            this.ui.showSubtitle(d.speakers.system, d.boss.phase2.breakerObjective, 4000);
          } else {
            this.state.exitAuthPrinted = true;
            this.world.updateRegisterDisplay('EXIT AUTH', 'APPROVED');
            this.audio.playReceiptPrinter();
            this.ui.showSubtitle(d.speakers.system, d.boss.phase2.exitAuthReady, 4500);
            this.enterChapter('boss_final_customer');
          }
          return;
        }
        if (this.checkout.phase === 'awaiting_payment') {
          this.checkout.inspectPaymentTray();
          this.audio.playRegisterDrawer();
          return;
        }
        if (this.state.handsDirty) {
          this.ui.showSubtitle(d.speakers.system, d.rules.R04.recoveryInstruction, 4500);
          return;
        }
        this.audio.playRegisterDrawer();
        this.scannedTotal = 0;
        this.world.updateRegisterDisplay('$0.00', 'READY');
        break;
      }

      case 'receipt_printer':
        this.audio.playReceiptPrinter();
        break;

      case 'service_bell':
        this.handleServiceBell();
        break;

      case 'rulebook_prop':
        this.openRulebook();
        break;

      case 'time_clock':
        this.player.hands.triggerPunchCard();
        this.audio.playSwitchClick();
        if (!this.state.clockedIn) {
          this.state.clockedIn = true;
          this.ui.showSubtitle(d.speakers.system, d.hud.clockIn, 3000);
          this.checkTutorialProgress();
        } else if (this.state.chapter === 'shift_final_call') {
          this.openBranchE();
        }
        break;

      case 'store_phone': {
        this.audio.playSwitchClick();
        if (this.trickPhoneRinging) {
          // Post-02:00 AM trick call!
          this.trickPhoneRinging = false;
          this.audio.playVoiceCadence('vale_warning');
          this.ui.openChoiceModal({
            title: d.props.storePhone,
            body: d.v2.alerts.phoneAfter2Am,
            cancellable: true,
            options: [
              {
                label: d.branches.branchE.choices[0].label,
                onSelect: () => {
                  this.state.evidence += 1;
                  this.ui.setAlert(null);
                },
              },
              {
                label: d.branches.branchE.choices[1].label,
                onSelect: () => {
                  this.triggerV2Ending('E07'); // WRONG NUMBER!
                },
              },
            ],
          });
          return;
        }
        if (this.state.chapter === 'shift_final_call') {
          this.openBranchE();
        } else {
          this.audio.playVoiceCadence('vale');
          this.ui.showSubtitle(d.speakers.mrVale, d.opening.valeCall3, 4500);
        }
        break;
      }

      case 'employee_badge':
        if (this.held) this.handleDrop();
        this.held = { kind: 'badge' };
        this.state.badgeLost = false;
        this.audio.playSwitchClick();
        break;

      case 'manager_terminal':
        this.audio.playSwitchClick();
        this.ui.openTerminal(this.state);
        break;

      case 'cctv_desk':
        this.openCctv(0);
        break;

      case 'front_door':
        this.audio.playSwitchClick();
        if (this.state.chapter === 'shift_chime') {
          this.openBranchD();
          return;
        }
        // E13: Resign Before Dawn if player rang service bell 2+ times after 02:00 AM and opens unlocked front door
        if (this.state.shiftMinutes >= 120 && this.bellRingCount >= 2 && !this.state.frontDoorLocked) {
          this.triggerV2Ending('E13');
          return;
        }
        this.state.frontDoorLocked = !this.state.frontDoorLocked;
        this.world.setFrontDoorLocked(this.state.frontDoorLocked);
        break;

      case 'microwave': {
        this.audio.playSwitchClick();
        if (this.microwaveRunning) {
          this.microwaveRunning = false;
          this.world.setMicrowaveActive(false);
          this.world.updateMicrowaveDisplay('00:00');
          this.audio.setMicrowaveRunning(false);
          if (this.state.rulePhases.R03 === 'manifestation') {
            this.recoverRule('R03');
            this.actors.hide('unfolder');
          }
        } else {
          this.microwaveRunning = true;
          this.microwaveTimer = 8.0;
          this.microwaveStartYaw = this.player.yaw;
          this.world.setMicrowaveActive(true);
          this.audio.setMicrowaveRunning(true);
          this.state.rulePhases.R03 = 'warning';
          this.ui.setAlert(d.rules.R03.warningCue);
        }
        break;
      }

      case 'fridge_door':
        if (this.fridgeKnocking) {
          this.triggerRuleViolation('R06');
        } else {
          this.world.setFridgeOpen(true);
          this.audio.playSwitchClick();
          this.scheduleTimeout(() => this.world.setFridgeOpen(false), 2200);
        }
        break;

      case 'aisle_gate':
        this.state.aisleGateClosed = !this.state.aisleGateClosed;
        this.world.setAisleGateClosed(this.state.aisleGateClosed);
        this.audio.playSwitchClick();
        break;

      case 'staff_door':
        this.audio.playSwitchClick();
        if (this.state.rulePhases.R05 === 'manifestation' && !this.state.stockLightOn) {
          this.world.setStaffDoorLocked(true);
          this.state.stockDoorLockedUntil = Date.now() + 20000;
          this.recoverRule('R05');
          this.actors.hide('watcher');
          this.scheduleTimeout(() => this.world.setStaffDoorLocked(false), 6000);
        } else if (this.state.rulePhases.R07 === 'manifestation' && this.held?.kind === 'mop') {
          this.recoverRule('R07');
          this.actors.hide('outside');
        } else {
          this.world.setStaffDoorLocked(!this.world.staffDoorCollider.active);
        }
        break;

      case 'stock_light_switch':
        this.state.stockLightOn = !this.state.stockLightOn;
        this.world.setStockLight(this.state.stockLightOn);
        this.audio.playSwitchClick();
        break;

      case 'delivery_manifest':
      case 'unlisted_package':
        this.audio.playSwitchClick();
        this.ui.openDeliveryManifest();
        break;

      case 'quarantine_cage':
        this.handleManifestAction('quarantine');
        break;

      case 'mop_bucket':
        if (this.held) this.handleDrop();
        this.held = { kind: 'mop' };
        this.audio.playSwitchClick();
        break;

      case 'wet_footprints':
        if (this.held?.kind === 'mop') {
          this.world.footprintsGroup.visible = false;
          this.state.rulePhases.R07 = 'recovered';
          this.state.wagesEarned += 5;
          this.audio.playSwitchClick();
          this.ui.showSubtitle(d.speakers.system, d.rules.R07.printedText, 3500);
        } else {
          this.ui.showSubtitle(d.speakers.system, d.rules.R07.warningCue, 3500);
        }
        break;

      case 'staff_sink':
        this.audio.playSwitchClick();
        if (this.state.handsDirty || this.state.rulePhases.R04 === 'manifestation') {
          this.state.handsDirty = false;
          this.recoverRule('R04');
          this.actors.hide('polite');
        }
        break;

      case 'staff_photo':
        this.audio.playSwitchClick();
        if (!this.state.seenStaffPhoto) {
          this.state.seenStaffPhoto = true;
          this.state.evidence += 1;
        }
        this.ui.showSubtitle(d.speakers.player, d.encounters.staffPhotoClue, 5200);
        break;

      case 'blackout_flashlight':
        this.audio.playSwitchClick();
        this.setFlashlightEquipped(!this.flashlightEquipped);
        this.ui.showSubtitle(d.speakers.player, d.v5.flashlightLabel, 2800);
        break;

      case 'fuse_breaker':
        this.audio.playSwitchClick();
        if (this.state.blackoutActive) {
          this.state.blackoutActive = false;
          this.state.breakerTripped = false;
          this.blackoutFailTimer = 0;
          this.world.setMidShiftBlackout(false);
          this.audio.playPowerUp();
          this.actors.hide('watcher');
          this.state.wagesEarned += 10;
          this.state.evidence += 1;
          this.ui.setAlert(null);
          this.ui.showSubtitle(d.speakers.system, d.boss.phase2.breakerResetDone, 4000);
        } else if (this.state.chapter === 'boss_lockdown' && this.state.breakerTripped) {
          this.state.breakerTripped = false;
          this.world.setLockdownMode(false, true);
          this.audio.playPowerUp();
          this.ui.setAlert(d.boss.phase2.registerObjective);
          this.ui.showSubtitle(d.speakers.system, d.boss.phase2.breakerResetDone, 4500);
        }
        break;

      case 'entrance_sensor':
        this.audio.playSwitchClick();
        this.state.sensorEnabled = !this.state.sensorEnabled;
        if (this.state.rulePhases.R08 === 'manifestation') {
          this.audio.playDoorChime();
          this.recoverRule('R08');
          this.actors.hide('outside');
        }
        break;

      case 'npc':
        this.handleNpcInteract(target.id.replace('npc_', '') as ActorId);
        break;
    }
  }

  private handleDrop(): void {
    if (!this.held) return;
    if (this.held.kind === 'item' && this.held.item) {
      const it = this.held.item;
      it.held = false;
      this.player.holdAnchor.remove(it.mesh);
      it.mesh.scale.set(1, 1, 1);
      const fwd = this.player.getForwardXZ();
      it.mesh.position.set(
        this.player.position.x + fwd.x * 0.82,
        1.03,
        this.player.position.z + fwd.z * 0.82
      );
      this.scene.add(it.mesh);
    } else if (this.held.tempMesh) {
      this.player.holdAnchor.remove(this.held.tempMesh);
    }
    this.held = null;
  }

  private handleInspect(): void {
    if (!this.held) return;
    this.inspectSpin = !this.inspectSpin;
    this.audio.playSwitchClick();
  }

  private handleServiceBell(): void {
    this.audio.playServiceBell();
    this.bellRingCount++;
    this.bellRingWindow = 3.0;
    if (this.bellRingCount >= 2 && this.state.rulePhases.R01 === 'manifestation') {
      this.recoverRule('R01');
      this.actors.hide('red_guest');
      this.bellRingCount = 0;
    }
  }

  private openRulebook(): void {
    this.audio.playSwitchClick();
    if (!this.state.readRulebook || !this.state.rulesPinned) {
      this.state.readRulebook = true;
      this.state.rulesPinned = true;
      if (this.state.chapter === 'tutorial') this.checkTutorialProgress();
    }
    this.ui.openRulebook(Date.now() < this.state.rulesScrambledUntil);
  }

  private openCctv(defaultCam = 0): void {
    this.audio.playSwitchClick();
    if (!this.state.checkedCctv) {
      this.state.checkedCctv = true;
      if (this.state.chapter === 'tutorial') this.checkTutorialProgress();
    }
    this.ui.openCctv(defaultCam);
    this.renderCctvFrame(defaultCam);
  }

  private checkTutorialProgress(): void {
    if (
      this.state.chapter === 'tutorial' &&
      this.state.clockedIn &&
      this.state.rulesPinned &&
      this.state.registerOn &&
      this.state.scannedPractice &&
      this.state.checkedCctv &&
      this.state.testedUv &&
      this.state.testedHide
    ) {
      this.state.queueIndex = 0;
      this.enterChapter('kopdes_queue');
    }
  }

  private handleNpcInteract(id: ActorId): void {
    const d = getDict();
    // In V2 Kopdes mode, interacting with an active shopper repeats their order line without opening immersion-breaking quiz popups!
    if (this.checkout.activeShopper && this.checkout.activeShopper.actorId === id) {
      if (this.checkout.phase === 'ready_to_hand_bag') {
        this.handleCompleteHandBag();
        return;
      }
      const info = d.v2.shoppers[this.checkout.activeShopper.shopperKey];
      this.audio.playVoiceCadence('customer');
      this.ui.showSubtitle(info.name, info.line, 4500);
      return;
    }
    if (id === 'boss_manager') {
      if (this.state.chapter === 'boss_audit') this.openBossAuditModal();
      else if (this.state.chapter === 'boss_final_customer') this.openBossFinalModal();
    }
  }

  private handleManifestAction(action: 'quarantine' | 'open' | 'verbal'): void {
    const d = getDict();
    if (action === 'quarantine') {
      this.state.quarantinedUnlisted = true;
      this.state.evidence += 1;
      this.state.wagesEarned += 10;
      this.audio.playSpatialKnock({ x: -7.6, y: 0.7, z: -9.4 }, 1);
      this.ui.showSubtitle(d.speakers.system, d.branches.branchC.choices[0].outcome, 5000);
    } else if (action === 'open') {
      if (this.state.shiftMinutes >= 170 && this.state.shiftMinutes <= 210) {
        // Opening unlisted "NEXT MANAGER" parcel during 03:00 AM window -> E05!
        this.triggerV2Ending('E05');
        return;
      }
      this.triggerScare('ceilingDrop');
      this.triggerRuleViolation('R05');
    } else {
      this.triggerRuleViolation('R09');
    }
  }

  private openBranchD(): void {
    const d = getDict();
    const b = d.branches.branchD;
    this.ui.openChoiceModal({
      title: b.title,
      body: b.situation,
      options: [
        {
          label: b.choices[0].label,
          onSelect: () => {
            this.state.frontDoorLocked = true;
            this.world.setFrontDoorLocked(true);
            this.state.evidence += 1;
            this.actors.hide('outside');
            this.ui.setAlert(null);
            this.enterChapter('shift_final_call');
          },
        },
        {
          label: b.choices[1].label,
          onSelect: () => {
            this.world.setFrontDoorOpen(true);
            this.triggerTrueJumpscare('outside', 'front_door_3am', { ending: 'E19' });
          },
        },
        {
          label: b.choices[2].label,
          onSelect: () => {
            this.player.teleport(-4.5, -7.6, 0, 0);
            this.enterChapter('shift_final_call');
          },
        },
      ],
    });
  }

  private openBranchE(): void {
    const d = getDict();
    const b = d.branches.branchE;
    const canVerify = this.state.trust >= 1;
    this.ui.openChoiceModal({
      title: b.title,
      body: b.situation,
      options: [
        {
          label: b.choices[0].label,
          onSelect: () => this.enterChapter('boss_audit'),
        },
        {
          label: b.choices[1].label,
          onSelect: () => {
            this.state.doubleClockOutTrap = true;
            this.enterChapter('boss_audit');
          },
        },
        {
          label: b.choices[2].label,
          disabled: !canVerify,
          hint: canVerify ? undefined : b.choice3LockedHint,
          onSelect: () => {
            this.state.wattanVerifiedCall = true;
            this.state.evidence += 1;
            this.enterChapter('boss_audit');
          },
        },
      ],
    });
  }

  // =========================================================================
  // ALL 9 RULES: WARNING -> MANIFESTATION -> RECOVERY -> CAPTURE
  // =========================================================================
  public triggerRuleViolation(ruleId: RuleId): void {
    const d = getDict();
    const rule = d.rules[ruleId];
    this.state.rulePhases[ruleId] = 'manifestation';
    this.state.violations += 1;
    this.state.awareness += 2;
    this.audio.playScareSting('high');
    this.player.addCameraShake(settingsStore.get().reducedIntensity ? 0.025 : 0.08, 0.55);
    this.ui.setAlert(`${rule.manifestationAlert} ${rule.recoveryInstruction}`);

    const startChase = (entity: ActorId, rId: RuleId, remainingSec: number, speed: number) => {
      this.actors.setTelegraphing(entity, true);
      this.activeChase = {
        entity,
        ruleId: rId,
        telegraphSec: 0.9,
        remainingSec,
        speed,
        recoveryHint: rule.recoveryInstruction,
      };
    };

    switch (ruleId) {
      case 'R01': {
        const spawnX = Math.max(-0.8, Math.min(3.0, this.player.position.x + 2.4));
        const spawnZ = Math.max(-3.8, Math.min(4.2, this.player.position.z - 2.6));
        this.actors.spawnAt('red_guest', spawnX, 0, spawnZ, 0);
        startChase('red_guest', 'R01', 22, 1.75);
        break;
      }
      case 'R02':
        this.actors.spawnAt('duplicate_clerk', -4.6, 0, 6.9, 0);
        this.triggerScare('duplicateTurn');
        startChase('duplicate_clerk', 'R02', 25, 1.85);
        break;
      case 'R03':
        this.triggerScare('microwaveLunge');
        this.actors.spawnAt('unfolder', 5.8, 0, 2.2, Math.PI / 2);
        startChase('unfolder', 'R03', 20, 1.9);
        break;
      case 'R04':
        this.state.handsDirty = true;
        this.actors.spawnAt('polite', 0.2, 0, 4.2, 0);
        startChase('polite', 'R04', 26, 1.45);
        break;
      case 'R05':
        this.actors.spawnAt('watcher', -4.2, 3.15, -7.2, 0);
        startChase('watcher', 'R05', 24, 1.65);
        break;
      case 'R06':
        this.fridgeGrabActive = true;
        this.fridgeGrabTimeoutSec = 9.0;
        this.fridgeEscapeMashes = 0;
        this.world.setFridgeOpen(true);
        this.ui.setEscapeMashVisible(true, '0/5');
        break;
      case 'R07':
        this.actors.spawnAt('outside', -2.5, 0, -8.5, 0);
        startChase('outside', 'R07', 20, 1.7);
        break;
      case 'R08':
        this.world.setFrontDoorOpen(true);
        this.actors.spawnAt('outside', 0, 0, 9.2, Math.PI);
        startChase('outside', 'R08', 28, 1.6);
        break;
      case 'R09':
        this.state.rulesScrambledUntil = Date.now() + 45000;
        break;
    }
  }

  public recoverRule(ruleId: RuleId): void {
    this.state.rulePhases[ruleId] = 'recovered';
    if (this.activeChase?.ruleId === ruleId) {
      this.actors.setTelegraphing(this.activeChase.entity, false);
      this.activeChase = null;
    }
    if (ruleId === 'R04') this.state.handsDirty = false;
    if (ruleId === 'R06') {
      this.fridgeGrabActive = false;
      this.fridgeKnocking = false;
      this.world.setFridgeOpen(false);
      this.world.setFridgeTremble(0, false);
      this.ui.setEscapeMashVisible(false);
    }
    this.ui.setAlert(null);
    this.audio.playSwitchClick();
    if (ruleId === 'R05') this.state.tornStaffRecord = true;
  }

  private handleEscapeMash(): void {
    if (!this.fridgeGrabActive) return;
    this.fridgeEscapeMashes++;
    this.audio.playSwitchClick();
    this.ui.setEscapeMashVisible(true, `${this.fridgeEscapeMashes}/5`);
    if (this.fridgeEscapeMashes >= 5) {
      this.recoverRule('R06');
    }
  }

  private handleTerminalAction(action: 'verify' | 'reprint' | 'exitAuth' | 'originalRecord'): string {
    const d = getDict();
    this.audio.playSwitchClick();
    if (action === 'verify') {
      if (Date.now() < this.state.rulesScrambledUntil) return d.managerTerminal.statusCorrupted;
      return d.managerTerminal.statusVerified;
    }
    if (action === 'reprint') {
      this.state.rulesScrambledUntil = 0;
      this.audio.playReceiptPrinter();
      if (this.state.rulePhases.R09 === 'manifestation') this.recoverRule('R09');
      return d.managerTerminal.statusReprinted;
    }
    if (action === 'exitAuth') {
      if (this.state.chapter === 'boss_lockdown' && !this.state.breakerTripped) {
        this.state.exitAuthPrinted = true;
        this.audio.playReceiptPrinter();
        return d.managerTerminal.statusExitAuthPrinted;
      }
      return d.managerTerminal.statusLocked;
    }
    if (action === 'originalRecord') {
      if (this.state.seenStaffPhoto && this.state.shiftMinutes > 0 && this.state.shiftMinutes < 180) {
        this.state.originalRecordPrinted = true;
        this.audio.playReceiptPrinter();
        this.scheduleTimeout(() => this.triggerV2Ending('E24'), 650);
        return d.managerTerminal.statusOriginalRecordPrinted;
      }
      if (this.state.evidence >= 2 || this.state.wattanVerifiedCall) {
        this.state.originalRecordPrinted = true;
        this.audio.playReceiptPrinter();
        return d.managerTerminal.statusOriginalRecordPrinted;
      }
      return d.managerTerminal.statusNoOrder;
    }
    return d.managerTerminal.statusIdle;
  }

  public triggerScare(
    scareId: 'receiptHand' | 'reflectionMismatch' | 'microwaveLunge' | 'ceilingDrop' | 'duplicateTurn'
  ): void {
    const d = getDict();
    if (!this.state.scaresTriggered.includes(scareId)) {
      this.state.scaresTriggered.push(scareId);
    }
    const reduced = settingsStore.get().reducedIntensity;
    if (!reduced && scareId !== 'reflectionMismatch') this.player.hands.triggerJumpscareRecoil();
    this.audio.playScareSting(scareId === 'reflectionMismatch' ? 'low' : 'high');
    this.player.addCameraShake(reduced ? 0.02 : 0.075, 0.5);

    if (scareId === 'receiptHand') {
      this.world.triggerReceiptHand();
      this.ui.showSubtitle(d.speakers.system, d.scares.receiptHand.subtitle, 4500);
    } else if (scareId === 'reflectionMismatch') {
      this.world.reflectionGhost.visible = true;
      this.ui.showSubtitle(d.speakers.system, d.scares.reflectionMismatch.subtitle, 4500);
    } else if (scareId === 'microwaveLunge') {
      this.ui.showSubtitle(d.speakers.system, d.scares.microwaveLunge.subtitle, 4500);
    } else if (scareId === 'ceilingDrop') {
      this.ui.showSubtitle(d.speakers.system, d.scares.ceilingDrop.subtitle, 4500);
    } else if (scareId === 'duplicateTurn') {
      this.actors.setHeadTwist('duplicate_clerk', Math.PI);
      this.ui.showSubtitle(d.speakers.system, d.scares.duplicateTurn.subtitle, 4500);
    }
  }

  // =========================================================================
  // STORE MANAGER FINAL INSPECTION & 10 COLLECTIBLE ENDINGS
  // =========================================================================
  private openBossAuditModal(): void {
    const d = getDict();
    const prompt = d.boss.phase1.auditPrompts[this.bossAuditStep];
    if (!prompt) {
      this.enterChapter('boss_lockdown');
      return;
    }

    const correctFirst = this.bossAuditStep % 2 === 0;
    const opts = correctFirst
      ? [
          { label: prompt.correctOption, isCorrect: true },
          { label: prompt.fakeOption, isCorrect: false },
        ]
      : [
          { label: prompt.fakeOption, isCorrect: false },
          { label: prompt.correctOption, isCorrect: true },
        ];

    this.ui.openChoiceModal({
      title: `${d.boss.phase1.title} (${this.bossAuditStep + 1}/3)`,
      body: prompt.bossStatement,
      cancellable: false,
      options: opts.map((o) => ({
        label: o.label,
        onSelect: () => {
          if (o.isCorrect) {
            this.audio.playScannerBeep(true);
            this.bossAuditStep++;
            if (this.bossAuditStep >= 3) this.enterChapter('boss_lockdown');
            else {
              this.scheduleTimeout(() => {
                if (this.state.chapter === 'boss_audit') this.openBossAuditModal();
              }, 450);
            }
          } else {
            this.bossAuditMistakes++;
            this.state.awareness += 1;
            this.audio.playScareSting('high');
            const boss = this.actors.get('boss_manager');
            boss.root.position.set(-1.6, 0, Math.max(3.6, 6.6 - this.bossAuditMistakes * 1.1));
            if (this.bossAuditMistakes >= 3) this.enterChapter('boss_lockdown');
            else {
              this.scheduleTimeout(() => {
                if (this.state.chapter === 'boss_audit') this.openBossAuditModal();
              }, 650);
            }
          }
        },
      })),
    });
  }

  private completeShiftClearEnding(destroyedFakeArchive: boolean): void {
    const curShift = this.state.shiftNumber || 1;
    recordShiftCleared(curShift);

    const allShelvesFull = Object.values(this.state.shelfStock).every((v) => v >= 2);
    const isPerfectS =
      this.state.strikes === 0 &&
      this.state.anomaliesMissed === 0 &&
      this.state.anomaliesRejected >= 3 &&
      allShelvesFull;

    if (this.state.leafMoneyKept >= 3) {
      this.triggerV2Ending('E21');
      return;
    }
    if (
      destroyedFakeArchive &&
      curShift >= 6 &&
      this.state.strikes === 0 &&
      (this.state.seenStaffPhoto || this.state.quarantinedUnlisted)
    ) {
      this.triggerV2Ending('E25'); // True Hidden Ending: Seal of Branch #04
      return;
    }
    if (curShift >= 10) {
      this.triggerV2Ending('E12'); // Overtime Master
      return;
    }
    if (curShift === 5) {
      this.triggerV2Ending('E11'); // Shift 5 Veteran
      return;
    }
    if (this.state.wattanClue && this.state.wattanVerifiedCall && this.state.frontDoorLocked) {
      this.triggerV2Ending('E22'); // Wattan's Protector
      return;
    }
    if (destroyedFakeArchive) {
      this.triggerV2Ending(isPerfectS ? 'E10' : 'E02');
      return;
    }
    this.triggerV2Ending(isPerfectS ? 'E10' : 'E01');
  }

  private openBossFinalModal(): void {
    const d = getDict();
    const c = d.boss.phase3.choices;
    const hasTruthReq =
      !this.state.doubleClockOutTrap &&
      ((this.state.evidence >= 2 && this.state.trust >= 1) || this.state.wattanVerifiedCall);
    this.audio.playCustomerBark('boss_calm');

    this.ui.openChoiceModal({
      title: d.boss.phase3.title,
      body: d.boss.phase3.dualVoiceLines.join(' '),
      cancellable: false,
      options: [
        {
          label: c.scanBadge.label,
          hint: c.scanBadge.hint,
          onSelect: () => {
            this.audio.playScannerBeep(true);
            this.triggerV2Ending('E04');
          },
        },
        {
          label: c.refuse.label,
          hint: c.refuse.hint,
          onSelect: () => {
            if (this.state.doubleClockOutTrap) this.triggerV2Ending('E04');
            else this.completeShiftClearEnding(false);
          },
        },
        {
          label: c.destroyAndPrint.label,
          hint: hasTruthReq ? c.destroyAndPrint.hint : d.boss.phase3.insufficientEvidenceChase,
          onSelect: () => {
            if (hasTruthReq) {
              this.state.originalRecordPrinted = true;
              this.audio.playReceiptPrinter();
              this.completeShiftClearEnding(true);
            } else {
              this.completeShiftClearEnding(false);
            }
          },
        },
      ],
    });
  }

  public triggerV2Ending(code: V2EndingCode): void {
    this.state.chapter = 'ending';
    this.state.v2EndingCode = code;
    this.state.endingId = code === 'E02' || code === 'E10' ? 'THE_TRUTH' : code === 'E04' ? 'NEXT_MANAGER' : 'OUTSIDE';
    this.clearTransientThreatState();
    clearCheckpoint();
    this.world.setLockdownMode(false, false);
    this.ui.setAlert(null);
    this.ui.showV2Ending(code, this.state);
  }

  public triggerEnding(endingId: EndingId): void {
    const code: V2EndingCode =
      endingId === 'THE_TRUTH' ? 'E02' : endingId === 'NEXT_MANAGER' ? 'E04' : 'E01';
    this.triggerV2Ending(code);
  }

  // =========================================================================
  // LIVE CCTV + NIGHT VISION ANOMALY RENDERING
  // =========================================================================
  private buildCctvRenderConfig(camIndex: number) {
    const camDef = this.world.cctvCameras[camIndex] || this.world.cctvCameras[0];
    const d = getDict();
    const nv = this.state.cctvNightVision;
    const shopper = this.checkout.activeShopper;

    let note = d.cctv.anomalyNotes.normal;
    const delayed =
      this.state.chapter === 'boss_lockdown' || Date.now() < this.state.rulesScrambledUntil;

    if (shopper?.tell === 'nv_invisible' && nv) note = d.cctv.anomalyNotes.studentMissing;
    else if (shopper?.tell === 'phantom_child') note = d.customers.motherAndChild.cctvNote;
    else if (shopper?.tell === 'full_name_lure' || this.actors.get('red_guest').active)
      note = d.cctv.anomalyNotes.redGuestFacing;
    else if (shopper?.tell === 'back_head_twist' && nv) note = d.scares.duplicateTurn.subtitle;
    else if (Date.now() < this.state.rulesScrambledUntil) note = d.cctv.anomalyNotes.fakeManager;
    else if (this.state.chapter === 'shift_chime') note = d.cctv.anomalyNotes.outsideWaiting;
    else if (this.state.chapter === 'boss_lockdown') note = d.cctv.anomalyNotes.bossMoving;

    const student = this.actors.get('student').root;
    const child = this.actors.get('child').root;
    const redGuest = this.actors.get('red_guest').root;
    const dupClerk = this.actors.get('duplicate_clerk');
    const clerkProxy = this.actors.get('player_clerk_proxy').root;
    const prevStudentVis = student.visible;
    const prevChildVis = child.visible;
    const prevRedRot = redGuest.rotation.y;
    const prevDupTwist = dupClerk.headTwist;
    const prevHandsVis = this.player.hands.root.visible;

    const hooks = {
      onBeforeCctvRender: (_idx: number, cam: THREE.PerspectiveCamera, isNv: boolean) => {
        this.player.hands.root.visible = false;
        // Show 3rd-person Clerk avatar on CCTV at player's live position & facing!
        clerkProxy.position.set(this.player.position.x, 0, this.player.position.z);
        clerkProxy.rotation.y = this.player.yaw + Math.PI;
        clerkProxy.visible = !this.state.playerHiding;

        if (shopper?.tell === 'nv_invisible' && isNv) {
          student.visible = false; // Vanishes completely in Night Vision!
        }
        child.visible = false; // Phantom child never appears on CCTV!
        if (redGuest.visible) {
          redGuest.lookAt(cam.position.x, redGuest.position.y, cam.position.z);
        }
        if (shopper?.tell === 'back_head_twist' && isNv && dupClerk.headBone) {
          dupClerk.headBone.rotation.y += Math.PI;
        }
      },
      onAfterCctvRender: () => {
        this.player.hands.root.visible = prevHandsVis;
        clerkProxy.visible = false;
        student.visible = prevStudentVis;
        child.visible = prevChildVis;
        redGuest.rotation.y = prevRedRot;
        dupClerk.headTwist = prevDupTwist;
      },
    };

    return {
      camDef,
      note,
      delayed,
      nv,
      statusTag: delayed ? d.cctv.delayedShort : d.cctv.liveShort,
      hooks,
    };
  }

  private renderCctvToSurface(
    camIndex: number,
    targetCanvas: HTMLCanvasElement,
    anomalyEl: HTMLElement | null = null
  ): void {
    const cfg = this.buildCctvRenderConfig(camIndex);
    if (anomalyEl) anomalyEl.textContent = cfg.note;

    this.cctvRenderer.renderToCanvas(
      this.renderer,
      this.scene,
      cfg.camDef,
      camIndex,
      targetCanvas,
      cfg.note,
      cfg.delayed,
      cfg.hooks,
      cfg.statusTag,
      cfg.nv
    );
  }

  private renderCctvFrame(camIndex: number): void {
    const refs = this.ui.getCctvRefs();
    if (!refs.canvas) return;
    this.counterCctvCamIndex = camIndex;
    this.renderCctvToSurface(camIndex, refs.canvas, refs.anomalyEl);
    this.renderDeskCrtFrame();
  }

  private renderDeskCrtFrame(): void {
    const cfg = this.buildCctvRenderConfig(this.counterCctvCamIndex);
    const feedTex = this.cctvRenderer.renderToTarget(
      this.renderer,
      this.scene,
      cfg.camDef,
      this.counterCctvCamIndex,
      cfg.hooks,
      cfg.nv
    );
    this.world.setDeskCrtFeed(
      feedTex,
      cfg.camDef.id,
      cfg.note,
      cfg.delayed,
      cfg.statusTag,
      cfg.nv
    );
  }

  // =========================================================================
  // MAIN SIMULATION & RENDER LOOP
  // =========================================================================
  private loop(now: number): void {
    const rawDt = Math.max(0.0001, (now - this.lastTime) / 1000);
    const dt = Math.min(0.05, rawDt);
    this.lastTime = now;
    this.elapsed += dt;

    if (rawDt > 0) {
      this.fpsSamples.push(1 / rawDt);
      if (this.fpsSamples.length > 30) this.fpsSamples.shift();
      this.currentFps = Math.round(
        this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length
      );
    }

    const inGameplay =
      this.state.chapter !== 'title' &&
      this.state.chapter !== 'opening' &&
      this.state.chapter !== 'ending';
    const paused = this.ui.isModalOpen() || this.input.isPortraitBlocked();

    if (!inGameplay) {
      this.player.hands.root.visible = false;
    }

    if (this.state.chapter === 'title') {
      this.camera.position.set(Math.sin(this.elapsed * 0.25) * 2.2, 2.2, 15.8);
      this.camera.lookAt(0, 2.1, 10.2);
    } else if (this.state.chapter === 'opening') {
      this.updateInEngineOpening(dt);
    } else if (inGameplay) {
      const frame = this.input.consumeFrame();
      this.jumpscare.update(dt);
      const jsActive = this.jumpscare.isActive();

      this.player.hands.setHeldState(this.held !== null, this.held?.kind === 'crate');
      const anomalyInStore = Boolean(
        this.checkout.activeShopper?.isAnomaly ||
          this.activeChase ||
          this.state.blackoutActive ||
          this.state.chapter.startsWith('boss_') ||
          this.state.flyingAnomalyActive
      );
      this.world.setAnomalyPresent(anomalyInStore);
      this.audio.setAnomalyDetune(anomalyInStore);

      const tensionLevel = jsActive
        ? 1.0
        : this.activeChase || this.state.blackoutActive || this.redGuestHideTimer > 0
          ? 0.88
          : anomalyInStore
            ? 0.68
            : this.checkout.activeShopper
              ? 0.35
              : 0.1;
      this.audio.setTensionLevel(tensionLevel, this.state.shiftMinutes);

      if (!paused && !jsActive) {
        const wantCloseUp =
          !this.player.isHiding &&
          (this.debugInspectOverride ||
            this.input.isRightMouseInspect() ||
            frame.inspecting);
        this.state.inspectingCloseUp = wantCloseUp;
        this.player.setInspecting(wantCloseUp);
        this.player.setHorrorState(this.state.composure, this.player.isHiding);

        const targetIsScreen =
          this.currentTarget?.kind === 'counter_cctv' || this.currentTarget?.kind === 'register';
        this.player.hands.setReactionPose(
          this.player.isHiding ? 'hide_peek' : this.state.composure < 45 ? 'fear_tremble' : null
        );
        this.player.update(
          dt,
          frame,
          this.world.colliders,
          this.fridgeGrabActive ? 0.1 : 1.0,
          targetIsScreen
        );
        this.audio.updateListener(this.player.position, this.player.getForwardXZ());

        if (this.inspectSpin && this.held?.item) {
          this.held.item.mesh.rotation.y += dt * 1.8;
        }

        this.updateRuleSystems(dt, frame.sprint, frame.holdingBreath);
      }

      const glitchClock =
        (this.state.awareness >= 2 || this.state.shiftMinutes === 180) &&
        Math.sin(this.elapsed * 0.9) > 0.72;
      const shownMin = Math.max(0, this.state.shiftMinutes - (glitchClock ? 1 : 0));
      const hh = String(Math.floor(shownMin / 60)).padStart(2, '0');
      const mm = String(shownMin % 60).padStart(2, '0');
      this.world.updateWallClock(`${hh}:${mm}`, glitchClock);

      // Update active guidance & preferred magnetic target FIRST so [E] smart-locks onto it!
      this.updateTutorialWaypointVisuals();
      this.currentTarget = this.interaction.update(
        this.camera,
        this.world.interactables,
        this.preferredTargetId
      );
      const checkoutMode =
        this.checkout.phase === 'awaiting_change'
          ? 'change'
          : this.checkout.phase === 'ready_to_hand_bag'
            ? 'hand_bag'
            : 'none';
      const activeTellIdx = this.getActivePinboardRuleIndex();
      let checkoutHudInfo: {
        step: 1 | 2 | 3 | 4;
        scanned: number;
        bagged: number;
        totalItems: number;
        totalPrice: number;
        tenderedCash: number;
        expectedChange: number;
      } | null = null;
      if (
        this.checkout.activeShopper &&
        this.checkout.phase !== 'idle' &&
        this.checkout.phase !== 'browsing'
      ) {
        const s = this.checkout.activeShopper;
        const step: 1 | 2 | 3 | 4 =
          this.checkout.phase === 'scanning_and_bagging'
            ? this.held?.item?.scanned
              ? 2
              : 1
            : this.checkout.phase === 'awaiting_payment'
              ? 3
              : 4;
        checkoutHudInfo = {
          step,
          scanned: this.checkout.scannedCount,
          bagged: this.checkout.baggedCount,
          totalItems: this.checkout.totalItems,
          totalPrice: this.checkout.totalPrice,
          tenderedCash: s.tenderedCash,
          expectedChange: s.expectedChange,
          changeOptions: getChangeOptionsForCheckout(s.expectedChange),
        } as typeof checkoutHudInfo & { changeOptions: number[] };
      }
      this.ui.updateHud(
        this.state,
        this.getCurrentObjectiveText(),
        this.getHeldLabel(),
        this.currentTarget ? this.getInteractPromptLabel(this.currentTarget) : null,
        checkoutMode,
        activeTellIdx,
        checkoutHudInfo
      );

      if (this.ui.getActiveModal() === 'cctv') {
        this.cctvRefreshAccum += dt;
        const interval = settingsStore.get().reflections ? 0.35 : 0.6;
        if (this.cctvRefreshAccum >= interval) {
          this.cctvRefreshAccum = 0;
          this.renderCctvFrame(this.ui.getCctvRefs().camIndex);
        }
      } else if (!paused) {
        // Update live GPU CRT feed on 1.0s cadence (zero readRenderTargetPixels CPU stalls)
        this.deskCctvAccum += dt;
        const deskInterval = this.isSoftwareGl ? 1.5 : settingsStore.get().reflections ? 0.9 : 1.5;
        if (this.deskCctvAccum >= deskInterval) {
          this.deskCctvAccum = 0;
          this.renderDeskCrtFrame();
        }
      }
    }

    const simDt = this.state.chapter === 'opening' ? Math.min(0.25, rawDt) : dt;
    this.camera.getWorldDirection(this.tmpCamLookDir);
    const lookingDownCounter =
      inGameplay && (this.tmpCamLookDir.y < -0.22 || this.player.isLookingAtCounterScreen());
    this.world.update(simDt, this.elapsed, settingsStore.get().reducedIntensity);
    this.actors.update(
      simDt,
      this.elapsed,
      inGameplay && paused,
      this.player.position,
      this.tmpCamLookDir,
      lookingDownCounter
    );
    this.renderer.render(this.scene, this.camera);

    requestAnimationFrame((t) => this.loop(t));
  }

  private getActivePinboardRuleIndex(): number {
    if (this.state.fakeRule6Active && !this.state.fakeRule6Crossed) return 4;
    const s = this.checkout.activeShopper;
    if (!s) return -1;
    if (s.tell === 'nv_invisible') return 0;
    if (s.tell === 'leaf_money') return 1;
    if (s.tell === 'phantom_child' || s.tell === 'back_head_twist') return 2;
    if (s.tell === 'full_name_lure') return 3;
    return -1;
  }

  private updateInEngineOpening(_dt: number): void {
    this.openingElapsed = Math.max(0, (performance.now() - this.openingStartMs) / 1000);
    const t = this.openingElapsed;
    const sway = Math.sin(t * 2.6) * 0.015;

    if (t >= 1.5 && !this.openingDoorOpened) {
      this.openingDoorOpened = true;
      this.world.setFrontDoorOpen(true);
      this.audio.playDoorChime();
    }

    if (t < 6.0) {
      // Beat 1: Walk across rain-soaked asphalt through sliding glass doors into Penguin Mart
      const u = Math.min(1, t / 6.0);
      const s = u * u * (3 - 2 * u);
      const cx = 0 + (-3.4 - 0) * s;
      const cz = 15.4 + (5.6 - 15.4) * s;
      this.camera.position.set(cx, 1.66 + Math.abs(Math.sin(t * 5.2)) * 0.024, cz);
      const lx = 0 + (-4.35 - 0) * s;
      const lz = 10.0 + (1.98 - 10.0) * s;
      this.camera.lookAt(lx, 1.55 + sway, lz);
    } else if (t < 12.5) {
      // Beat 2: Outgoing Manager hands over the shift across the checkout counter
      if (this.openingDoorOpened && t > 7.2 && !this.openingManagerLeft) {
        this.world.setFrontDoorOpen(false);
      }
      const u = Math.min(1, (t - 6.0) / 6.5);
      const cx = -3.4 + (-4.45 - -3.4) * Math.min(1, u * 2.2);
      const cz = 5.6 + (5.15 - 5.6) * Math.min(1, u * 2.2);
      this.camera.position.set(cx, 1.66 + sway * 0.4, cz);
      // Glance slightly toward Time Clock (-8.68, 1.5, 2.55) then back at Manager (-4.35, 1.54, 1.98)
      const lookClock = u > 0.45 && u < 0.78 ? Math.sin(((u - 0.45) / 0.33) * Math.PI) * 0.55 : 0;
      const lx = -4.35 * (1 - lookClock) + -7.6 * lookClock;
      const lz = 1.98 * (1 - lookClock) + 2.65 * lookClock;
      this.camera.lookAt(lx, 1.54, lz);
    } else {
      // Beat 3: Outgoing Supervisor turns and walks out into the typhoon storm; Lin Mo steps behind register
      if (!this.openingManagerLeft) {
        this.openingManagerLeft = true;
        this.world.setFrontDoorOpen(true);
        this.audio.playDoorChime();
        this.actors.setTalking('duplicate_clerk', false);
        this.actors.setCarryingBasket('duplicate_clerk', false);
        this.actors.walkPath(
          'duplicate_clerk',
          [
            [-2.65, 2.05],
            [-2.65, 4.2],
            [-1.8, 5.6],
            [0.0, 9.5],
            [0.0, 11.6],
            [3.6, 14.8],
          ],
          2.15,
          () => {
            this.actors.hide('duplicate_clerk');
            this.world.setFrontDoorOpen(false);
          }
        );
      }
      const u = Math.min(1, (t - 12.5) / 4.5);
      const s = u * u * (3 - 2 * u);
      const cx = -4.45 + (-5.0 - -4.45) * s;
      const cz = 5.15 + (1.65 - 5.15) * s;
      this.camera.position.set(cx, 1.66 + sway * 0.3, cz);
      const mgr = this.actors.get('duplicate_clerk').root;
      if (mgr.visible) {
        this.camera.lookAt(mgr.position.x * 0.6, 1.48, Math.max(6.0, mgr.position.z));
      } else {
        this.camera.lookAt(-5.0, 1.55, 8.5);
      }
    }
  }

  private updateTutorialWaypointVisuals(): void {
    if (this.ui.isModalOpen() || this.state.playerHiding) {
      this.preferredTargetId = null;
      this.ui.updateWaypoint(0, 0, '', 0, false);
      this.world.updateFloorGuideDots(this.player.position, null, this.elapsed);
      this.world.updateTargetHighlight(null, this.elapsed);
      return;
    }

    const d = getDict();
    let targetId: string | null = null;
    let targetObj: THREE.Object3D | null = null;
    let targetPos: THREE.Vector3 | null = null;
    let label = '';
    let highlightColor = 0x52ffca;

    if (this.state.chapter === 'tutorial') {
      if (!this.state.clockedIn) {
        targetId = 'time_clock';
        label = d.v4.waypoints.timeClock;
      } else if (!this.state.rulesPinned) {
        targetId = 'rulebook_prop';
        label = d.v4.waypoints.ruleSheet;
      } else if (!this.state.registerOn) {
        targetId = 'register';
        label = d.v4.waypoints.posRegister;
      } else if (!this.state.scannedPractice && !this.held?.item) {
        targetId = 'item_bread';
        label = getLocale() === 'zh' ? '拿起牛奶面包 [E]' : 'Pick Up Milk Bread [E]';
        highlightColor = 0xffd166;
      } else if (!this.state.scannedPractice && this.held?.item) {
        targetId = 'scanner';
        label = getLocale() === 'zh' ? '对准扫码器按 [E]' : 'Scan at Barcode Scanner [E]';
        highlightColor = 0x5bff98;
      } else if (!this.state.checkedCctv) {
        targetId = 'counter_cctv';
        label = d.v4.waypoints.cctvMonitor;
      } else if (!this.state.testedUv) {
        targetId = 'cash_tray';
        label = getLocale() === 'zh' ? '按 [V] 测试紫光验钞笔' : 'Press [V] Test UV Light';
        highlightColor = 0xb37cff;
      } else if (!this.state.testedHide) {
        targetId = 'hide_alcove';
        label = d.v4.waypoints.hideCabinet;
        highlightColor = 0xff9f43;
      }
    } else if (this.state.chapter === 'kopdes_queue') {
      // On Shift 2+ without Assist Mode, hide floating tutorial arrows after shopper #1 while keeping smart [E] checkout magnet active!
      const showCheckoutWaypoints =
        (this.state.shiftNumber || 1) <= 1 ||
        this.state.assistMode === true ||
        this.state.queueIndex === 0;
      const shopper = this.checkout.activeShopper;
      if (this.state.blackoutActive) {
        targetId = 'fuse_breaker';
        label = d.props.fuseBreaker;
        highlightColor = 0xff5e57;
      } else if (
        shopper &&
        this.checkout.phase !== 'browsing' &&
        this.checkout.phase !== 'idle'
      ) {
        if (this.held?.item && !this.held.item.scanned) {
          targetId = 'scanner';
          label = getLocale() === 'zh' ? '扫码器扫描 [E]' : 'Scan Item Here [E]';
          highlightColor = 0x5bff98;
        } else if (this.held?.item && this.held.item.scanned) {
          // Direct post-scan guidance to put scanned item into the Plastic Bag!
          targetId = 'bag_stand';
          label = getLocale() === 'zh' ? '放入购物袋 [E]' : 'Put Scanned Item in Bag [E]';
          highlightColor = 0x52ffca;
        } else if (this.checkout.phase === 'scanning_and_bagging') {
          const nextUnscannedId = shopper.items.find((id) => {
            const it = this.world.items.get(id);
            return it && !it.scanned && !it.held;
          });
          if (nextUnscannedId) {
            targetId = nextUnscannedId;
            label = getLocale() === 'zh' ? '拿起待结商品 [E]' : 'Pick Up Item [E]';
            highlightColor = 0xffd166;
          }
        } else if (this.checkout.phase === 'awaiting_payment') {
          targetId = 'cash_tray';
          label =
            getLocale() === 'zh'
              ? '先按 [V] 照钞票, 再按 [E] 点收现金'
              : '[V] UV Check Cash, then [E] Take Cash';
          highlightColor = 0xb37cff;
        } else if (this.checkout.phase === 'awaiting_change') {
          // Do NOT project a floating waypoint over the POS LCD while .change-strip [1]-[4] buttons are active!
          targetId = null;
        } else if (this.checkout.phase === 'ready_to_hand_bag') {
          targetId = 'bag_stand';
          label = getLocale() === 'zh' ? '按 [E] 递出购物袋' : 'Hand Over Bag [E]';
          highlightColor = 0x52ffca;
        }
      }

      this.preferredTargetId = targetId;
      if (!showCheckoutWaypoints && !this.state.blackoutActive) {
        this.ui.updateWaypoint(0, 0, '', 0, false);
        this.world.updateFloorGuideDots(this.player.position, null, this.elapsed);
        this.world.updateTargetHighlight(null, this.elapsed);
        return;
      }
    }

    this.preferredTargetId = targetId;
    targetObj = targetId ? this.world.getInteractableObject(targetId) : null;

    if (targetObj) {
      targetPos = this.world.updateTargetHighlight(targetObj, this.elapsed, highlightColor);
    } else {
      this.world.updateTargetHighlight(null, this.elapsed);
    }

    if (!targetPos) {
      this.ui.updateWaypoint(0, 0, '', 0, false);
      this.world.updateFloorGuideDots(this.player.position, null, this.elapsed);
      return;
    }

    const dist = this.player.position.distanceTo(targetPos);
    if (this.state.chapter === 'tutorial' || dist > 2.6) {
      this.world.updateFloorGuideDots(this.player.position, targetPos, this.elapsed);
    } else {
      this.world.updateFloorGuideDots(this.player.position, null, this.elapsed);
    }

    // Accurate 3D -> 2D projection with behind-camera sign inversion fix & viewport-edge directional clamping!
    this.wpProjVec.copy(targetPos).project(this.camera);
    const behind = this.wpProjVec.z > 1;
    let ndcX = this.wpProjVec.x;
    let ndcY = this.wpProjVec.y;
    if (behind) {
      ndcX = -ndcX;
      ndcY = -ndcY;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    let sx = (ndcX * 0.5 + 0.5) * w;
    let sy = (-ndcY * 0.5 + 0.5) * h;
    const minX = 90;
    const maxX = w - 90;
    const minY = 78;
    const maxY = h - 132;

    const isOffscreen = behind || sx < minX || sx > maxX || sy < minY || sy > maxY;
    let dirGlyph = 'v';
    if (isOffscreen) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      let dx = sx - cx;
      let dy = sy - cy;
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) dx = 1;
      const halfW = (maxX - minX) * 0.5;
      const halfH = (maxY - minY) * 0.5;
      const scale = Math.min(
        Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : 9999,
        Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : 9999
      );
      sx = cx + dx * scale;
      sy = cy + dy * scale;
      if (Math.abs(dx) >= Math.abs(dy)) {
        dirGlyph = dx < 0 ? '<' : '>';
      } else {
        dirGlyph = dy < 0 ? '^' : 'v';
      }
    }

    this.ui.updateWaypoint(sx, sy, label, dist, true, dirGlyph, isOffscreen);
  }

  private updateRuleSystems(dt: number, isSprinting: boolean, holdingBreathInput = false): void {
    const d = getDict();

    // Hold Breath inside Louver Cabinet ([Space]) + Visceral Stealth Audio
    this.state.holdingBreath = this.state.playerHiding && holdingBreathInput && this.state.breathStamina > 2;
    if (this.state.holdingBreath && !this.wasHoldingBreath) {
      this.audio.playBreathInhale();
    } else if (!this.state.holdingBreath && this.wasHoldingBreath) {
      this.audio.playBreathExhale(this.state.breathStamina < 15);
    }
    this.wasHoldingBreath = this.state.holdingBreath;

    if (this.state.holdingBreath) {
      this.state.breathStamina = Math.max(0, this.state.breathStamina - dt * 18);
      this.hideBreathProgress += dt;
      if (this.state.chapter === 'tutorial' && this.hideBreathProgress >= 0.45) {
        this.tutorialHideTestedInCabinet = true;
      }
    } else {
      this.state.breathStamina = Math.min(100, this.state.breathStamina + dt * 24);
      if (!this.state.playerHiding) this.hideBreathProgress = 0;
    }

    if (this.state.playerHiding) {
      const stress = Math.max(
        1 - this.state.breathStamina / 100,
        this.redGuestHideTimer > 0 ? 0.65 : 0.18
      );
      const beatInterval = 0.88 - stress * 0.42; // 68 BPM -> 130 BPM
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= beatInterval) {
        this.heartbeatAccum = 0;
        this.audio.playHeartbeatThump(0.45 + stress * 0.55);
      }
    } else {
      this.heartbeatAccum = 0;
    }

    // Track breath exhaustion inside Louver Cabinet -> E23 if exhausted 3x while threat is active
    const threatWaiting = Boolean(this.activeChase || this.redGuestHideTimer > 0 || this.state.blackoutActive);
    if (this.state.playerHiding && threatWaiting && this.state.breathStamina <= 0.5) {
      if (!this.breathWasZero) {
        this.breathWasZero = true;
        this.breathExhaustCount += 1;
        if (this.breathExhaustCount >= 3) {
          const threatActor = this.activeChase?.entity ?? (this.redGuestHideTimer > 0 ? 'red_guest' : 'watcher');
          this.triggerTrueJumpscare(threatActor, 'cabinet_breath_exhausted', { ending: 'E23' });
          return;
        }
      }
    } else if (this.state.breathStamina > 25) {
      this.breathWasZero = false;
    }

    // Proximity Heartbeat Audio for nearest stalking entity
    let nearestThreatDist: number | null = null;
    if (this.activeChase) {
      nearestThreatDist = this.player.position.distanceTo(
        this.actors.get(this.activeChase.entity).root.position
      );
    } else if (this.redGuestHideTimer > 0) {
      nearestThreatDist = this.player.position.distanceTo(this.actors.get('red_guest').root.position);
    } else if (this.state.blackoutActive && this.actors.get('watcher').active) {
      nearestThreatDist = this.player.position.distanceTo(this.actors.get('watcher').root.position);
    } else if (this.state.chapter === 'boss_lockdown') {
      nearestThreatDist = this.player.position.distanceTo(
        this.actors.get('boss_manager').root.position
      );
    }
    this.audio.setProximityHeartbeat(nearestThreatDist);

    // 01:00 AM Shelf Peek Watcher hides quickly when spotted or zoomed in with [Q]
    if (this.shelfPeekActive) {
      this.shelfPeekTimer -= dt;
      const watcherPos = this.actors.get('watcher').root.position;
      const toWatcher = new THREE.Vector3()
        .subVectors(watcherPos, this.player.position)
        .setY(0)
        .normalize();
      this.camera.getWorldDirection(this.tmpCamLookDir);
      const spotted =
        this.tmpCamLookDir.dot(toWatcher) > (this.state.inspectingCloseUp ? 0.82 : 0.91);
      if (spotted || this.shelfPeekTimer <= 0) {
        this.shelfPeekActive = false;
        this.actors.setLoopClipOverride('watcher', null);
        this.actors.hide('watcher');
        if (spotted) {
          this.audio.playShelfCreak({ x: watcherPos.x, z: watcherPos.z }, this.player.position, this.player.yaw);
          this.audio.playWhisperBehindEar(1);
        }
      }
    }

    // 02:30 AM Window Peeker timeout
    if (this.windowPeekerActive) {
      this.windowPeekerTimer -= dt;
      if (this.windowPeekerTimer <= 0) {
        this.windowPeekerActive = false;
        this.actors.setLoopClipOverride('outside', null);
        this.actors.hide('outside');
      }
    }

    // 02:00 AM Mid-Shift Blackout countdown -> E20 Prey in the Dark if ignored or caught sprinting near stalker
    if (this.state.blackoutActive) {
      this.blackoutFailTimer -= dt;
      if (!this.activeChase && this.actors.get('watcher').active) {
        const wDist = this.actors.moveToward(
          'watcher',
          this.state.playerHiding ? 1.5 : this.player.position.x,
          this.state.playerHiding ? 0.5 : this.player.position.z,
          isSprinting ? 2.25 : 1.05,
          dt,
          this.world.colliders
        );
        if (!this.state.playerHiding && wDist < 0.95) {
          this.triggerTrueJumpscare('watcher', 'blackout_caught', { ending: 'E20' });
          return;
        }
      }
      if (this.blackoutFailTimer <= 0) {
        this.triggerTrueJumpscare('watcher', 'blackout_timeout', { ending: 'E20' });
        return;
      }
    }

    // E16: Ignored Customer Queue on Shift 2+ (> 95s stalling after arriving at counter)
    const activeShopper = this.checkout.activeShopper;
    if (
      activeShopper &&
      this.checkout.phase !== 'idle' &&
      this.checkout.phase !== 'browsing' &&
      (this.state.shiftNumber || 1) >= 2 &&
      !this.state.blackoutActive
    ) {
      this.shopperWaitSec += dt;
      if (this.shopperWaitSec >= 95) {
        this.triggerV2Ending('E16');
        return;
      }
    } else {
      this.shopperWaitSec = 0;
    }

    // Uncanny Face Stare: Staring at nv_invisible or cursed_mask drains Composure (faster during [Q] Close-Up!)
    const drainsComposure =
      activeShopper?.tell === 'nv_invisible' ||
      activeShopper?.tell === 'cursed_mask_void' ||
      activeShopper?.tell === 'cursed_mask_smile';
    if (drainsComposure && activeShopper && this.checkout.phase !== 'browsing' && !this.state.playerHiding) {
      const lookDir = new THREE.Vector3();
      this.camera.getWorldDirection(lookDir);
      const toFace = new THREE.Vector3(-5.0, 1.56, 4.15).sub(this.camera.position).normalize();
      const dotThresh = this.state.inspectingCloseUp ? 0.9 : 0.935;
      const drainRate = this.state.inspectingCloseUp ? 42.0 : 28.5;
      if (lookDir.dot(toFace) > dotThresh) {
        this.state.composure = Math.max(0, this.state.composure - dt * drainRate);
        this.ui.setAlert(d.v4.composureWarning);
        if (this.state.composure <= 0) {
          this.state.composure = 100;
          this.state.queueIndex += 1;
          this.clearCounterItems(activeShopper);
          this.checkout.clear();
          this.triggerTrueJumpscare(activeShopper.actorId, 'unblinking_stare', {
            ending: (this.state.shiftNumber || 1) >= 2 || this.state.strikes >= 1 ? 'E18' : undefined,
            strikeReason: d.v4.composureWarning,
            advanceQueue: true,
          });
          return;
        }
      } else {
        this.state.composure = Math.min(100, this.state.composure + dt * 20);
        if (this.state.composure > 85) this.ui.setAlert(null);
      }
    } else {
      this.state.composure = Math.min(100, this.state.composure + dt * 30);
    }

    // q6_red_guest_lure: Hide in Louver Cabinet + Hold Breath until footsteps fade!
    if (activeShopper?.tell === 'full_name_lure' && this.redGuestHideTimer > 0) {
      if (this.state.playerHiding && this.state.holdingBreath && this.hideBreathProgress >= 2.0) {
        // Survived Red Guest by hiding & holding breath! Red Guest walks out through the glass doors!
        const departingRed = activeShopper.actorId;
        this.redGuestHideTimer = 0;
        this.hideBreathProgress = 0;
        this.clearCounterItems(activeShopper);
        this.checkout.clear();
        this.world.setCounterOrderVisuals(false, 'none', 0);
        this.world.setLockdownMode(false, false);
        this.state.anomaliesRejected += 1;
        this.state.wagesEarned += 20;
        this.state.evidence += 1;
        this.ui.setAlert(null);
        this.ui.showSubtitle(d.speakers.system, d.v4.redGuestHideSaved, 4500);
        this.state.queueIndex += 1;
        this.walkShopperOutAndAdvance(departingRed, undefined, false);
      } else {
        this.redGuestHideTimer -= dt;
        if (this.redGuestHideTimer <= 0) {
          this.world.setLockdownMode(false, false);
          this.clearCounterItems(activeShopper);
          this.checkout.clear();
          this.world.setCounterOrderVisuals(false, 'none', 0);
          this.state.queueIndex += 1;
          this.triggerTrueJumpscare(activeShopper.actorId, 'red_guest_timeout', {
            ending: 'E17',
          });
          return;
        }
      }
    }

    if (this.bellRingWindow > 0) {
      this.bellRingWindow -= dt;
      if (this.bellRingWindow <= 0) this.bellRingCount = 0;
    }

    // Random exterior lightning flash + thunder crack every ~25..40s illuminating Watcher silhouette!
    this.lightningCooldown -= dt;
    if (this.lightningCooldown <= 0) {
      this.lightningCooldown = 25 + Math.random() * 15;
      this.world.triggerLightningFlash();
      this.audio.playLightningCrack();
    }

    // Spatial eerie breathing when player approaches the dim Warehouse / Stockroom doorway!
    this.warehouseBreathCooldown = Math.max(0, this.warehouseBreathCooldown - dt);
    if (
      this.warehouseBreathCooldown <= 0 &&
      this.player.position.z < -2.8 &&
      Math.abs(this.player.position.x + 2.5) < 2.8
    ) {
      this.warehouseBreathCooldown = 28;
      this.audio.playWarehouseBreathing();
    }

    // Rule 02: Unattended Counter > 180s -> E08 if duplicate already used, else manifestation
    const nearCounter =
      Math.hypot(this.player.position.x + 5.0, this.player.position.z - 2.2) < 4.5;
    if (nearCounter) {
      this.awayFromCounterSec = 0;
    } else if (this.state.chapter !== 'tutorial' && !this.state.chapter.startsWith('boss_')) {
      this.awayFromCounterSec += dt;
      if (this.awayFromCounterSec > 180 && this.state.rulePhases.R02 !== 'manifestation') {
        if (this.state.duplicateRecoveryUsed) {
          this.triggerV2Ending('E08');
          return;
        }
        this.triggerRuleViolation('R02');
      }
    }

    // Rule 03: Microwave countdown
    if (this.microwaveRunning) {
      this.microwaveTimer -= dt;
      const secs = Math.max(0, Math.ceil(this.microwaveTimer));
      this.world.updateMicrowaveDisplay(`00:${String(secs).padStart(2, '0')}`);
      const yawDiff = Math.abs(
        Math.atan2(
          Math.sin(this.player.yaw - this.microwaveStartYaw),
          Math.cos(this.player.yaw - this.microwaveStartYaw)
        )
      );
      if (yawDiff > 1.35 && this.state.rulePhases.R03 !== 'manifestation') {
        this.triggerRuleViolation('R03');
      }
      if (this.microwaveTimer <= 0) {
        this.microwaveRunning = false;
        this.world.setMicrowaveActive(false);
        this.world.updateMicrowaveDisplay('00:00');
        this.audio.setMicrowaveRunning(false);
        this.audio.playMicrowaveBeep();
        this.state.rulePhases.R03 = 'recovered';
        this.ui.setAlert(null);
      }
    }

    // Rule 06: Fridge knocking & Cold Storage Ending E09 if mash ignored
    if (this.fridgeKnocking && !this.fridgeGrabActive) {
      this.fridgeKnockTimer -= dt;
      if (this.fridgeKnockTimer <= 0) {
        this.fridgeKnocking = false;
        this.world.setFridgeTremble(0, false);
        this.state.rulePhases.R06 = 'recovered';
      }
    }
    if (this.fridgeGrabActive) {
      this.fridgeGrabTimeoutSec -= dt;
      if (this.fridgeGrabTimeoutSec <= 0) {
        this.fridgeGrabActive = false;
        this.ui.setEscapeMashVisible(false);
        this.triggerTrueJumpscare('outside', 'cold_storage_fridge', { ending: 'E09' });
        return;
      }
    }

    if (
      this.world.reflectionGhost.visible &&
      !this.state.scaresTriggered.includes('reflectionMismatch') &&
      Math.hypot(this.player.position.x - 6.8, this.player.position.z - 0.8) < 2.2
    ) {
      this.triggerScare('reflectionMismatch');
    }

    if (
      this.world.footprintsGroup.visible &&
      this.state.rulePhases.R07 === 'warning' &&
      this.player.position.z < -5.2 &&
      this.player.position.x < -0.5
    ) {
      this.triggerRuleViolation('R07');
    }

    if (
      this.state.rulePhases.R09 === 'manifestation' &&
      this.state.rulesScrambledUntil > 0 &&
      Date.now() >= this.state.rulesScrambledUntil
    ) {
      this.state.rulesScrambledUntil = 0;
      this.recoverRule('R09');
    }

    // Active Monster Chase loop (Hiding under counter or closing Rolling Shutter protects player!)
    if (this.activeChase) {
      if (this.activeChase.telegraphSec > 0) {
        this.activeChase.telegraphSec -= dt;
        this.actors.facePoint(
          this.activeChase.entity,
          this.player.position.x,
          this.player.position.z
        );
        if (this.activeChase.telegraphSec <= 0) {
          this.actors.setTelegraphing(this.activeChase.entity, false);
        }
      } else {
        this.activeChase.remainingSec -= dt;

        // If player is safely hidden inside Enclosed Louver Cabinet, entity wanders center aisle!
        const protectedAtCounter = this.state.playerHiding;
        const targetX = protectedAtCounter ? 1.4 : this.player.position.x;
        const targetZ = protectedAtCounter ? 0.5 : this.player.position.z;

        const chaseSpeed =
          this.activeChase.ruleId === 'R04' && isSprinting
            ? this.activeChase.speed * 1.55
            : this.activeChase.speed;
        const dist = this.actors.moveToward(
          this.activeChase.entity,
          targetX,
          targetZ,
          chaseSpeed,
          dt,
          this.world.colliders
        );
        this.footstepSoundTimer -= dt;
        if (this.footstepSoundTimer <= 0) {
          this.footstepSoundTimer = 0.55;
          const pos = this.actors.get(this.activeChase.entity).root.position;
          this.audio.playSpatialFootstep(pos, true);
        }

        if (!protectedAtCounter && dist < 0.92) {
          const ruleId = this.activeChase.ruleId;
          const entity = this.activeChase.entity;
          this.actors.setTelegraphing(entity, false);
          this.activeChase = null;
          if (ruleId !== 'BOSS') {
            this.state.rulePhases[ruleId] = 'recovered';
            const fatalCode: V2EndingCode | undefined =
              this.state.strikes + 1 >= this.state.maxStrikes
                ? 'E03'
                : ruleId === 'R08'
                  ? 'E19'
                  : undefined;
            this.triggerTrueJumpscare(entity, `chase_caught_${ruleId}`, {
              ending: fatalCode,
              strikeReason: d.rules[ruleId].capturedReset,
            });
            return;
          }
          this.actors.hide(entity);
          this.player.teleport(-5.0, 1.65, Math.PI, -0.05);
        } else if (this.activeChase.remainingSec <= 0) {
          const rid = this.activeChase.ruleId;
          const entity = this.activeChase.entity;
          this.actors.setTelegraphing(entity, false);
          this.actors.hide(entity);
          this.activeChase = null;
          this.ui.setAlert(null);
          if (rid !== 'BOSS') this.recoverRule(rid);
        }
      }
    }

    if (this.state.chapter === 'boss_lockdown') {
      this.bossTeleportTimer -= dt;
      if (this.bossTeleportTimer <= 0) {
        this.bossTeleportTimer = 4.2;
        const spots: [number, number][] = [
          [0, 6.2],
          [3.0, 2.2],
          [-0.4, -2.5],
          [3.2, -5.8],
        ];
        const pick = spots[Math.floor(Math.random() * spots.length)];
        const boss = this.actors.get('boss_manager');
        boss.root.position.set(pick[0], 0, pick[1]);
        this.actors.facePoint('boss_manager', this.player.position.x, this.player.position.z);
        this.audio.playSpatialFootstep(boss.root.position, true);
      }
    }
  }

  private getCurrentObjectiveText(): string {
    const d = getDict();
    if (this.state.playerHiding) return d.v2.hud.hidingStatus;
    switch (this.state.chapter) {
      case 'tutorial':
        if (!this.state.clockedIn) return d.v4.tutorialSteps.step1Clock;
        if (!this.state.rulesPinned) return d.v4.tutorialSteps.step2PinRules;
        if (!this.state.registerOn || !this.state.scannedPractice) return d.v4.tutorialSteps.step3PosBread;
        if (!this.state.checkedCctv || !this.state.testedUv) return d.v4.tutorialSteps.step4CctvUv;
        return d.v4.tutorialSteps.step5HideCabinet;
      case 'kopdes_queue': {
        const s = this.checkout.activeShopper;
        if (!s) return d.v2.hud.noCustomer;
        const name = d.v2.shoppers[s.shopperKey].name;
        if (this.checkout.phase === 'browsing') return `${name}...`;
        if (this.checkout.phase === 'scanning_and_bagging') {
          return `${name} · ${d.v2.hud.bagProgress
            .replace('{done}', String(this.checkout.baggedCount))
            .replace('{total}', String(this.checkout.totalItems))}`;
        }
        if (this.checkout.phase === 'awaiting_payment') return `${name} · ${d.v2.props.cashTray}`;
        if (this.checkout.phase === 'awaiting_change') return `${name} · ${d.v2.hud.selectChange}`;
        return `${name} · ${d.v2.hud.handBagBtn}`;
      }
      case 'shift_chime':
        return d.branches.branchD.title;
      case 'shift_final_call':
        return d.branches.branchE.title;
      case 'boss_audit':
        return d.boss.phase1.title;
      case 'boss_lockdown':
        return this.state.breakerTripped
          ? d.boss.phase2.breakerObjective
          : d.boss.phase2.registerObjective;
      case 'boss_final_customer':
        return d.boss.phase3.title;
      default:
        return d.titleScreen.title;
    }
  }

  private getItemLabel(itemId: string): string {
    const d = getDict();
    switch (itemId) {
      case 'item_snack':
        return d.v2.items.snackChips;
      case 'item_tea':
        return d.v2.items.teaCarton;
      case 'item_bread':
        return d.v2.items.milkBread;
      case 'item_rice':
        return d.v2.items.riceSack;
      case 'item_noodles':
        return d.v2.items.cupNoodles;
      case 'item_coffee':
        return d.v2.items.cannedCoffee;
      case 'item_water':
        return d.v2.items.waterBottle;
      case 'item_juice_1':
        return d.v2.items.juiceBox;
      case 'item_juice_2':
        return d.items.juiceUnknown;
      default:
        return itemId.replace('item_', '').toUpperCase();
    }
  }

  private getHeldLabel(): string | null {
    if (!this.held) return null;
    const d = getDict();
    if (this.held.kind === 'badge') return d.items.employeeBadge;
    if (this.held.kind === 'mop') return d.items.mopBucket;
    if (this.held.kind === 'crate') return d.v2.items.restockCrate;
    if (this.held.kind === 'item' && this.held.item) {
      return this.getItemLabel(this.held.item.id);
    }
    return null;
  }

  private getInteractPromptLabel(t: StoreInteractable): string {
    const d = getDict();
    switch (t.kind) {
      case 'item':
        return `${d.hud.pickUp}: ${this.getItemLabel(t.id)}`;
      case 'scanner':
        return d.hud.scan;
      case 'bag_stand':
        return this.checkout.phase === 'ready_to_hand_bag'
          ? d.v2.hud.handBagBtn
          : d.v2.props.bagStand;
      case 'cash_tray':
        return d.v2.props.cashTray;
      case 'reject_bell':
        return d.v4.politeRefusalBtn;
      case 'counter_cctv':
        if (t.id === 'counter_cctv_cam') {
          return `${d.cctv.header}: CAM 0${((this.counterCctvCamIndex + 1) % 4) + 1}`;
        }
        if (t.id === 'counter_cctv_nv') {
          return d.v2.hud.nightVisionBtn;
        }
        return d.v2.props.counterCctv;
      case 'hide_alcove':
        return this.state.playerHiding ? d.v4.exitCabinetBtn : d.v4.hideCabinetBtn;
      case 'vintage_radio':
        return d.v2.hud.radioOffPrompt;
      case 'restock_crate':
        return d.v2.hud.takeCratePrompt;
      case 'shelf_slot':
        return d.v2.hud.restockPrompt;
      case 'flying_goods':
        return d.v2.hud.fixFlyingPrompt;
      case 'rulebook_prop':
        return d.hud.rulebook;
      case 'cctv_desk':
        return d.hud.cctv;
      case 'service_bell':
        return d.hud.bell;
      case 'time_clock':
        return d.hud.clockIn;
      case 'register':
        return d.props.register;
      case 'receipt_printer':
        return d.props.receiptPrinter;
      case 'store_phone':
        return d.props.storePhone;
      case 'employee_badge':
        return d.items.employeeBadge;
      case 'manager_terminal':
        return d.props.managerTerminal;
      case 'front_door':
        return d.props.frontDoor;
      case 'microwave':
        return d.props.microwave;
      case 'fridge_door':
        return d.props.fridgeDoor;
      case 'aisle_gate':
        return d.props.aisleGate;
      case 'staff_door':
        return d.props.staffDoor;
      case 'stock_light_switch':
        return d.props.stockLightSwitch;
      case 'delivery_manifest':
        return d.props.deliveryManifest;
      case 'unlisted_package':
        return d.props.unlistedPackage;
      case 'quarantine_cage':
        return d.props.quarantineCage;
      case 'mop_bucket':
        return d.items.mopBucket;
      case 'staff_sink':
        return d.props.staffSink;
      case 'staff_photo':
        return d.props.staffPhoto;
      case 'wet_footprints':
        return d.props.wetFootprints;
      case 'blackout_flashlight':
        return d.v5.flashlightLabel;
      case 'fuse_breaker':
        return d.props.fuseBreaker;
      case 'entrance_sensor':
        return d.props.entranceSensor;
      default:
        return d.hud.interact;
    }
  }

  // =========================================================================
  // DETERMINISTIC DEBUG / PLAYWRIGHT E2E HOOKS (V1 + V2 KOPDES)
  // =========================================================================
  private exposeDebugApi(): void {
    const api = {
      getState: () => ({
        ...this.state,
        fps: this.currentFps,
        locale: getLocale(),
        modal: this.ui.getActiveModal(),
        held: this.getHeldLabel(),
        checkoutPhase: this.checkout.phase,
        activeShopperId: this.checkout.activeShopper?.id ?? null,
        activeShopperIsAnomaly: this.checkout.activeShopper?.isAnomaly ?? false,
        playerPos: {
          x: Number(this.player.position.x.toFixed(2)),
          y: Number(this.player.position.y.toFixed(2)),
          z: Number(this.player.position.z.toFixed(2)),
        },
        playerYaw: Number(this.player.yaw.toFixed(3)),
        playerPitch: Number(this.player.pitch.toFixed(3)),
        cameraFov: Number(this.camera.fov.toFixed(1)),
        jumpscareActive: this.jumpscare.isActive(),
        jumpscarePhase: this.jumpscare.getPhase(),
        allEndingCodes: ALL_V2_ENDINGS,
        activeChase: this.activeChase ? this.activeChase.ruleId : null,
        loadedAudioCount: this.audio.getLoadedSampleCount(),
      }),
      setLocale: (code: LocaleCode) => setLocale(code),
      selectShift: (shiftNum: number) => {
        setHighestUnlockedShift(shiftNum);
        this.selectedShiftNumber = shiftNum;
        this.ui.setSelectedShift(shiftNum);
        if (this.ui.getActiveModal() === 'title') {
          this.ui.showTitle(loadCheckpoint() !== null);
        }
      },
      triggerJumpscare: (
        actorId: ActorId = 'red_guest',
        reason = 'debug_test',
        ending?: V2EndingCode
      ) => this.triggerTrueJumpscare(actorId, reason, { ending }),
      triggerClockEvent: (
        ev:
          | '01:00_shelf_peek'
          | '02:00_blackout'
          | '02:30_window_slam'
          | '03:00_bait_switch'
          | '04:30_sabotage'
      ) => this.triggerClockHorrorEvent(ev),
      setInspecting: (active: boolean) => {
        this.debugInspectOverride = active;
        this.state.inspectingCloseUp = active;
        this.player.setInspecting(active);
      },
      jumpToChapter: (ch: ChapterId) => {
        this.ui.closeModal();
        this.ui.setHudVisible(true);
        this.enterChapter(ch);
      },
      spawnQueueIndex: (idx: number) => {
        this.clearPendingTimeouts();
        this.ui.closeModal();
        this.ui.setHudVisible(true);
        this.state.chapter = 'kopdes_queue';
        this.state.queueIndex = idx;
        this.spawnNextQueueShopper();
      },
      spawnShowcaseProfile: (
        preset:
          | 'nv_student'
          | 'blood_leaf_fake6'
          | 'wet_clump'
          | 'mother_phantom_child'
          | 'cursed_mask_void'
          | 'bait_switch_3am'
          | 'duplicate_clerk'
          | 'red_guest_lure'
      ) => {
        const presets: Record<typeof preset, ShopperProfile> = {
          nv_student: {
            id: 'sc_nv_student',
            actorId: 'student',
            isAnomaly: true,
            tell: 'nv_invisible',
            shopperKey: 'nvPhantom',
            shiftMinute: 72,
            aisleVisit: 'aisle2',
            browseWaypoint: [2.2, 1.1],
            items: ['item_noodles', 'item_water'],
            itemPrices: [5, 5],
            tenderedCash: 10,
            expectedChange: 0,
            uncannyBehavior: 'eye_lock_stare',
            kickOutReaction: 'window_stare',
            triggersEnvEvent: 'flying_goods',
          },
          blood_leaf_fake6: {
            id: 'sc_blood_leaf_fake6',
            actorId: 'polite',
            isAnomaly: true,
            tell: 'blood_leaf_money',
            shopperKey: 'leafPayer',
            shiftMinute: 145,
            aisleVisit: 'aisle3',
            browseWaypoint: [3.6, 0.8],
            items: ['item_water'],
            itemPrices: [5],
            tenderedCash: 5,
            expectedChange: 0,
            uncannyBehavior: 'neck_twitch',
            kickOutReaction: 'window_stare',
            triggersEnvEvent: 'post_2am_phone',
          },
          wet_clump: {
            id: 'sc_wet_clump',
            actorId: 'polite',
            isAnomaly: true,
            tell: 'wet_clump',
            shopperKey: 'blankStare',
            shiftMinute: 162,
            aisleVisit: 'aisle3',
            browseWaypoint: [3.6, 0.8],
            items: ['item_tea', 'item_snack'],
            itemPrices: [5, 5],
            tenderedCash: 10,
            expectedChange: 0,
            uncannyBehavior: 'neck_twitch',
            hasWetClump: true,
            kickOutReaction: 'window_stare',
          },
          mother_phantom_child: {
            id: 'sc_mother_phantom_child',
            actorId: 'mother',
            companionActorId: 'child',
            isAnomaly: true,
            tell: 'phantom_child',
            shopperKey: 'shroudCustomer',
            shiftMinute: 180,
            aisleVisit: 'aisle3',
            browseWaypoint: [3.6, 1.5],
            items: ['item_juice_1', 'item_juice_2'],
            itemPrices: [5, 0],
            tenderedCash: 10,
            expectedChange: 0,
            uncannyBehavior: 'hover_glide',
            kickOutReaction: 'window_stare',
            triggersEnvEvent: 'witching_3am',
          },
          cursed_mask_void: {
            id: 'sc_cursed_mask_void',
            actorId: 'wattan',
            isAnomaly: true,
            tell: 'cursed_mask_void',
            shopperKey: 'blankStare',
            shiftMinute: 155,
            aisleVisit: 'aisle1',
            browseWaypoint: [-0.9, 1.4],
            items: ['item_coffee'],
            itemPrices: [10],
            tenderedCash: 20,
            expectedChange: 10,
            uncannyBehavior: 'neck_twitch',
            maskVariant: 'blank_void',
            kickOutReaction: 'window_stare',
          },
          bait_switch_3am: {
            id: 'sc_bait_switch_3am',
            actorId: 'student',
            isAnomaly: true,
            tell: 'bait_switch_3am',
            shopperKey: 'hungryStudent',
            shiftMinute: 185,
            aisleVisit: 'aisle2',
            browseWaypoint: [2.2, 1.1],
            items: ['item_bread'],
            itemPrices: [5],
            tenderedCash: 10,
            expectedChange: 5,
            uncannyBehavior: 'eye_lock_stare',
            kickOutReaction: 'glass_slam_return',
          },
          duplicate_clerk: {
            id: 'sc_duplicate_clerk',
            actorId: 'duplicate_clerk',
            isAnomaly: true,
            tell: 'back_head_twist',
            shopperKey: 'backHead',
            shiftMinute: 285,
            aisleVisit: 'aisle2',
            browseWaypoint: [2.2, 1.8],
            items: ['item_noodles'],
            itemPrices: [5],
            tenderedCash: 10,
            expectedChange: 5,
            uncannyBehavior: 'head_snap_180',
            kickOutReaction: 'glass_slam_return',
          },
          red_guest_lure: {
            id: 'sc_red_guest_lure',
            actorId: 'red_guest',
            isAnomaly: true,
            tell: 'full_name_lure',
            shopperKey: 'nameCaller',
            shiftMinute: 315,
            aisleVisit: 'aisle1',
            browseWaypoint: [-0.9, 2.0],
            items: ['item_tea'],
            itemPrices: [5],
            tenderedCash: 10,
            expectedChange: 5,
            uncannyBehavior: 'hover_glide',
            kickOutReaction: 'glass_slam_return',
            reactionWindowSec: 15.0,
          },
        };
        this.clearPendingTimeouts();
        this.ui.closeModal();
        this.ui.setHudVisible(true);
        this.state.chapter = 'kopdes_queue';
        if (this.activeShiftQueue.length === 0) {
          this.activeShiftQueue = [...KOPDES_SHIFT_QUEUE];
        }
        const slot = Math.min(this.state.queueIndex, this.activeShiftQueue.length - 1);
        this.state.queueIndex = Math.max(0, slot);
        this.activeShiftQueue[this.state.queueIndex] = presets[preset];
        this.spawnNextQueueShopper();
      },
      fastArriveCounter: () => {
        const s = this.checkout.activeShopper;
        if (!s) return;
        const a = this.actors.get(s.actorId);
        a.waypoints = [];
        a.root.position.set(-5.0, 0, 4.15);
        this.actors.facePoint(s.actorId, -5.0, 1.65);
        this.actors.setCarryingBasket(s.actorId, false);
        this.actors.playOneShot(s.actorId, 'place_basket');
        if (a.onArrive) {
          const cb = a.onArrive;
          a.onArrive = undefined;
          cb();
        }
      },
      serveCurrentHumanCleanly: () => {
        const s = this.checkout.activeShopper;
        if (!s) return;
        this.checkout.arriveAtCounter();
        for (let i = 0; i < s.items.length; i++) {
          this.checkout.recordItemScanned(5);
          this.checkout.recordItemBagged();
        }
        this.checkout.inspectPaymentTray();
        this.handleGiveChange(s.expectedChange);
        this.handleCompleteHandBag();
      },
      ringRejectBell: () => this.handlePoliteRefusal(),
      politeRefusal: () => this.handlePoliteRefusal(),
      toggleUvLight: () => this.toggleUvLight(),
      crossOutFakeRule6: () => this.handleCrossOutFakeRule6(),
      pickUpItem: (itemId: string) => {
        const item = this.world.items.get(itemId);
        if (!item || item.held) return;
        if (this.held) this.handleDrop();
        item.held = true;
        item.mesh.visible = true;
        item.mesh.position.set(0, 0, 0);
        item.mesh.rotation.set(0, 0, 0);
        item.mesh.scale.setScalar(item.id === 'item_bread' ? 0.56 : 0.62);
        this.player.holdAnchor.add(item.mesh);
        this.held = { kind: 'item', item };
        this.player.hands.setHeldState(true, false);
      },
      triggerLightning: () => {
        this.world.triggerLightningFlash();
        this.audio.playLightningCrack();
      },
      toggleNightVision: () => this.toggleNightVision(),
      toggleHide: () => this.toggleHideUnderCounter(),
      resetBreaker: () => {
        if (this.ui.isModalOpen()) this.ui.closeModal();
        if (this.state.blackoutActive) {
          this.state.blackoutActive = false;
          this.state.breakerTripped = false;
          this.blackoutFailTimer = 0;
          this.world.setMidShiftBlackout(false);
          this.audio.playPowerUp();
          this.actors.hide('watcher');
          this.state.wagesEarned += 10;
          this.state.evidence += 1;
          this.ui.setAlert(null);
        } else if (this.state.chapter === 'boss_lockdown' && this.state.breakerTripped) {
          this.state.breakerTripped = false;
          this.world.setLockdownMode(false, true);
          this.audio.playPowerUp();
          this.ui.setAlert(getDict().boss.phase2.registerObjective);
        }
      },
      restockAll: () => {
        this.state.shelfStock = { aisle1: 4, aisle2: 4, aisle3: 4 };
        this.world.syncShelfStockVisuals(this.state.shelfStock);
      },
      teleport: (x: number, z: number, yaw = 0, pitch = -0.05) =>
        this.player.teleport(x, z, yaw, pitch),
      setLookAngles: (yaw: number, pitch: number) => {
        this.player.yaw = yaw;
        this.player.pitch = Math.max(-1.32, Math.min(1.32, pitch));
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = this.player.yaw;
        this.camera.rotation.x = this.player.pitch;
      },
      setVars: (patch: Partial<ShiftSnapshot>) => Object.assign(this.state, patch),
      triggerRule: (id: RuleId) => this.triggerRuleViolation(id),
      recoverRule: (id: RuleId) => this.recoverRule(id),
      triggerScare: (
        id: 'receiptHand' | 'reflectionMismatch' | 'microwaveLunge' | 'ceilingDrop' | 'duplicateTurn'
      ) => this.triggerScare(id),
      openCctv: (cam = 1) => this.openCctv(cam),
      openRulebook: () => this.openRulebook(),
      openTerminal: () => this.ui.openTerminal(this.state),
      openManifest: () => this.ui.openDeliveryManifest(),
      openBranchD: () => this.openBranchD(),
      openBranchE: () => this.openBranchE(),
      triggerEnding: (id: EndingId) => this.triggerEnding(id),
      triggerV2Ending: (code: V2EndingCode) => this.triggerV2Ending(code),
      completePracticeScan: () => {
        this.state.clockedIn = true;
        this.state.readRulebook = true;
        this.state.rulesPinned = true;
        this.state.registerOn = true;
        this.world.setRegisterPowered(true);
        this.world.updateRegisterDisplay('$0.00', 'READY');
        this.state.scannedPractice = true;
        this.state.checkedCctv = true;
        this.state.testedUv = true;
        this.state.testedHide = true;
        this.audio.playScannerBeep(true);
        this.checkTutorialProgress();
      },
    };
    (window as unknown as { __GAME_DEBUG__: typeof api }).__GAME_DEBUG__ = api;
  }
}
