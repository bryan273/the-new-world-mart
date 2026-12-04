import * as THREE from 'three';
import { getDict, getLocale, LocaleCode, RuleId, setLocale } from '../i18n';
import { settingsStore } from './Settings';
import {
  ChapterId,
  clearCheckpoint,
  createInitialSnapshot,
  EndingId,
  loadCheckpoint,
  saveCheckpoint,
  ShiftSnapshot,
  V2EndingCode,
} from './ShiftState';
import { InputManager } from '../input/InputManager';
import { Soundscape } from '../audio/Soundscape';
import { PickableItem, StoreInteractable, StoreWorld } from '../world/StoreWorld';
import { spawnProp } from '../world/PropCatalog';
import { CCTVRenderer } from '../world/CCTVRenderer';
import { PlayerController } from '../player/PlayerController';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { ActorId, ActorManager } from '../entities/ActorManager';
import { UIManager } from '../ui/UIManager';
import { KOPDES_SHIFT_QUEUE, ShopperProfile } from '../systems/AnomalyRegistry';
import { CheckoutSession } from '../systems/CheckoutSession';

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
  private checkout = new CheckoutSession();

  public state: ShiftSnapshot = createInitialSnapshot();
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
  private openingDoorOpened = false;
  private openingManagerLeft = false;
  private wpProjVec = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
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

    this.ui = new UIManager(uiRoot, {
      onStartNewShift: () => this.startNewShift(),
      onContinueShift: () => this.continueFromCheckpoint(),
      onReturnToTitle: () => this.returnToTitle(),
      onRestartCheckpoint: () => this.restartCurrentChapter(),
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
      if (!this.ui.isModalOpen() && this.checkout.phase === 'awaiting_change') {
        const amounts = [0, 5, 10];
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
    this.input.onChoiceKey = (idx) => this.ui.selectChoiceIndex(idx);
    this.input.onUserGesture = () => this.audio.unlock();
    this.input.onPortraitChange = (blocked) => this.ui.setPortraitBlocked(blocked);
    this.input.onViewportChange = () => this.ui.refreshLayoutForViewport();
    this.ui.setPortraitBlocked(this.input.isPortraitBlocked());

    const applyGraphics = () => {
      const s = settingsStore.get();
      const dpr = Math.min(window.devicePixelRatio || 1, Math.min(1.5, s.dprScale));
      this.renderer.setPixelRatio(dpr);
      this.renderer.shadowMap.enabled = s.shadows && s.graphicsPreset === 'high';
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

  private clearTransientThreatState(): void {
    this.clearPendingTimeouts();
    if (this.activeChase) {
      this.actors.setTelegraphing(this.activeChase.entity, false);
      this.activeChase = null;
    }
    this.awayFromCounterSec = 0;
    this.fridgeGrabActive = false;
    this.fridgeKnocking = false;
    this.fridgeKnockTimer = 0;
    this.fridgeGrabTimeoutSec = 0;
    this.microwaveRunning = false;
    this.microwaveTimer = 0;
    this.trickPhoneRinging = false;
    this.audio.setMicrowaveRunning(false);
    this.audio.setRadioStatic(false);
    this.world.setMicrowaveActive(false);
    this.world.setRadioActive(false);
    this.world.setFridgeTremble(0, false);
    this.world.setFridgeOpen(false);
    this.ui.setEscapeMashVisible(false);
    if (this.state.playerHiding) {
      this.state.playerHiding = false;
      this.player.setHiding(false);
    }
  }

  public returnToTitle(): void {
    this.state.chapter = 'title';
    this.checkout.clear();
    this.clearTransientThreatState();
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
    this.state = createInitialSnapshot();
    this.resetWorldObjects();
    this.state.chapter = 'opening';
    this.openingElapsed = 0;
    this.openingDoorOpened = false;
    this.openingManagerLeft = false;
    this.world.setFrontDoorOpen(false);
    // Outgoing Shift Supervisor (Astra V5 MakeHuman CC0 in Penguin Mart vest) awaits Lin Mo at counter
    this.actors.spawnAt('duplicate_clerk', -4.35, 0, 3.85, 0);
    this.actors.setCarryingBasket('duplicate_clerk', false);
    this.actors.setHeadTwist('duplicate_clerk', 0);
    this.camera.position.set(0, 1.66, 15.6);
    this.camera.lookAt(0, 1.55, 10.2);

    this.ui.showOpeningCinematic(() => {
      this.actors.hide('duplicate_clerk');
      this.world.setFrontDoorOpen(false);
      this.enterChapter('tutorial');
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
      item.mesh.position.copy(item.homePos);
      item.mesh.rotation.set(0, 0, 0);
      item.mesh.visible = true;
      this.scene.add(item.mesh);
    }
    this.world.setCounterOrderVisuals(false, 'none', 0);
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
        this.player.teleport(-5.0, 1.65, Math.PI, -0.05);
        // Place 1 practice milk bread right on the rotated counter for Step 3 onboarding
        this.placeItemOnCounter('item_bread', -5.65, 3.05);
        break;

      case 'kopdes_queue':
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

  public spawnNextQueueShopper(): void {
    const d = getDict();
    if (this.state.queueIndex >= KOPDES_SHIFT_QUEUE.length) {
      // Completed full night shift queue -> proceed to Store Manager Final Inspection!
      this.enterChapter('boss_audit');
      return;
    }

    const profile = KOPDES_SHIFT_QUEUE[this.state.queueIndex];
    this.state.shiftMinutes = profile.shiftMinute;
    this.checkout.startBrowsing(profile);
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.actors.hideAll();

    // Trigger accompanying Kopdes environmental disturbance if scheduled
    this.triggerEnvironmentalEvent(profile.triggersEnvEvent);

    // Shopper approaches from rainy exterior sidewalk (z=14.2), enters automatic sliding doors, browses, then stops at (-5.0, 4.15)
    this.world.flipMaintenancePlacard(false);
    this.state.composure = 100;
    this.redGuestHideTimer = 0;
    this.hideBreathProgress = 0;
    this.actors.spawnAt(profile.actorId, -3.2, 0, 14.2, Math.PI * 0.82);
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

        // Place basket, physical 3D items, and cash/leaf-money onto rotated counter!
        this.checkout.arriveAtCounter();
        const isLeaf = profile.tell === 'leaf_money' || profile.tell === 'back_head_twist';
        this.world.setCounterOrderVisuals(true, isLeaf ? 'leaf' : 'cash', 0);
        this.world.setUvCashHighlight(this.state.uvLightOn, isLeaf);
        profile.items.forEach((itemId, idx) => {
          this.placeItemOnCounter(itemId, -5.58 + idx * 0.28, 3.16);
        });
        this.world.updateRegisterDisplay('$0.00', `${profile.items.length} ITEMS`);

        if (profile.tell === 'back_head_twist') {
          this.actors.setHeadTwist('duplicate_clerk', 0.25);
        }
        if (profile.tell === 'full_name_lure') {
          // Red Guest calls clerk's full name under crimson lights -> Hide immediately!
          this.world.setLockdownMode(false, true);
          this.redGuestHideTimer = 10.5;
          this.ui.setAlert(`${d.v4.hideCabinetBtn} + ${d.v4.holdBreathHint}`);
        }

        const shopperInfo = d.v2.shoppers[profile.shopperKey];
        this.audio.playVoiceCadence(profile.isAnomaly ? 'whisper' : 'customer');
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

  public handlePoliteRefusal(): void {
    if (this.ui.isModalOpen() || this.input.isPortraitBlocked()) return;
    const d = getDict();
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
    this.clearCounterItems(shopper);
    this.checkout.clear();
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.world.setUvCashHighlight(false, false);
    this.world.setLockdownMode(false, false);
    this.redGuestHideTimer = 0;

    if (shopper.tell === 'nv_invisible') {
      // q2_nv_student pays real cash -> MUST serve calmly, refusing gives +1 Strike!
      this.addStrike(d.v4.nvRefusedStrike);
      if (this.state.chapter === 'ending') return;
    } else if (
      shopper.tell === 'leaf_money' ||
      shopper.tell === 'phantom_child' ||
      shopper.tell === 'back_head_twist'
    ) {
      // Correct Polite Refusal! Entity turns away peacefully!
      this.state.anomaliesRejected += 1;
      this.state.wagesEarned += 15;
      this.state.evidence += 1;
      this.world.updateRegisterDisplay('+$15.00', 'MAINTENANCE');
      this.ui.setAlert(null);
      this.scheduleTimeout(() => {
        this.ui.showSubtitle(d.speakers.system, d.v4.politeRefusalSuccess, 4200);
      }, 900);
    } else if (shopper.tell === 'full_name_lure') {
      // Red Guest requires hiding in Louver Cabinet, not talking!
      this.addStrike(d.v2.alerts.strikeAnomaly);
      if (this.state.chapter === 'ending') return;
    } else {
      // Wrong: turned away an innocent human customer -> +1 Strike!
      this.addStrike(d.v4.politeRefusalWrongHuman);
      if (this.state.chapter === 'ending') return;
    }

    this.state.queueIndex += 1;
    this.walkShopperOutAndAdvance(departingActor, departingCompanion, true);
  }

  public handleRejectBell(): void {
    this.handlePoliteRefusal();
  }

  public toggleUvLight(): void {
    if (this.ui.isModalOpen() || this.input.isPortraitBlocked()) return;
    this.state.uvLightOn = !this.state.uvLightOn;
    this.player.hands.setUvLight(this.state.uvLightOn);
    this.audio.playSwitchClick();

    const shopper = this.checkout.activeShopper;
    const isLeaf = Boolean(
      shopper && (shopper.tell === 'leaf_money' || shopper.tell === 'back_head_twist')
    );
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

    // If they paid with cursed Leaf Money and player still processed cash -> Anomaly Strike!
    if (shopper.tell === 'leaf_money') {
      this.state.handsDirty = true;
      this.triggerRuleViolation('R04');
    }

    const res = this.checkout.selectChange(amount);
    this.player.hands.triggerHandOver();
    this.audio.playRegisterDrawer();
    if (!res.exactMatch) {
      this.state.wagesEarned = Math.max(0, this.state.wagesEarned - 5);
      this.ui.showSubtitle(d.speakers.system, d.v2.alerts.wrongChange, 3500);
    }
    this.world.updateRegisterDisplay(`CHG $${amount}`, 'HAND BAG');
  }

  private handleCompleteHandBag(): void {
    const shopper = this.checkout.activeShopper;
    if (!shopper) return;
    const d = getDict();
    this.player.hands.triggerHandOver();
    this.audio.playBagRustle();

    const wasAnomaly = shopper.isAnomaly;
    const tell = shopper.tell;

    const departingActor = shopper.actorId;
    const departingCompanion = shopper.companionActorId;
    this.clearCounterItems(shopper);
    this.checkout.clear();
    this.world.setCounterOrderVisuals(false, 'none', 0);
    this.world.setUvCashHighlight(false, false);

    if (tell === 'nv_invisible') {
      // q2_nv_student: Staying calm and serving with eyes down awards +$25!
      this.state.customersServed += 1;
      this.state.trust += 1;
      this.state.wagesEarned += 25;
      this.state.composure = 100;
      this.world.updateRegisterDisplay('+$25.00', 'CALM SERVE');
      this.ui.setAlert(null);
      this.ui.showSubtitle(d.speakers.system, d.v4.nvStayCalmServed, 4500);
    } else if (wasAnomaly) {
      // FATAL MISTAKE: Served an Anomaly instead of polite refusal / hiding!
      this.state.anomaliesMissed += 1;
      this.addStrike(d.v2.alerts.strikeAnomaly);
      if (this.state.chapter === 'ending') return;
      if (tell === 'full_name_lure') this.triggerRuleViolation('R01');
      else if (tell === 'leaf_money') this.triggerRuleViolation('R04');
      else if (tell === 'back_head_twist') this.triggerRuleViolation('R02');
      else this.triggerScare('microwaveLunge');
    } else {
      // Verified Human Served Cleanly!
      this.state.customersServed += 1;
      this.state.trust += 1;
      this.state.wagesEarned += 20;
      this.world.updateRegisterDisplay('+$20.00', 'THANK YOU');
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

  private addStrike(reason: string): void {
    this.state.strikes += 1;
    this.state.violations += 1;
    this.state.awareness += 2;
    this.audio.playScareSting('high');
    this.player.addCameraShake(settingsStore.get().reducedIntensity ? 0.03 : 0.085, 0.55);
    this.ui.setAlert(`${reason} (${this.state.strikes}/${this.state.maxStrikes})`);

    if (this.state.strikes >= this.state.maxStrikes) {
      this.triggerV2Ending('E03'); // TERMINATED: 3 STRIKES!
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
            const isLeaf =
              this.checkout.activeShopper?.tell === 'leaf_money' ||
              this.checkout.activeShopper?.tell === 'back_head_twist';
            this.world.setCounterOrderVisuals(!allBagged, isLeaf ? 'leaf' : 'cash', ratio);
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

      case 'fuse_breaker':
        this.audio.playSwitchClick();
        if (this.state.chapter === 'boss_lockdown' && this.state.breakerTripped) {
          this.state.breakerTripped = false;
          this.world.setLockdownMode(false, true);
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
          onSelect: () => this.triggerRuleViolation('R08'),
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

  private openBossFinalModal(): void {
    const d = getDict();
    const c = d.boss.phase3.choices;
    const hasTruthReq =
      !this.state.doubleClockOutTrap &&
      ((this.state.evidence >= 2 && this.state.trust >= 1) || this.state.wattanVerifiedCall);
    const allShelvesFull = Object.values(this.state.shelfStock).every((v) => v >= 2);
    const isPerfectS =
      this.state.strikes === 0 &&
      this.state.anomaliesMissed === 0 &&
      this.state.anomaliesRejected >= 3 &&
      allShelvesFull;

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
            else if (isPerfectS) this.triggerV2Ending('E10');
            else this.triggerV2Ending('E01');
          },
        },
        {
          label: c.destroyAndPrint.label,
          hint: hasTruthReq ? c.destroyAndPrint.hint : d.boss.phase3.insufficientEvidenceChase,
          onSelect: () => {
            if (hasTruthReq) {
              this.state.originalRecordPrinted = true;
              this.audio.playReceiptPrinter();
              this.triggerV2Ending(isPerfectS ? 'E10' : 'E02');
            } else {
              this.triggerV2Ending('E01');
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
  private renderCctvToSurface(
    camIndex: number,
    targetCanvas: HTMLCanvasElement,
    anomalyEl: HTMLElement | null = null
  ): void {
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

    if (anomalyEl) anomalyEl.textContent = note;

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

    this.cctvRenderer.renderToCanvas(
      this.renderer,
      this.scene,
      camDef,
      camIndex,
      targetCanvas,
      note,
      delayed,
      {
        onBeforeCctvRender: (_idx, cam, isNv) => {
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
      },
      delayed ? d.cctv.delayedShort : d.cctv.liveShort,
      nv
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
    this.renderCctvToSurface(this.counterCctvCamIndex, this.world.counterCctvCanvas, null);
    this.world.markCounterCctvDirty();
  }

  // =========================================================================
  // MAIN SIMULATION & RENDER LOOP
  // =========================================================================
  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    if (dt > 0) {
      this.fpsSamples.push(1 / dt);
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
      this.player.hands.setHeldState(this.held !== null, this.held?.kind === 'crate');
      const anomalyInStore = Boolean(
        this.checkout.activeShopper?.isAnomaly ||
          this.activeChase ||
          this.state.chapter.startsWith('boss_') ||
          this.state.flyingAnomalyActive
      );
      this.world.setAnomalyPresent(anomalyInStore);
      this.audio.setAnomalyDetune(anomalyInStore);

      if (!paused) {
        this.player.update(dt, frame, this.world.colliders, this.fridgeGrabActive ? 0.1 : 1.0);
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
        };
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
        // Throttle countertop CRT readPixels to 1.25s so main gameplay loop stays silky 60 FPS!
        this.deskCctvAccum += dt;
        const deskInterval = settingsStore.get().reflections ? 1.25 : 2.0;
        if (this.deskCctvAccum >= deskInterval) {
          this.deskCctvAccum = 0;
          this.renderDeskCrtFrame();
        }
      }
    }

    this.world.update(dt, this.elapsed, settingsStore.get().reducedIntensity);
    this.actors.update(dt, this.elapsed, inGameplay && paused);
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

  private updateInEngineOpening(dt: number): void {
    this.openingElapsed += dt;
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
      const lz = 10.0 + (3.85 - 10.0) * s;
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
      // Glance slightly toward Time Clock (-8.68, 1.5, 2.55) then back at Manager (-4.35, 1.54, 3.85)
      const lookClock = u > 0.45 && u < 0.78 ? Math.sin(((u - 0.45) / 0.33) * Math.PI) * 0.55 : 0;
      const lx = -4.35 * (1 - lookClock) + -7.6 * lookClock;
      const lz = 3.85 * (1 - lookClock) + 2.65 * lookClock;
      this.camera.lookAt(lx, 1.54, lz);
    } else {
      // Beat 3: Outgoing Supervisor turns and walks out into the typhoon storm; Lin Mo steps behind register
      if (!this.openingManagerLeft) {
        this.openingManagerLeft = true;
        this.world.setFrontDoorOpen(true);
        this.audio.playDoorChime();
        this.actors.setCarryingBasket('duplicate_clerk', false);
        this.actors.walkPath(
          'duplicate_clerk',
          [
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
      const shopper = this.checkout.activeShopper;
      if (shopper && this.checkout.phase !== 'browsing' && this.checkout.phase !== 'idle') {
        if (this.held?.item && !this.held.item.scanned) {
          targetId = 'scanner';
          label = getLocale() === 'zh' ? '扫码器扫描 [E]' : 'Scan Item Here [E]';
          highlightColor = 0x5bff98;
        } else if (this.held?.item && this.held.item.scanned) {
          // CRITICAL FIX: Direct post-scan guidance to put scanned item into the Plastic Bag!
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
          targetId = 'cash_tray';
          label = getLocale() === 'zh' ? '按 [1]/[2]/[3] 找零' : 'Select Change [1] / [2] / [3]';
          highlightColor = 0xffd166;
        } else if (this.checkout.phase === 'ready_to_hand_bag') {
          targetId = 'bag_stand';
          label = getLocale() === 'zh' ? '按 [E] 递出购物袋' : 'Hand Over Bag [E]';
          highlightColor = 0x52ffca;
        }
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

    // q2_nv_student: Staring at his face > 3.5s drains Composure! Look down at scanner/bag to stay calm.
    const activeShopper = this.checkout.activeShopper;
    if (activeShopper?.tell === 'nv_invisible' && this.checkout.phase !== 'browsing' && !this.state.playerHiding) {
      const lookDir = new THREE.Vector3();
      this.camera.getWorldDirection(lookDir);
      const toFace = new THREE.Vector3(-5.0, 1.56, 4.15).sub(this.camera.position).normalize();
      if (lookDir.dot(toFace) > 0.935) {
        this.state.composure = Math.max(0, this.state.composure - dt * 28.5);
        this.ui.setAlert(d.v4.composureWarning);
        if (this.state.composure <= 0) {
          this.state.composure = 100;
          this.addStrike(d.v4.composureWarning);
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
          this.addStrike(d.v2.alerts.strikeAnomaly);
          if (this.state.chapter !== 'ending') {
            this.clearCounterItems(activeShopper);
            this.actors.hide(activeShopper.actorId);
            this.checkout.clear();
            this.world.setCounterOrderVisuals(false, 'none', 0);
            this.state.queueIndex += 1;
            this.scheduleTimeout(() => {
              if (this.state.chapter === 'kopdes_queue') this.spawnNextQueueShopper();
            }, 1200);
          }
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
        this.triggerV2Ending('E09'); // COLD STORAGE!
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

        if (!protectedAtCounter && dist < 0.85) {
          const ruleId = this.activeChase.ruleId;
          const entity = this.activeChase.entity;
          this.actors.setTelegraphing(entity, false);
          this.actors.hide(entity);
          this.activeChase = null;
          if (ruleId !== 'BOSS') {
            this.state.rulePhases[ruleId] = 'recovered';
            this.addStrike(d.rules[ruleId].capturedReset);
            if (this.state.chapter === 'ending') return;
          }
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
        activeChase: this.activeChase ? this.activeChase.ruleId : null,
        loadedAudioCount: this.audio.getLoadedSampleCount(),
      }),
      setLocale: (code: LocaleCode) => setLocale(code),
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
      restockAll: () => {
        this.state.shelfStock = { aisle1: 4, aisle2: 4, aisle3: 4 };
        this.world.syncShelfStockVisuals(this.state.shelfStock);
      },
      teleport: (x: number, z: number, yaw = 0) => this.player.teleport(x, z, yaw, 0),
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
