import {
  getDict,
  getLocale,
  LOCALE_LABELS,
  LocaleCode,
  onLocaleChange,
  setLocale,
  SUPPORTED_LOCALES,
} from '../i18n';
import { getCoBrandingBadgeHtml, getCreatorCreditsHtml, getPenguinEmblemSvg } from '../core/BrandConfig';
import { applyPreset, GraphicsPreset, settingsStore, TouchMode } from '../core/Settings';
import {
  ALL_V2_ENDINGS,
  EndingId,
  formatShiftClock,
  getHighestUnlockedShift,
  getUnlockedEndings,
  recordUnlockedEnding,
  ShiftSnapshot,
  V2EndingCode,
} from '../core/ShiftState';

export type JumpscareFxState = 'none' | 'silence' | 'lunge' | 'peak' | 'blackout';

const ASSIST_MODE_STORAGE_KEY = 'pm_assist_mode_v5';

export function getChangeOptionsForCheckout(
  expectedChange: number,
  customOptions?: number[]
): number[] {
  if (customOptions && customOptions.length === 4) {
    return [...customOptions];
  }
  const target = Math.max(0, Math.round(expectedChange));
  if (target <= 10 && target % 5 === 0) {
    return [0, 5, 10, 15];
  }
  const step = target % 5 === 0 ? 5 : 2;
  let start = target - step * 2;
  if (start < 0) {
    start = target % step;
  }
  const opts = [start, start + step, start + step * 2, start + step * 3];
  if (!opts.includes(target)) {
    opts[2] = target;
    opts.sort((a, b) => a - b);
  }
  return opts;
}

export interface ChoicePromptData {
  title: string;
  body: string;
  options: { label: string; disabled?: boolean; hint?: string; onSelect: () => void }[];
  cancellable?: boolean;
}

export interface UIActions {
  onStartNewShift: () => void;
  onContinueShift: () => void;
  onReturnToTitle: () => void;
  onRestartCheckpoint: () => void;
  onInteract: () => void;
  onDrop: () => void;
  onInspect: () => void;
  onRingBell: () => void;
  onPoliteRefusal: () => void;
  onToggleUvLight: () => void;
  onToggleHide: () => void;
  onToggleFullscreen: () => void;
  onToggleNightVision: () => void;
  onCrossOutFakeRule6: () => void;
  onIntroVideoStart: () => void;
  onIntroVideoStop: () => void;
  onGiveChange: (amount: number) => void;
  onHandPackedBag: () => void;
  onOpenRulebook: () => void;
  onOpenCctv: () => void;
  onSelectCctvCam: (index: number) => void;
  onTerminalAction: (action: 'verify' | 'reprint' | 'exitAuth' | 'originalRecord') => string;
  onManifestAction: (action: 'quarantine' | 'open' | 'verbal') => void;
  onEscapeMash: () => void;
  onOverlayStateChange: (open: boolean) => void;
  onVirtualJoystick: (x: number, y: number, sprint: boolean) => void;
  onUserGesture: () => void;
  onSelectShift?: (shiftNumber: number) => void;
  onToggleAssistMode?: (enabled: boolean) => void;
}

export interface CheckoutHudInfo {
  step: 1 | 2 | 3 | 4;
  scanned: number;
  bagged: number;
  totalItems: number;
  totalPrice: number;
  tenderedCash: number;
  expectedChange: number;
  changeOptions?: number[];
}

export class UIManager {
  private root: HTMLElement;
  private actions: UIActions;

  // Persistent DOM layers
  private vignetteEl!: HTMLDivElement;
  private uvGlowEl!: HTMLDivElement;
  private jumpscareFxEl!: HTMLDivElement;
  private hudLayer!: HTMLDivElement;
  private clockEl!: HTMLDivElement;
  private statsRowEl!: HTMLDivElement;
  private objEl!: HTMLDivElement;
  private heldEl!: HTMLDivElement;
  private pointerLockHintEl!: HTMLDivElement;
  private waypointEl!: HTMLDivElement;
  private pinboardEl!: HTMLDivElement;
  private pinboardExpanded = false;
  private quickbarEl!: HTMLDivElement;
  private meterEl!: HTMLDivElement;
  private stealthVignetteEl!: HTMLDivElement;
  private checkoutTrackerEl!: HTMLDivElement;
  private changeStripEl!: HTMLDivElement;
  private crosshairEl!: HTMLDivElement;
  private promptBtn!: HTMLButtonElement;
  private alertEl!: HTMLDivElement;
  private subtitleEl!: HTMLDivElement;
  private mashBtn!: HTMLButtonElement;
  private touchLayer!: HTMLDivElement;
  private touchInteractBtn!: HTMLButtonElement;
  private portraitOverlay!: HTMLDivElement;
  private modalHost!: HTMLDivElement;

  private activeModal:
    | 'none'
    | 'title'
    | 'settings'
    | 'pause'
    | 'rulebook'
    | 'cctv'
    | 'terminal'
    | 'manifest'
    | 'choice'
    | 'gallery'
    | 'opening'
    | 'ending' = 'title';
  private returnModalAfterSettings: 'title' | 'pause' | 'none' = 'title';
  private currentChoice: ChoicePromptData | null = null;
  private currentCctvCam = 0;
  private cctvCanvas: HTMLCanvasElement | null = null;
  private cctvAnomalyEl: HTMLDivElement | null = null;
  private terminalStatusText = '';
  private lastSnapshot: ShiftSnapshot | null = null;
  private hasCheckpoint = false;
  private subtitleTimer: number | null = null;
  private introTimers: number[] = [];
  private pointerLocked = false;
  private selectedShiftNumber = 1;
  private assistModeEnabled = false;
  private jumpscareHudHidden = false;

  constructor(root: HTMLElement, actions: UIActions) {
    this.root = root;
    this.actions = actions;
    this.assistModeEnabled = this.readStoredAssistMode();
    this.buildBaseLayers();

    onLocaleChange(() => this.refreshCurrentView());
    settingsStore.subscribe(() => this.applySettingsToUi());
    document.addEventListener('fullscreenchange', () => this.updateHudLabels());
    this.applySettingsToUi();
  }

  private isFullscreen(): boolean {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  private renderQuickLangToggleHtml(): string {
    const isZh = getLocale() === 'zh';
    return `<span class="${isZh ? 'active-lang' : 'inactive-lang'}">简体中文</span><span style="opacity:0.45">|</span><span class="${!isZh ? 'active-lang' : 'inactive-lang'}">EN</span>`;
  }

  private toggleQuickLang(): void {
    const next: LocaleCode = getLocale() === 'zh' ? 'en' : 'zh';
    setLocale(next);
  }

  private readStoredAssistMode(): boolean {
    try {
      return localStorage.getItem(ASSIST_MODE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  public isAssistModeEnabled(): boolean {
    return Boolean(this.assistModeEnabled || this.lastSnapshot?.assistMode);
  }

  public setAssistModeEnabled(enabled: boolean): void {
    this.assistModeEnabled = enabled;
    if (this.lastSnapshot) {
      this.lastSnapshot.assistMode = enabled;
    }
    try {
      localStorage.setItem(ASSIST_MODE_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage access errors
    }
    this.lastPinboardSignature = '';
    this.actions.onToggleAssistMode?.(enabled);
  }

  public getSelectedShift(): number {
    return this.selectedShiftNumber;
  }

  public setSelectedShift(shiftNumber: number): void {
    const unlocked = getHighestUnlockedShift();
    this.selectedShiftNumber = Math.max(1, Math.min(unlocked, Math.floor(shiftNumber || 1)));
  }

  public setJumpscareFx(
    state: JumpscareFxState,
    intensity = 1,
    reducedIntensity = false
  ): void {
    if (!this.jumpscareFxEl) return;
    const clamped = Math.max(0, Math.min(1.5, intensity));
    this.jumpscareFxEl.className = `jumpscare-fx-layer state-${state}${
      reducedIntensity ? ' reduced-intensity' : ''
    }`;
    this.jumpscareFxEl.style.setProperty('--js-intensity', clamped.toFixed(3));
  }

  public setJumpscareHudHidden(hidden: boolean): void {
    this.jumpscareHudHidden = hidden;
    this.hudLayer.classList.toggle('jumpscare-hud-hidden', hidden);
    if (hidden) {
      this.uvGlowEl.classList.add('hidden');
      this.waypointEl.classList.add('hidden');
      this.pointerLockHintEl.classList.add('hidden');
    } else {
      this.uvGlowEl.classList.toggle('hidden', !this.lastSnapshot?.uvLightOn);
      this.applySettingsToUi();
      this.updatePointerLockHint();
    }
  }

  private buildBaseLayers(): void {
    this.root.innerHTML = '';

    this.vignetteEl = document.createElement('div');
    this.vignetteEl.className = 'horror-vignette';
    this.root.appendChild(this.vignetteEl);

    this.uvGlowEl = document.createElement('div');
    this.uvGlowEl.className = 'uv-edge-glow hidden';
    this.root.appendChild(this.uvGlowEl);

    // HUD Layer
    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'hidden';

    const topBar = document.createElement('div');
    topBar.className = 'hud-top';

    const leftBox = document.createElement('div');
    leftBox.className = 'hud-box';
    this.clockEl = document.createElement('div');
    this.clockEl.className = 'hud-clock';
    this.clockEl.textContent = '00:00';
    this.statsRowEl = document.createElement('div');
    this.statsRowEl.className = 'hud-stats-row';
    this.objEl = document.createElement('div');
    this.objEl.className = 'hud-obj';
    this.heldEl = document.createElement('div');
    this.heldEl.className = 'hud-held hidden';
    leftBox.append(this.clockEl, this.statsRowEl, this.objEl, this.heldEl);

    const toolbar = document.createElement('div');
    toolbar.className = 'hud-toolbar';
    toolbar.innerHTML = `
      <button class="lang-quick-pill" data-act="quick-lang" id="btn-hud-lang"></button>
      <button class="hud-btn" data-act="fullscreen" id="btn-fullscreen"></button>
      <button class="hud-btn" data-act="rulebook" id="btn-hud-rulebook"></button>
      <button class="hud-btn" data-act="cctv" id="btn-hud-cctv"></button>
      <button class="hud-btn" data-act="pause" id="btn-hud-pause">[Esc]</button>
    `;
    toolbar.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      this.actions.onUserGesture();
      const act = btn.getAttribute('data-act');
      if (act === 'quick-lang') this.toggleQuickLang();
      if (act === 'fullscreen') this.actions.onToggleFullscreen();
      if (act === 'rulebook') this.actions.onOpenRulebook();
      if (act === 'cctv') this.actions.onOpenCctv();
      if (act === 'pause') this.openPause();
    });

    topBar.append(leftBox, toolbar);

    // Desktop Pointer-Lock Hint Pill
    this.pointerLockHintEl = document.createElement('div');
    this.pointerLockHintEl.className = 'pointer-lock-hint hidden';
    this.pointerLockHintEl.id = 'pointer-lock-hint';

    // 3D Screen-Space Waypoint Arrow
    this.waypointEl = document.createElement('div');
    this.waypointEl.className = 'waypoint-marker hidden';
    this.waypointEl.id = 'hud-waypoint';

    // Always-on Upper-Right HUD Rule Pinboard
    this.pinboardEl = document.createElement('div');
    this.pinboardEl.className = 'hud-rule-pinboard hidden';
    this.pinboardEl.id = 'hud-rule-pinboard';

    this.crosshairEl = document.createElement('div');
    this.crosshairEl.className = 'crosshair';

    this.promptBtn = document.createElement('button');
    this.promptBtn.className = 'interact-prompt hidden';
    this.promptBtn.id = 'btn-hud-interact';
    this.promptBtn.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onInteract();
    });

    this.alertEl = document.createElement('div');
    this.alertEl.className = 'alert-banner hidden';

    this.mashBtn = document.createElement('button');
    this.mashBtn.className = 'interact-prompt escape-mash btn-danger hidden';
    this.mashBtn.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onEscapeMash();
    });

    this.subtitleEl = document.createElement('div');
    this.subtitleEl.className = 'subtitle-bar hidden';
    this.subtitleEl.id = 'subtitle-box';

    // V4.0 Rules-Horror Counter Quickbar: [V] UV Light, [R] Polite Refusal, [H] Hide Cabinet
    this.quickbarEl = document.createElement('div');
    this.quickbarEl.className = 'counter-quickbar';
    this.quickbarEl.innerHTML = `
      <button class="btn-uv-light" id="btn-uv-light"></button>
      <button class="btn-polite-refusal" id="btn-polite-refusal"></button>
      <button class="hud-btn" id="btn-toggle-hide"></button>
    `;
    this.quickbarEl.querySelector('#btn-uv-light')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onToggleUvLight();
    });
    this.quickbarEl.querySelector('#btn-polite-refusal')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onPoliteRefusal();
    });
    this.quickbarEl.querySelector('#btn-toggle-hide')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onToggleHide();
    });

    // Claustrophobic Stealth / Hold-Breath Vignette Overlay
    this.stealthVignetteEl = document.createElement('div');
    this.stealthVignetteEl.className = 'stealth-vignette hidden';
    this.stealthVignetteEl.id = 'hud-stealth-vignette';

    // Composure / Hold-Breath Meter Strip
    this.meterEl = document.createElement('div');
    this.meterEl.className = 'meter-strip hidden';
    this.meterEl.id = 'hud-meter-strip';

    // Live 4-Step POS Checkout Tracker
    this.checkoutTrackerEl = document.createElement('div');
    this.checkoutTrackerEl.className = 'checkout-tracker hidden';
    this.checkoutTrackerEl.id = 'hud-checkout-tracker';

    // Register Change & Hand-Bag Strip
    this.changeStripEl = document.createElement('div');
    this.changeStripEl.className = 'change-strip hidden';
    this.changeStripEl.id = 'change-strip';

    // Touch / Mobile Landscape Controls
    this.touchLayer = document.createElement('div');
    this.touchLayer.className = 'touch-layer hidden';

    const joyZone = document.createElement('div');
    joyZone.className = 'joy-zone';
    const joyKnob = document.createElement('div');
    joyKnob.className = 'joy-knob';
    joyZone.appendChild(joyKnob);
    this.bindVirtualJoystick(joyZone, joyKnob);

    const touchActions = document.createElement('div');
    touchActions.className = 'touch-actions';
    this.touchInteractBtn = document.createElement('button');
    this.touchInteractBtn.className = 'touch-action-big';
    this.touchInteractBtn.id = 'btn-touch-interact';
    this.touchInteractBtn.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onInteract();
    });

    const subRow = document.createElement('div');
    subRow.className = 'touch-action-row';
    const dropBtn = document.createElement('button');
    dropBtn.className = 'touch-action-small';
    dropBtn.id = 'btn-touch-drop';
    dropBtn.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onDrop();
    });
    const uvTouchBtn = document.createElement('button');
    uvTouchBtn.className = 'touch-action-small hidden';
    uvTouchBtn.id = 'btn-touch-uv';
    uvTouchBtn.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onToggleUvLight();
    });
    subRow.append(dropBtn, uvTouchBtn);
    touchActions.append(this.touchInteractBtn, subRow);
    this.touchLayer.append(joyZone, touchActions);

    const bottomCenterStack = document.createElement('div');
    bottomCenterStack.className = 'hud-bottom-center';
    bottomCenterStack.append(
      this.meterEl,
      this.checkoutTrackerEl,
      this.changeStripEl,
      this.promptBtn,
      this.subtitleEl
    );

    this.hudLayer.append(
      this.stealthVignetteEl,
      topBar,
      this.pointerLockHintEl,
      this.waypointEl,
      this.pinboardEl,
      this.quickbarEl,
      this.crosshairEl,
      this.alertEl,
      this.mashBtn,
      bottomCenterStack,
      this.touchLayer
    );
    this.root.appendChild(this.hudLayer);

    // Modal Host
    this.modalHost = document.createElement('div');
    this.root.appendChild(this.modalHost);

    // Persistent Full-Screen GPU Jumpscare FX & Hard Blackout Layer (above HUD, below Ending/Modals)
    this.jumpscareFxEl = document.createElement('div');
    this.jumpscareFxEl.className = 'jumpscare-fx-layer state-none';
    this.jumpscareFxEl.id = 'jumpscare-fx-layer';
    this.jumpscareFxEl.innerHTML = `
      <div class="jumpscare-scanlines"></div>
      <div class="jumpscare-chroma-ring"></div>
    `;
    this.root.appendChild(this.jumpscareFxEl);

    // Portrait Orientation Blocker
    this.portraitOverlay = document.createElement('div');
    this.portraitOverlay.className = 'portrait-overlay hidden';
    this.portraitOverlay.id = 'portrait-blocker';
    this.root.appendChild(this.portraitOverlay);

    this.updateHudLabels();
  }

  private bindVirtualJoystick(zone: HTMLDivElement, knob: HTMLDivElement): void {
    let activeId: number | null = null;
    const maxR = 46;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = zone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / maxR;
      const ny = dy / maxR;
      const sprint = dist > maxR * 0.84;
      this.actions.onVirtualJoystick(nx, ny, sprint);
    };

    zone.addEventListener('pointerdown', (e) => {
      this.actions.onUserGesture();
      activeId = e.pointerId;
      try {
        zone.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      updateStick(e.clientX, e.clientY);
    });

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      updateStick(e.clientX, e.clientY);
    });

    const reset = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.actions.onVirtualJoystick(0, 0, false);
    };
    zone.addEventListener('pointerup', reset);
    zone.addEventListener('pointercancel', reset);
  }

  public setPointerLocked(locked: boolean): void {
    this.pointerLocked = locked;
    this.updatePointerLockHint();
  }

  private updatePointerLockHint(): void {
    if (this.jumpscareHudHidden) {
      this.pointerLockHintEl.classList.add('hidden');
      return;
    }
    const isCoarse =
      window.matchMedia('(pointer: coarse)').matches ||
      (window.innerWidth <= 960 && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
    const show = !this.pointerLocked && !isCoarse && this.activeModal === 'none' && !this.hudLayer.classList.contains('hidden');
    this.pointerLockHintEl.classList.toggle('hidden', !show);
    if (show) {
      this.pointerLockHintEl.textContent = getDict().v4.pointerLockHint;
    }
  }

  public updateWaypoint(
    screenX: number,
    screenY: number,
    label: string,
    distMeters: number,
    visible: boolean,
    dirGlyph = 'v',
    offscreen = false
  ): void {
    if (!visible || this.activeModal !== 'none' || this.jumpscareHudHidden) {
      this.waypointEl.classList.add('hidden');
      return;
    }
    const clampedX = Math.max(84, Math.min(window.innerWidth - 84, screenX));
    const clampedY = Math.max(76, Math.min(window.innerHeight - 130, screenY));
    this.waypointEl.style.left = `${clampedX.toFixed(0)}px`;
    this.waypointEl.style.top = `${clampedY.toFixed(0)}px`;
    this.waypointEl.classList.toggle('offscreen', offscreen);
    this.waypointEl.textContent = `${dirGlyph} ${label} · ${distMeters.toFixed(1)}m`;
    this.waypointEl.classList.remove('hidden');
  }

  private renderRulePinboard(snapshot: ShiftSnapshot, activeTellIdx: number): void {
    const show = snapshot.rulesPinned || snapshot.chapter !== 'tutorial';
    this.pinboardEl.classList.toggle('hidden', !show);
    if (!show) return;

    const allowPinboardGlow =
      (snapshot.shiftNumber ?? 1) <= 1 ||
      snapshot.assistMode === true ||
      this.assistModeEnabled;
    const shownTellIdx = allowPinboardGlow ? activeTellIdx : -1;

    const d = getDict();
    const rules = d.v4.pinboardRules;
    const fake6Html = snapshot.fakeRule6Active
      ? `<div class="pinboard-item fake-rule-6 ${snapshot.uvLightOn && !snapshot.fakeRule6Crossed ? 'uv-exposed' : ''} ${snapshot.fakeRule6Crossed ? 'crossed' : ''}" id="pinboard-fake-rule-6">
          <div><span class="pinboard-num">06</span><b>${d.v4.fakeRule6Text}</b></div>
          ${snapshot.uvLightOn && !snapshot.fakeRule6Crossed ? `<div class="pinboard-uv-reveal">${d.v4.fakeRule6UvHint}</div>` : ''}
        </div>`
      : '';

    this.pinboardEl.innerHTML = `
      <div class="pinboard-header">
        <span class="pinboard-title">${d.v4.pinboardTitle}</span>
        <button class="pinboard-toggle-btn" id="btn-pinboard-toggle">${this.pinboardExpanded ? '[-]' : '[+]'}</button>
      </div>
      <div class="pinboard-list">
        ${rules
          .map(
            (r, i) => `
          <div class="pinboard-item ${i === shownTellIdx ? 'glow-active' : ''}">
            <div class="pinboard-item-line"><span class="pinboard-num">0${i + 1}</span><span>${r.short}</span></div>
            ${this.pinboardExpanded ? `<div class="pinboard-detail">${r.detail}</div>` : ''}
          </div>
        `
          )
          .join('')}
        ${fake6Html}
      </div>
    `;

    this.pinboardEl.querySelector('#btn-pinboard-toggle')?.addEventListener('click', () => {
      this.pinboardExpanded = !this.pinboardExpanded;
      if (this.lastSnapshot) this.renderRulePinboard(this.lastSnapshot, activeTellIdx);
    });
    this.pinboardEl.querySelector('#pinboard-fake-rule-6')?.addEventListener('click', () => {
      if (this.lastSnapshot?.uvLightOn && !this.lastSnapshot.fakeRule6Crossed) {
        this.actions.onCrossOutFakeRule6();
      }
    });
  }

  private updateHudLabels(): void {
    const d = getDict();
    const langBtn = this.hudLayer.querySelector('#btn-hud-lang');
    const fsBtn = this.hudLayer.querySelector('#btn-fullscreen');
    const rb = this.hudLayer.querySelector('#btn-hud-rulebook');
    const cc = this.hudLayer.querySelector('#btn-hud-cctv');
    const dr = this.hudLayer.querySelector('#btn-touch-drop');
    const uvT = this.hudLayer.querySelector('#btn-touch-uv');

    if (langBtn) langBtn.innerHTML = this.renderQuickLangToggleHtml();
    if (fsBtn) fsBtn.textContent = this.isFullscreen() ? d.v4.exitFullscreenBtn : d.v4.fullscreenBtn;
    if (rb) rb.textContent = `[Tab] ${d.hud.rulebook}`;
    if (cc) cc.textContent = `[C] ${d.hud.cctv}`;
    if (dr) dr.textContent = d.hud.drop;
    if (uvT) uvT.textContent = 'UV [V]';

    const uvBtn = this.quickbarEl?.querySelector('#btn-uv-light');
    const polBtn = this.quickbarEl?.querySelector('#btn-polite-refusal');
    const hid = this.quickbarEl?.querySelector('#btn-toggle-hide');
    if (uvBtn) {
      uvBtn.textContent = this.lastSnapshot?.uvLightOn ? d.v4.uvLightOn : d.v4.uvLightBtn;
      uvBtn.classList.toggle('active', Boolean(this.lastSnapshot?.uvLightOn));
    }
    if (polBtn) polBtn.textContent = d.v4.politeRefusalBtn;
    if (hid) hid.textContent = this.lastSnapshot?.playerHiding ? d.v4.exitCabinetBtn : d.v4.hideCabinetBtn;

    this.touchInteractBtn.textContent = d.hud.interact;
    this.mashBtn.textContent = d.hud.escapeMash;
    this.updatePointerLockHint();

    this.portraitOverlay.innerHTML = `
      <div class="portrait-icon"><svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M9 18h6"/></svg></div>
      <h2 style="margin:0 0 8px;color:var(--cyan)">${d.mobileOverlay.rotateTitle}</h2>
      <p style="max-width:320px;color:var(--muted);margin:0">${d.mobileOverlay.rotateDesc}</p>
    `;
  }

  private applySettingsToUi(): void {
    const s = settingsStore.get();
    this.subtitleEl.classList.toggle('large', s.subtitleSize === 'large');

    const isCoarse =
      window.matchMedia('(pointer: coarse)').matches ||
      (window.innerWidth <= 960 && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
    const showTouch =
      !this.jumpscareHudHidden && (s.touchMode === 'on' || (s.touchMode === 'auto' && isCoarse));
    this.touchLayer.classList.toggle('hidden', !showTouch);
    this.hudLayer.classList.toggle('touch-active', showTouch);

    // Guarantee #btn-touch-uv stays hidden whenever .counter-quickbar #btn-uv-light is present
    const quickUvBtn = this.quickbarEl?.querySelector('#btn-uv-light');
    const touchUvBtn = this.touchLayer?.querySelector('#btn-touch-uv');
    if (touchUvBtn && quickUvBtn) {
      touchUvBtn.classList.add('hidden');
    }

    this.updatePointerLockHint();
  }

  public setPortraitBlocked(blocked: boolean): void {
    this.portraitOverlay.classList.toggle('hidden', !blocked);
    if (blocked) {
      const knob = this.touchLayer.querySelector('.joy-knob') as HTMLElement | null;
      if (knob) knob.style.transform = 'translate(0px, 0px)';
    }
  }

  public refreshLayoutForViewport(): void {
    this.applySettingsToUi();
  }

  public isActiveChoiceCancellable(): boolean {
    return this.activeModal !== 'choice' || Boolean(this.currentChoice?.cancellable);
  }

  public setHudVisible(visible: boolean): void {
    this.hudLayer.classList.toggle('hidden', !visible);
    this.updatePointerLockHint();
  }

  private lastPinboardSignature = '';
  private lastStatsSig = '';

  private lastCheckoutTrackerSig = '';
  private lastChangeSig = '';

  public updateHud(
    snapshot: ShiftSnapshot,
    objectiveText: string,
    heldLabel: string | null,
    promptLabel: string | null,
    checkoutMode: 'none' | 'change' | 'hand_bag' = 'none',
    activeTellIdx = -1,
    checkoutInfo: CheckoutHudInfo | null = null
  ): void {
    this.lastSnapshot = snapshot;
    const d = getDict();
    const clk = formatShiftClock(snapshot.shiftMinutes);
    if (this.clockEl.textContent !== clk) this.clockEl.textContent = clk;

    // Claustrophobic Stealth Vignette while hiding / holding breath
    if (snapshot.playerHiding) {
      this.stealthVignetteEl.classList.remove('hidden');
      this.stealthVignetteEl.classList.toggle('holding', snapshot.holdingBreath);
      this.stealthVignetteEl.classList.toggle('critical', snapshot.breathStamina < 28);
    } else {
      this.stealthVignetteEl.classList.add('hidden');
      this.stealthVignetteEl.classList.remove('holding', 'critical');
    }

    // Strike Pips + Shift Wage (only rebuild DOM when values change!)
    const maxStrikes = Math.max(1, snapshot.maxStrikes || 3);
    const shiftNum = snapshot.shiftNumber ?? 1;
    const statsSig = `${getLocale()}|${shiftNum}|${snapshot.strikes}|${maxStrikes}|${snapshot.wagesEarned.toFixed(2)}`;
    if (statsSig !== this.lastStatsSig) {
      this.lastStatsSig = statsSig;
      const pips = Array.from({ length: maxStrikes }, (_, i) => i)
        .map((i) => `<span class="strike-pip ${i < snapshot.strikes ? 'hit' : ''}"></span>`)
        .join('');
      const shiftTag = shiftNum > 5 ? `${d.v5.overtimeTag} ${shiftNum}` : `S${shiftNum}`;
      this.statsRowEl.innerHTML = `
        <span class="hud-shift-badge">${shiftTag}</span>
        <span>${d.v2.hud.strikes}: <span class="strike-pips">${pips}</span></span>
        <span class="hud-wage">${d.v2.hud.wage}: $${snapshot.wagesEarned.toFixed(2)}</span>
      `;
    }

    // Update quickbar toggles (zero emojis, clean monochrome keybinds)
    const uvBtn = this.quickbarEl?.querySelector('#btn-uv-light');
    if (uvBtn) {
      uvBtn.textContent = snapshot.uvLightOn ? d.v4.uvLightOn : d.v4.uvLightBtn;
      uvBtn.classList.toggle('active', snapshot.uvLightOn);
    }
    const hidBtn = this.quickbarEl?.querySelector('#btn-toggle-hide');
    if (hidBtn) {
      hidBtn.textContent = snapshot.playerHiding ? d.v4.exitCabinetBtn : d.v4.hideCabinetBtn;
    }

    this.uvGlowEl.classList.toggle('hidden', !snapshot.uvLightOn || this.jumpscareHudHidden);

    // Re-render always-on HUD Rule Pinboard only when state changes
    const allowPinboardGlow =
      (snapshot.shiftNumber ?? 1) <= 1 ||
      snapshot.assistMode === true ||
      this.assistModeEnabled;
    const pinSig = `${getLocale()}|${snapshot.shiftNumber ?? 1}|${allowPinboardGlow}|${snapshot.rulesPinned}|${snapshot.chapter}|${snapshot.uvLightOn}|${snapshot.fakeRule6Active}|${snapshot.fakeRule6Crossed}|${activeTellIdx}|${this.pinboardExpanded}`;
    if (pinSig !== this.lastPinboardSignature) {
      this.lastPinboardSignature = pinSig;
      this.renderRulePinboard(snapshot, activeTellIdx);
    }

    // Composure or Hold-Breath Meter (zero emojis)
    if (snapshot.playerHiding) {
      this.meterEl.classList.remove('hidden');
      const pct = Math.max(0, Math.min(100, snapshot.breathStamina));
      const color = snapshot.holdingBreath ? '#6ce6f2' : '#45ff9a';
      this.meterEl.innerHTML = `
        <span style="color:${color}">${snapshot.holdingBreath ? d.v4.breathHolding : d.v4.holdBreathHint}</span>
        <div class="meter-track"><div class="meter-fill" style="width:${pct.toFixed(0)}%;background:${color}"></div></div>
      `;
    } else if (snapshot.composure < 98) {
      this.meterEl.classList.remove('hidden');
      const pct = Math.max(0, Math.min(100, snapshot.composure));
      const color = pct < 40 ? '#ff4d5a' : '#f2cf46';
      this.meterEl.innerHTML = `
        <span style="color:${color}">${d.v4.composureLabel} ${pct.toFixed(0)}%</span>
        <div class="meter-track"><div class="meter-fill" style="width:${pct.toFixed(0)}%;background:${color}"></div></div>
      `;
    } else {
      this.meterEl.classList.add('hidden');
    }

    this.objEl.textContent = `${d.hud.objectiveLabel}: ${objectiveText}`;

    // Live 4-Step POS Checkout Tracker
    if (checkoutInfo) {
      this.checkoutTrackerEl.classList.remove('hidden');
      const isZh = getLocale() === 'zh';
      const trackerSig = `${isZh}|${checkoutInfo.step}|${checkoutInfo.scanned}|${checkoutInfo.bagged}|${checkoutInfo.totalItems}`;
      if (trackerSig !== this.lastCheckoutTrackerSig) {
        this.lastCheckoutTrackerSig = trackerSig;
        const s1 = isZh
          ? `1.扫码(${checkoutInfo.scanned}/${checkoutInfo.totalItems})`
          : `1. Scan (${checkoutInfo.scanned}/${checkoutInfo.totalItems})`;
        const s2 = isZh
          ? `2.装袋(${checkoutInfo.bagged}/${checkoutInfo.totalItems})`
          : `2. Pack Bag (${checkoutInfo.bagged}/${checkoutInfo.totalItems})`;
        const s3 = isZh
          ? '3.[V]紫光验钞(蓝=真/红=[R]拒)'
          : '3. [V] UV Cash (Cyan=OK / Red=[R] Refuse)';
        const s4 = isZh ? '4.找零递袋' : '4. Change & Hand Bag';
        this.checkoutTrackerEl.innerHTML = [s1, s2, s3, s4]
          .map(
            (txt, idx) =>
              `<span class="chk-step ${checkoutInfo.step === idx + 1 ? 'current' : checkoutInfo.step > idx + 1 ? 'done' : ''}">${txt}</span>`
          )
          .join('<span class="chk-sep">›</span>');
      }
    } else {
      this.checkoutTrackerEl.classList.add('hidden');
      this.lastCheckoutTrackerSig = '';
    }

    // Register Change / Hand-Bag Strip (with EXPLICIT Total / Paid / Change Due math + Dynamic 4-Option Strip!)
    if (checkoutMode === 'change') {
      this.changeStripEl.classList.remove('hidden');
      const curLoc = getLocale();
      const tot = checkoutInfo ? checkoutInfo.totalPrice : 0;
      const paid = checkoutInfo ? checkoutInfo.tenderedCash : 0;
      const due = checkoutInfo ? checkoutInfo.expectedChange : 0;
      const options = getChangeOptionsForCheckout(due, checkoutInfo?.changeOptions);
      const chgSig = `change|${curLoc}|${tot}|${paid}|${due}|${options.join(',')}`;
      if (this.lastChangeSig !== chgSig) {
        this.lastChangeSig = chgSig;
        const mathBanner =
          curLoc === 'zh'
            ? `应付总额: <b>$${tot.toFixed(2)}</b> · 客人实付: <b>$${paid.toFixed(2)}</b> · 应找零: <b class="chg-due">$${due.toFixed(2)}</b>`
            : curLoc === 'id'
              ? `Total: <b>$${tot.toFixed(2)}</b> · Bayar: <b>$${paid.toFixed(2)}</b> · Kembali: <b class="chg-due">$${due.toFixed(2)}</b>`
              : curLoc === 'vi'
                ? `Tổng: <b>$${tot.toFixed(2)}</b> · Khách đưa: <b>$${paid.toFixed(2)}</b> · Tiền thối: <b class="chg-due">$${due.toFixed(2)}</b>`
                : `Total: <b>$${tot.toFixed(2)}</b> · Paid: <b>$${paid.toFixed(2)}</b> · Change Due: <b class="chg-due">$${due.toFixed(2)}</b>`;
        const optionBtnsHtml = options
          .map((amt, idx) => {
            const label =
              amt === 0
                ? d.v5.changeExactZero
                : d.v5.changeAmountFmt
                    .replace('${amount}', () => `$${amt}`)
                    .replace('{amount}', () => String(amt));
            return `<button class="hud-btn" data-chg="${amt}">[${idx + 1}] ${label}</button>`;
          })
          .join('');
        this.changeStripEl.innerHTML = `
          <div class="change-math-row">${mathBanner}</div>
          <div class="change-btns-row">
            <span class="change-prompt-lbl">${d.v2.hud.selectChange}</span>
            ${optionBtnsHtml}
          </div>
        `;
        this.changeStripEl.querySelectorAll('[data-chg]').forEach((el) => {
          el.addEventListener('click', () => {
            this.actions.onUserGesture();
            this.actions.onGiveChange(Number(el.getAttribute('data-chg')));
          });
        });
      }
    } else if (checkoutMode === 'hand_bag') {
      this.changeStripEl.classList.remove('hidden');
      const hbSig = `hand_bag|${getLocale()}`;
      if (this.lastChangeSig !== hbSig) {
        this.lastChangeSig = hbSig;
        this.changeStripEl.innerHTML = `
          <button class="btn btn-primary" id="btn-hand-packed-bag">[E] ${d.v2.hud.handBagBtn}</button>
        `;
        this.changeStripEl.querySelector('#btn-hand-packed-bag')?.addEventListener('click', () => {
          this.actions.onUserGesture();
          this.actions.onHandPackedBag();
        });
      }
    } else {
      this.changeStripEl.classList.add('hidden');
      this.lastChangeSig = '';
    }

    if (heldLabel) {
      this.heldEl.textContent = `${d.hud.heldPrefix} ${heldLabel}`;
      this.heldEl.classList.remove('hidden');
    } else {
      this.heldEl.classList.add('hidden');
    }

    const effectivePrompt = checkoutMode !== 'none' ? null : promptLabel;
    if (effectivePrompt) {
      this.promptBtn.textContent = `[E] ${effectivePrompt}`;
      this.promptBtn.classList.remove('hidden');
      this.crosshairEl.classList.add('active');
      this.touchInteractBtn.textContent = effectivePrompt;
    } else {
      this.promptBtn.classList.add('hidden');
      this.crosshairEl.classList.remove('active');
      this.touchInteractBtn.textContent = d.hud.interact;
    }

    // Subtle horror vignette based on awareness & composure
    const maxVig = settingsStore.get().reducedIntensity ? 0.22 : 0.54;
    const composureRed = Math.max(0, (100 - snapshot.composure) / 100) * 0.45;
    const redAlpha = Math.min(maxVig, snapshot.awareness * 0.06 + (snapshot.handsDirty ? 0.2 : 0) + composureRed);
    this.vignetteEl.style.boxShadow =
      redAlpha > 0.02 ? `inset 0 0 110px rgba(145, 16, 24, ${redAlpha.toFixed(2)})` : 'none';
  }

  public setAlert(text: string | null): void {
    if (text) {
      this.alertEl.textContent = text;
      this.alertEl.classList.remove('hidden');
    } else {
      this.alertEl.classList.add('hidden');
    }
  }

  public setEscapeMashVisible(visible: boolean, progressText?: string): void {
    this.mashBtn.classList.toggle('hidden', !visible);
    if (progressText) {
      this.mashBtn.textContent = `${getDict().hud.escapeMash} (${progressText})`;
    }
  }

  public showSubtitle(speaker: string, text: string, durationMs = 5200): void {
    if (this.subtitleTimer !== null) window.clearTimeout(this.subtitleTimer);
    this.subtitleEl.innerHTML = `<span class="subtitle-speaker">${speaker}:</span>${text}`;
    this.subtitleEl.classList.remove('hidden');
    this.subtitleTimer = window.setTimeout(() => {
      this.subtitleEl.classList.add('hidden');
      this.subtitleTimer = null;
    }, durationMs);
  }

  public getActiveModal(): string {
    return this.activeModal;
  }

  public isModalOpen(): boolean {
    return this.activeModal !== 'none';
  }

  private clearIntroTimers(): void {
    for (const id of this.introTimers) window.clearTimeout(id);
    this.introTimers = [];
  }

  public closeModal(): void {
    this.clearIntroTimers();
    this.activeModal = 'none';
    this.currentChoice = null;
    this.cctvCanvas = null;
    this.cctvAnomalyEl = null;
    this.modalHost.innerHTML = '';
    this.actions.onOverlayStateChange(false);
    this.updatePointerLockHint();
  }

  private getShiftDisplayTitle(shiftNum: number): string {
    const d = getDict();
    if (shiftNum === 1) return d.v5.shiftNames.shift1;
    if (shiftNum === 2) return d.v5.shiftNames.shift2;
    if (shiftNum === 3) return d.v5.shiftNames.shift3;
    if (shiftNum === 4) return d.v5.shiftNames.shift4;
    if (shiftNum === 5) return d.v5.shiftNames.shift5;
    return `${d.v5.shiftNames.overtime} #${shiftNum}`;
  }

  public showTitle(hasCheckpoint: boolean): void {
    this.hasCheckpoint = hasCheckpoint;
    this.activeModal = 'title';
    this.setHudVisible(false);
    this.actions.onOverlayStateChange(true);
    const d = getDict();
    const curLoc = getLocale();
    const highestUnlocked = getHighestUnlockedShift();
    if (this.selectedShiftNumber > highestUnlocked) {
      this.selectedShiftNumber = highestUnlocked;
    }

    const clerkRoleLine =
      curLoc === 'zh'
        ? '14号夜班店员 · 林默 · 00:00 - 06:00'
        : curLoc === 'id'
          ? 'KASIR #14 · LIN MO · 00:00 - 06:00'
          : curLoc === 'vi'
            ? 'THU NGÂN #14 · LIN MO · 00:00 - 06:00'
            : 'CLERK #14 · LIN MO · 00:00 - 06:00';

    const shiftPillsHtml = Array.from({ length: 10 }, (_, idx) => idx + 1)
      .map((s) => {
        const unlocked = s <= highestUnlocked;
        const active = s === this.selectedShiftNumber;
        const tag = s <= 5 ? `S${s}` : `${d.v5.overtimeTag}${s}`;
        return `<button type="button" class="shift-pill ${active ? 'active' : ''} ${
          unlocked ? 'unlocked' : 'locked'
        }" data-shift="${s}" ${unlocked ? '' : 'disabled'} title="${
          unlocked ? this.getShiftDisplayTitle(s) : d.v5.lockedTag
        }">${tag}</button>`;
      })
      .join('');

    const localeChipsHtml = (['zh', 'en', 'id'] as LocaleCode[])
      .map((code) => {
        const shortLabel = code === 'zh' ? '中文' : code.toUpperCase();
        return `<button type="button" class="lang-chip-mini ${
          curLoc === code ? 'active' : ''
        }" data-title-lang="${code}">${shortLabel}</button>`;
      })
      .join('');

    this.modalHost.innerHTML = `
      <div class="title-top-controls">
        <button class="lang-quick-pill" id="btn-title-quick-lang">${this.renderQuickLangToggleHtml()}</button>
        <div class="title-lang-chips" id="title-lang-chips">${localeChipsHtml}</div>
        <button class="hud-btn" id="btn-fullscreen-title">${this.isFullscreen() ? d.v4.exitFullscreenBtn : d.v4.fullscreenBtn}</button>
      </div>
      <div class="title-screen" id="title-screen">
        <div class="title-brand-row">
          ${getPenguinEmblemSvg(46)}
          <div>
            <div class="title-eyebrow" style="margin-bottom:2px">${d.v4.branchTag}</div>
            <div style="font-size:12px;color:var(--gold);font-weight:700">${clerkRoleLine}</div>
          </div>
        </div>
        <h1 class="title-main">${d.titleScreen.title}</h1>
        <p class="title-sub">${d.titleScreen.subtitle}</p>
        <div class="shift-selector-bar" id="title-shift-selector">
          <div class="shift-selector-header">
            <span class="shift-selector-lbl">${d.v5.shiftSelectLabel}</span>
            <span class="shift-selector-active-name">${this.getShiftDisplayTitle(this.selectedShiftNumber)}</span>
          </div>
          <div class="shift-selector-pills">${shiftPillsHtml}</div>
        </div>
        <div class="title-actions">
          <button class="btn btn-primary" id="btn-play">${d.titleScreen.play}</button>
          ${hasCheckpoint ? `<button class="btn" id="btn-continue">${d.titleScreen.continueShift}</button>` : ''}
          <button class="btn" id="btn-endings-gallery">${d.v2.hud.endingsBtn} (${getUnlockedEndings().length}/${ALL_V2_ENDINGS.length})</button>
          <button class="btn" id="btn-settings">${d.titleScreen.settings}</button>
        </div>
        <p class="title-controls-hint">${d.titleScreen.controlsHint}</p>
        <div class="title-cobrand-row" id="title-cobrand-badge">
          ${getCoBrandingBadgeHtml(false)}
          ${getCreatorCreditsHtml()}
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-title-quick-lang')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.toggleQuickLang();
    });
    this.modalHost.querySelectorAll('[data-title-lang]').forEach((el) => {
      el.addEventListener('click', () => {
        this.actions.onUserGesture();
        const lang = el.getAttribute('data-title-lang') as LocaleCode;
        setLocale(lang);
      });
    });
    this.modalHost.querySelectorAll('[data-shift]').forEach((el) => {
      el.addEventListener('click', () => {
        this.actions.onUserGesture();
        const s = Number(el.getAttribute('data-shift'));
        if (!Number.isFinite(s) || s > highestUnlocked) return;
        this.selectedShiftNumber = s;
        this.actions.onSelectShift?.(s);
        this.showTitle(this.hasCheckpoint);
      });
    });
    this.modalHost.querySelector('#btn-fullscreen-title')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onToggleFullscreen();
    });
    this.modalHost.querySelector('#btn-play')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onSelectShift?.(this.selectedShiftNumber);
      this.actions.onStartNewShift();
    });
    this.modalHost.querySelector('#btn-continue')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onContinueShift();
    });
    this.modalHost.querySelector('#btn-settings')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.openSettings('title');
    });
    this.modalHost.querySelector('#btn-endings-gallery')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.openEndingsGallery();
    });
  }

  public showOpeningCinematic(onComplete: () => void): void {
    this.clearIntroTimers();
    this.activeModal = 'opening';
    this.setHudVisible(false);
    this.actions.onOverlayStateChange(true);
    const d = getDict();

    // Real-Time In-Engine 3D Opening Cutscene Overlay (transparent viewport over live 3D Penguin Mart!)
    this.modalHost.innerHTML = `
      <div class="in-engine-intro-overlay" id="opening-cinematic">
        <div class="cinema-bar cinema-bar-top"></div>
        <div class="cinema-bar cinema-bar-bottom">
          <div class="intro-video-sub" id="intro-video-sub">${d.v4.introSubtitles[0]}</div>
          <button class="btn intro-skip-btn hidden" id="btn-begin-shift">${d.v4.skipIntroBtn}</button>
        </div>
      </div>
    `;

    const subEl = this.modalHost.querySelector('#intro-video-sub') as HTMLDivElement | null;
    const skipBtn = this.modalHost.querySelector('#btn-begin-shift') as HTMLButtonElement | null;

    let finished = false;
    const finishIntro = () => {
      if (finished) return;
      finished = true;
      this.clearIntroTimers();
      this.actions.onIntroVideoStop();
      this.closeModal();
      this.setHudVisible(true);
      onComplete();
    };

    skipBtn?.addEventListener('click', () => {
      this.actions.onUserGesture();
      finishIntro();
    });

    this.actions.onIntroVideoStart();

    // Reveal [Skip >>] after 1.0s
    this.introTimers.push(
      window.setTimeout(() => {
        skipBtn?.classList.remove('hidden');
      }, 1000)
    );

    // Synced dialogue beats across live 18.5s in-engine Manager handover scene
    this.introTimers.push(
      window.setTimeout(() => {
        if (subEl) subEl.textContent = getDict().v4.introSubtitles[1];
      }, 6000)
    );
    this.introTimers.push(
      window.setTimeout(() => {
        if (subEl) subEl.textContent = getDict().v4.introSubtitles[2];
      }, 12500)
    );
    this.introTimers.push(window.setTimeout(() => finishIntro(), 18500));
  }

  public openSettings(returnTo: 'title' | 'pause' | 'none' = 'none'): void {
    this.returnModalAfterSettings = returnTo;
    this.activeModal = 'settings';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();
    const d = getDict();
    const s = settingsStore.get();
    const curLang = getLocale();

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="settings-modal">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${d.settings.title}</h2>
            <button class="btn" id="btn-close-settings">${d.settings.close}</button>
          </div>
          <div class="settings-grid">
            <div class="setting-group">
              <h4>${d.settings.graphics}</h4>
              <div class="setting-row">
                <span>${d.settings.preset}</span>
                <div>
                  ${(['low', 'medium', 'high'] as GraphicsPreset[])
                    .map(
                      (p) =>
                        `<button class="lang-pill ${s.graphicsPreset === p ? 'active' : ''}" data-preset="${p}">${
                          p === 'low'
                            ? d.settings.qualityLow
                            : p === 'medium'
                              ? d.settings.qualityMed
                              : d.settings.qualityHigh
                        }</button>`
                    )
                    .join(' ')}
                </div>
              </div>
              <div class="setting-row">
                <label for="set-shadows">${d.settings.shadows}</label>
                <input type="checkbox" id="set-shadows" ${s.shadows ? 'checked' : ''} />
              </div>
              <div class="setting-row">
                <label for="set-refl">${d.settings.reflections}</label>
                <input type="checkbox" id="set-refl" ${s.reflections ? 'checked' : ''} />
              </div>
              <div class="setting-row">
                <label for="set-rain">${d.settings.rainVfx}</label>
                <input type="checkbox" id="set-rain" ${s.rainVfx ? 'checked' : ''} />
              </div>
            </div>

            <div class="setting-group">
              <h4>${d.settings.audio}</h4>
              <div class="setting-row"><span>${d.settings.masterVol}</span><input type="range" id="vol-master" min="0" max="1" step="0.05" value="${s.masterVolume}" /></div>
              <div class="setting-row"><span>${d.settings.ambienceVol}</span><input type="range" id="vol-amb" min="0" max="1" step="0.05" value="${s.ambienceVolume}" /></div>
              <div class="setting-row"><span>${d.settings.sfxVol}</span><input type="range" id="vol-sfx" min="0" max="1" step="0.05" value="${s.sfxVolume}" /></div>
              <div class="setting-row"><span>${d.settings.voiceVol}</span><input type="range" id="vol-voice" min="0" max="1" step="0.05" value="${s.voiceVolume}" /></div>
              <div class="setting-row"><label for="vol-mute">${d.settings.muteAll}</label><input type="checkbox" id="vol-mute" ${s.muted ? 'checked' : ''} /></div>
            </div>

            <div class="setting-group">
              <h4>${d.settings.controls}</h4>
              <div class="setting-row">
                <span>${d.settings.sensitivity} <b class="sens-value-pill" id="ctrl-sens-val">${s.lookSensitivity.toFixed(2)}x</b></span>
                <input type="range" id="ctrl-sens" min="0.25" max="2.5" step="0.05" value="${s.lookSensitivity}" />
              </div>
              <div class="setting-row"><label for="ctrl-invy">${d.settings.invertY}</label><input type="checkbox" id="ctrl-invy" ${s.invertY ? 'checked' : ''} /></div>
              <div class="setting-row">
                <span>${d.settings.touchMode}</span>
                <select id="ctrl-touch" class="lang-pill">
                  <option value="auto" ${s.touchMode === 'auto' ? 'selected' : ''}>${d.settings.touchAuto}</option>
                  <option value="on" ${s.touchMode === 'on' ? 'selected' : ''}>${d.settings.touchOn}</option>
                  <option value="off" ${s.touchMode === 'off' ? 'selected' : ''}>${d.settings.touchOff}</option>
                </select>
              </div>
              <div class="setting-row"><label for="ctrl-reduced">${d.settings.reducedIntensity}</label><input type="checkbox" id="ctrl-reduced" ${s.reducedIntensity ? 'checked' : ''} /></div>
              <div class="setting-row" title="${d.v5.assistModeDesc}">
                <label for="ctrl-assist">${d.v5.assistMode}</label>
                <input type="checkbox" id="ctrl-assist" ${this.isAssistModeEnabled() ? 'checked' : ''} />
              </div>
            </div>

            <div class="setting-group">
              <h4>${d.settings.language}</h4>
              <div class="lang-bar" style="margin-bottom:10px">
                ${SUPPORTED_LOCALES.map(
                  (code) =>
                    `<button class="lang-pill ${code === curLang ? 'active' : ''}" data-lang="${code}">${LOCALE_LABELS[code]}</button>`
                ).join('')}
              </div>
              <div class="setting-row">
                <span>${d.settings.subtitleSize}</span>
                <select id="ctrl-subsize" class="lang-pill">
                  <option value="normal" ${s.subtitleSize === 'normal' ? 'selected' : ''}>${d.settings.normal}</option>
                  <option value="large" ${s.subtitleSize === 'large' ? 'selected' : ''}>${d.settings.large}</option>
                </select>
              </div>
              <button class="btn" id="btn-reset-settings" style="margin-top:8px;width:100%">${d.settings.resetDefaults}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-close-settings')?.addEventListener('click', () => {
      if (this.returnModalAfterSettings === 'title') this.showTitle(this.hasCheckpoint);
      else if (this.returnModalAfterSettings === 'pause') this.openPause();
      else this.closeModal();
    });

    this.modalHost.querySelectorAll('[data-preset]').forEach((el) => {
      el.addEventListener('click', () => {
        const p = el.getAttribute('data-preset') as GraphicsPreset;
        settingsStore.update(applyPreset(p, settingsStore.get()));
        this.openSettings(this.returnModalAfterSettings);
      });
    });

    this.modalHost.querySelectorAll('[data-lang]').forEach((el) => {
      el.addEventListener('click', () => {
        setLocale(el.getAttribute('data-lang') as LocaleCode);
      });
    });

    const bindCheck = (id: string, key: keyof typeof s) => {
      this.modalHost.querySelector(id)?.addEventListener('change', (e) => {
        settingsStore.update({ [key]: (e.target as HTMLInputElement).checked });
      });
    };
    const bindRange = (id: string, key: keyof typeof s) => {
      this.modalHost.querySelector(id)?.addEventListener('input', (e) => {
        settingsStore.update({ [key]: Number((e.target as HTMLInputElement).value) });
      });
    };

    bindCheck('#set-shadows', 'shadows');
    bindCheck('#set-refl', 'reflections');
    bindCheck('#set-rain', 'rainVfx');
    bindCheck('#vol-mute', 'muted');
    bindCheck('#ctrl-invy', 'invertY');
    bindCheck('#ctrl-reduced', 'reducedIntensity');
    this.modalHost.querySelector('#ctrl-assist')?.addEventListener('change', (e) => {
      this.setAssistModeEnabled((e.target as HTMLInputElement).checked);
    });
    bindRange('#vol-master', 'masterVolume');
    bindRange('#vol-amb', 'ambienceVolume');
    bindRange('#vol-sfx', 'sfxVolume');
    bindRange('#vol-voice', 'voiceVolume');
    this.modalHost.querySelector('#ctrl-sens')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      settingsStore.update({ lookSensitivity: val });
      const pill = this.modalHost.querySelector('#ctrl-sens-val');
      if (pill) pill.textContent = `${settingsStore.get().lookSensitivity.toFixed(2)}x`;
    });

    this.modalHost.querySelector('#ctrl-touch')?.addEventListener('change', (e) => {
      settingsStore.update({ touchMode: (e.target as HTMLSelectElement).value as TouchMode });
    });
    this.modalHost.querySelector('#ctrl-subsize')?.addEventListener('change', (e) => {
      settingsStore.update({ subtitleSize: (e.target as HTMLSelectElement).value as 'normal' | 'large' });
    });
    this.modalHost.querySelector('#btn-reset-settings')?.addEventListener('click', () => {
      settingsStore.reset();
      this.openSettings(this.returnModalAfterSettings);
    });
  }

  public openPause(): void {
    if (this.activeModal === 'title' || this.activeModal === 'opening' || this.activeModal === 'ending') return;
    this.activeModal = 'pause';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();
    const d = getDict();
    const s = settingsStore.get();

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="pause-modal">
        <div class="modal-card" style="max-width:440px;text-align:center">
          <h2 class="modal-title" style="margin-bottom:14px">${d.hud.pausedTitle}</h2>
          <div class="pause-quick-sens">
            <div class="pause-quick-sens-row">
              <span>${d.settings.sensitivity}</span>
              <b class="sens-value-pill" id="pause-sens-val">${s.lookSensitivity.toFixed(2)}x</b>
            </div>
            <input type="range" id="pause-sens" min="0.25" max="2.5" step="0.05" value="${s.lookSensitivity}" style="width:100%" />
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <button class="btn btn-primary" id="btn-resume">${d.hud.resume}</button>
            <button class="btn" id="btn-pause-settings">${d.titleScreen.settings}</button>
            <button class="btn" id="btn-pause-restart">${d.hud.restart}</button>
            <button class="btn btn-danger" id="btn-pause-title">${d.hud.backToTitle}</button>
          </div>
          <div class="modal-cobrand-footer">
            ${getCoBrandingBadgeHtml(true)}
            ${getCreatorCreditsHtml()}
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#pause-sens')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      settingsStore.update({ lookSensitivity: val });
      const pill = this.modalHost.querySelector('#pause-sens-val');
      if (pill) pill.textContent = `${settingsStore.get().lookSensitivity.toFixed(2)}x`;
    });
    this.modalHost.querySelector('#btn-resume')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('#btn-pause-settings')?.addEventListener('click', () => this.openSettings('pause'));
    this.modalHost.querySelector('#btn-pause-restart')?.addEventListener('click', () => {
      this.closeModal();
      this.actions.onRestartCheckpoint();
    });
    this.modalHost.querySelector('#btn-pause-title')?.addEventListener('click', () => {
      this.actions.onReturnToTitle();
    });
  }

  public openRulebook(scrambled: boolean): void {
    this.activeModal = 'rulebook';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();
    const d = getDict();
    const svgs = [
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="12" rx="2"/><circle cx="12" cy="11" r="2.5"/><path d="M8 21h8M12 17v4"/></svg>`,
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h10M7 14h6"/><circle cx="17" cy="14" r="1.5"/></svg>`,
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 19V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>`,
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z"/><path d="M12 8v4M12 16h.01"/></svg>`,
    ];
    const stampText = getLocale() === 'zh' ? '夜班守则 · 04号分店' : 'NIGHT SHIFT · BRANCH #04';
    const clerkNote =
      getLocale() === 'zh'
        ? '13号店员手记: 千万别信凌晨2点电话里加的第6条规则。用紫光笔 [V] 照它。'
        : 'Clerk #13 margin note: Do NOT trust Rule #6 from the 02:00 AM phone call. Shine UV [V] on it.';

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="rulebook-modal">
        <div class="clipboard-frame">
          <div class="clipboard-metal-clip"></div>
          <div class="clipboard-paper">
            <div class="clipboard-top-row">
              <div>
                <div class="clipboard-stamp">${stampText}</div>
                <h2 class="clipboard-title">${d.rulebookUi.title}</h2>
                <div class="clipboard-subtitle">${d.rulebookUi.subtitle}</div>
              </div>
              <button class="clipboard-close-btn" id="btn-close-rulebook">${d.hud.close}</button>
            </div>
            ${
              scrambled
                ? `<div class="clipboard-alert">${d.rulebookUi.corruptedBanner}</div>`
                : `<div class="clipboard-verified">${d.rulebookUi.verifiedStamp}</div>`
            }
            <div class="clipboard-rules-list">
              ${d.v4.ruleCards
                .map(
                  (card, idx) => `
                <div class="clipboard-rule-row">
                  <div class="clipboard-rule-icon">${svgs[idx % svgs.length]}</div>
                  <div class="clipboard-rule-copy">
                    <div class="clipboard-rule-title"><span class="clipboard-rule-num">0${idx + 1}.</span> ${card.title}</div>
                    <div class="clipboard-rule-caption">${card.caption}</div>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
            <div class="clipboard-margin-note">${clerkNote}</div>
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-close-rulebook')?.addEventListener('click', () => this.closeModal());
  }

  public openCctv(selectedCam = 0): { canvas: HTMLCanvasElement; anomalyEl: HTMLDivElement } {
    this.currentCctvCam = selectedCam;
    this.activeModal = 'cctv';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();
    const d = getDict();
    const names = [d.cctv.cams.cam01, d.cctv.cams.cam02, d.cctv.cams.cam03, d.cctv.cams.cam04];

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="cctv-modal">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${d.cctv.header}</h2>
            <div style="display:flex;gap:8px">
              <button class="btn ${this.lastSnapshot?.cctvNightVision ? 'btn-primary' : ''}" id="btn-cctv-nv">
                ${d.v2.hud.nightVisionBtn}
              </button>
              <button class="btn" id="btn-close-cctv">${d.hud.close}</button>
            </div>
          </div>
          <div class="cctv-grid">
            ${names
              .map(
                (n, i) =>
                  `<button class="cctv-cam-btn ${i === selectedCam ? 'active' : ''}" data-cam="${i}">${n}</button>`
              )
              .join('')}
          </div>
          <div class="cctv-feed">
            <canvas class="cctv-canvas" id="cctv-live-canvas"></canvas>
            <div id="cctv-anomaly-note" style="margin-top:8px;font-size:13px;color:var(--gold)"></div>
          </div>
        </div>
      </div>
    `;

    this.cctvCanvas = this.modalHost.querySelector('#cctv-live-canvas');
    this.cctvAnomalyEl = this.modalHost.querySelector('#cctv-anomaly-note');

    this.modalHost.querySelector('#btn-close-cctv')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('#btn-cctv-nv')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onToggleNightVision();
      this.modalHost
        .querySelector('#btn-cctv-nv')
        ?.classList.toggle('btn-primary', Boolean(this.lastSnapshot?.cctvNightVision));
    });
    this.modalHost.querySelectorAll('[data-cam]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-cam'));
        this.currentCctvCam = idx;
        this.modalHost.querySelectorAll('[data-cam]').forEach((b) => b.classList.remove('active'));
        el.classList.add('active');
        this.actions.onSelectCctvCam(idx);
      });
    });

    return { canvas: this.cctvCanvas!, anomalyEl: this.cctvAnomalyEl! };
  }

  public getCctvRefs(): { camIndex: number; canvas: HTMLCanvasElement | null; anomalyEl: HTMLDivElement | null } {
    return { camIndex: this.currentCctvCam, canvas: this.cctvCanvas, anomalyEl: this.cctvAnomalyEl };
  }

  public openTerminal(snapshot: ShiftSnapshot): void {
    this.activeModal = 'terminal';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();
    const d = getDict();
    const status = this.terminalStatusText || d.managerTerminal.statusIdle;

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="terminal-modal">
        <div class="modal-card" style="max-width:560px">
          <div class="modal-header">
            <h2 class="modal-title">${d.managerTerminal.header}</h2>
            <button class="btn" id="btn-close-term">${d.hud.close}</button>
          </div>
          <div style="font-family:monospace;font-size:13px;margin-bottom:12px;color:var(--muted)">
            <div>${d.managerTerminal.timestampLabel}: ${formatShiftClock(snapshot.shiftMinutes)}</div>
            <div>${d.managerTerminal.signatureLabel}: <b style="color:var(--cyan)">${d.managerTerminal.signatureCode}</b></div>
          </div>
          <div id="term-status" class="rule-item" style="margin-bottom:14px;color:var(--gold)">${status}</div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <button class="btn" id="term-verify">${d.managerTerminal.verifyRulesBtn}</button>
            <button class="btn" id="term-reprint">${d.managerTerminal.reprintRulebookBtn}</button>
            <button class="btn btn-primary" id="term-exit-auth">${d.managerTerminal.printExitAuthBtn}</button>
            <button class="btn" id="term-orig-record">${d.managerTerminal.printOriginalRecordBtn}</button>
          </div>
        </div>
      </div>
    `;

    const setStatus = (msg: string) => {
      this.terminalStatusText = msg;
      const el = this.modalHost.querySelector('#term-status');
      if (el) el.textContent = msg;
    };

    this.modalHost.querySelector('#btn-close-term')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('#term-verify')?.addEventListener('click', () =>
      setStatus(this.actions.onTerminalAction('verify'))
    );
    this.modalHost.querySelector('#term-reprint')?.addEventListener('click', () =>
      setStatus(this.actions.onTerminalAction('reprint'))
    );
    this.modalHost.querySelector('#term-exit-auth')?.addEventListener('click', () =>
      setStatus(this.actions.onTerminalAction('exitAuth'))
    );
    this.modalHost.querySelector('#term-orig-record')?.addEventListener('click', () =>
      setStatus(this.actions.onTerminalAction('originalRecord'))
    );
  }

  public openDeliveryManifest(): void {
    this.activeModal = 'manifest';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();
    const d = getDict();

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="manifest-modal">
        <div class="modal-card" style="max-width:560px">
          <div class="modal-header">
            <h2 class="modal-title">${d.deliveryManifest.header}</h2>
            <button class="btn" id="btn-close-manifest">${d.hud.close}</button>
          </div>
          <p style="font-size:13px;color:var(--muted)">${d.deliveryManifest.subtitle}</p>
          <div class="rule-item">
            <b>${d.deliveryManifest.listedHeader}</b>
            <ul style="margin:6px 0 0;padding-left:18px;font-size:13px">
              ${d.deliveryManifest.listedItems.map((it) => `<li>${it}</li>`).join('')}
            </ul>
          </div>
          <div class="rule-item scrambled">
            <b>${d.deliveryManifest.unlistedLabel}</b><br/>
            <span style="font-size:13px">${d.deliveryManifest.unlistedWarning}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
            <button class="btn btn-primary" id="man-quarantine">${d.deliveryManifest.quarantineBtn}</button>
            <button class="btn btn-danger" id="man-open">${d.deliveryManifest.openBtn}</button>
            <button class="btn" id="man-verbal">${d.deliveryManifest.acceptVerbalBtn}</button>
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-close-manifest')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('#man-quarantine')?.addEventListener('click', () => {
      this.closeModal();
      this.actions.onManifestAction('quarantine');
    });
    this.modalHost.querySelector('#man-open')?.addEventListener('click', () => {
      this.closeModal();
      this.actions.onManifestAction('open');
    });
    this.modalHost.querySelector('#man-verbal')?.addEventListener('click', () => {
      this.closeModal();
      this.actions.onManifestAction('verbal');
    });
  }

  public openChoiceModal(data: ChoicePromptData): void {
    this.currentChoice = data;
    this.activeModal = 'choice';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="choice-modal">
        <div class="modal-card" style="max-width:620px">
          <div class="modal-header">
            <h2 class="modal-title">${data.title}</h2>
            ${data.cancellable ? `<button class="btn" id="btn-close-choice">${getDict().hud.close}</button>` : ''}
          </div>
          <p style="font-size:15px;margin:0 0 14px">${data.body}</p>
          <div id="choice-list">
            ${data.options
              .map(
                (opt, i) => `
              <button class="choice-card" data-idx="${i}" ${opt.disabled ? 'disabled style="opacity:0.45;cursor:not-allowed"' : ''}>
                <span class="choice-key">[${i + 1}]</span>${opt.label}
                ${opt.hint ? `<div style="font-size:12px;color:var(--muted);margin-top:4px">${opt.hint}</div>` : ''}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-close-choice')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelectorAll('[data-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-idx'));
        this.selectChoiceIndex(idx);
      });
    });
  }

  public selectChoiceIndex(idx: number): void {
    if (this.activeModal !== 'choice' || !this.currentChoice) return;
    const opt = this.currentChoice.options[idx];
    if (!opt || opt.disabled) return;
    this.closeModal();
    opt.onSelect();
  }

  private getEndingAtlasSpec(
    code: V2EndingCode | 'SEAL'
  ): { kind: 'single'; url: string } | { kind: 'atlas'; url: string; col: number; row: number } {
    if (code === 'SEAL') {
      return { kind: 'atlas', url: './media/endings_atlas_v5_b.webp', col: 3, row: 1 };
    }
    const num = Number.parseInt(code.slice(1), 10);
    if (num <= 10) {
      const idx = String(num).padStart(2, '0');
      return { kind: 'single', url: `./media/ending_${idx}.webp` };
    }
    if (num <= 18) {
      const tile = num - 11;
      return {
        kind: 'atlas',
        url: './media/endings_atlas_v5_a.webp',
        col: tile % 4,
        row: Math.floor(tile / 4),
      };
    }
    const tile = num - 19;
    return {
      kind: 'atlas',
      url: './media/endings_atlas_v5_b.webp',
      col: tile % 4,
      row: Math.floor(tile / 4),
    };
  }

  private renderEndingArtworkHtml(
    code: V2EndingCode,
    altText: string,
    mode: 'gallery' | 'ending',
    isUnlocked = true
  ): string {
    const spec =
      mode === 'gallery' && !isUnlocked
        ? this.getEndingAtlasSpec('SEAL')
        : this.getEndingAtlasSpec(code);
    if (spec.kind === 'single') {
      if (mode === 'gallery') {
        return `<img class="gallery-thumb" src="${spec.url}" alt="${altText}" loading="lazy" />`;
      }
      return `<img class="ending-art" src="${spec.url}" alt="${altText}" />`;
    }
    const posX = (spec.col / 3) * 100;
    const posY = (spec.row / 1) * 100;
    const style = `background-image:url('${spec.url}');background-size:400% 200%;background-repeat:no-repeat;background-position:${posX}% ${posY}%`;
    if (mode === 'gallery') {
      return `<div class="gallery-thumb-atlas-wrap"><div class="gallery-thumb gallery-thumb-atlas ${
        !isUnlocked ? 'seal-emblem' : ''
      }" role="img" aria-label="${altText}" style="${style}"></div></div>`;
    }
    return `<div class="ending-art-atlas-wrap"><div class="ending-art ending-art-atlas" role="img" aria-label="${altText}" style="${style}"></div></div>`;
  }

  public openEndingsGallery(): void {
    this.activeModal = 'gallery';
    this.actions.onOverlayStateChange(true);
    this.updatePointerLockHint();
    const d = getDict();
    const unlocked = new Set<V2EndingCode>(getUnlockedEndings());
    const countText = d.v2.gallery.unlockedCount
      .replace('{done}', String(unlocked.size))
      .replace('{total}', String(ALL_V2_ENDINGS.length));

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="gallery-modal">
        <div class="modal-card gallery-modal-card">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">${d.v2.gallery.title}</h2>
              <div style="font-size:12px;color:var(--muted)">${d.v2.gallery.subtitle} · <b style="color:var(--cyan)">${countText}</b></div>
            </div>
            <button class="btn" id="btn-close-gallery">${d.hud.close}</button>
          </div>
          <div class="gallery-grid">
            ${ALL_V2_ENDINGS.map((code) => {
              const entry = d.v2.endings[code];
              const isOpen = unlocked.has(code);
              const thumbHtml = this.renderEndingArtworkHtml(code, entry.code, 'gallery', isOpen);
              return `
                <div class="gallery-card ${isOpen ? 'unlocked' : 'locked'}" data-ending-code="${code}">
                  ${thumbHtml}
                  <div style="font-size:10.5px;font-weight:800;color:${isOpen ? 'var(--cyan)' : 'var(--muted)'}">${entry.code}</div>
                  <div style="font-size:13.5px;font-weight:800;margin:3px 0">${isOpen ? entry.title : d.v2.gallery.lockedTitle}</div>
                  <div style="font-size:11.5px;line-height:1.35;color:${isOpen ? 'var(--gold)' : 'var(--muted)'}">
                    ${isOpen ? entry.tagline : entry.unlockHint}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="modal-cobrand-footer">
            ${getCoBrandingBadgeHtml(true)}
            ${getCreatorCreditsHtml()}
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-close-gallery')?.addEventListener('click', () => {
      this.showTitle(this.hasCheckpoint);
    });
  }

  public showV2Ending(code: V2EndingCode, snapshot: ShiftSnapshot): void {
    recordUnlockedEnding(code);
    this.setJumpscareFx('none');
    this.setJumpscareHudHidden(false);
    this.lastSnapshot = snapshot;
    this.activeModal = 'ending';
    this.setHudVisible(false);
    this.actions.onOverlayStateChange(true);
    const d = getDict();
    const entry = d.v2.endings[code];
    const artHtml = this.renderEndingArtworkHtml(code, entry.title, 'ending', true);
    const maxStrikes = snapshot.maxStrikes || 3;

    this.modalHost.innerHTML = `
      <div class="cinematic-overlay" id="ending-screen">
        <div class="ending-card">
          ${artHtml}
          <div style="color:var(--cyan);font-size:12px;font-weight:800;letter-spacing:0.2em">${entry.code}</div>
          <h2 style="margin:4px 0 6px;font-size:28px">${entry.title}</h2>
          <p style="color:var(--gold);margin:0 0 12px;font-weight:600">${entry.tagline}</p>
          ${entry.paragraphs.map((p) => `<p style="font-size:14px;color:var(--ink);margin:0 0 8px">${p}</p>`).join('')}
          <div style="display:flex;gap:14px;flex-wrap:wrap;margin:14px 0;font-size:13px;color:var(--muted)">
            <span>${d.v2.hud.strikes}: <b>${snapshot.strikes}/${maxStrikes}</b></span>
            <span>${d.v2.hud.wage}: <b>$${snapshot.wagesEarned.toFixed(2)}</b></span>
            <span>${d.endings.stats.evidence}: <b>${snapshot.evidence}</b></span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-primary" id="btn-end-again">${d.endings.stats.playAgain}</button>
            <button class="btn" id="btn-end-title">${d.endings.stats.returnToTitle}</button>
          </div>
          <div class="modal-cobrand-footer" style="align-items:flex-start">
            ${getCoBrandingBadgeHtml(true)}
            ${getCreatorCreditsHtml()}
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-end-again')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onStartNewShift();
    });
    this.modalHost.querySelector('#btn-end-title')?.addEventListener('click', () => {
      this.actions.onReturnToTitle();
    });
  }

  public showEnding(endingId: EndingId, snapshot: ShiftSnapshot): void {
    const mapCode: V2EndingCode =
      endingId === 'OUTSIDE' ? 'E01' : endingId === 'THE_TRUTH' ? 'E02' : 'E04';
    snapshot.v2EndingCode = mapCode;
    this.showV2Ending(mapCode, snapshot);
  }

  private refreshCurrentView(): void {
    this.lastPinboardSignature = '';
    this.updateHudLabels();
    if (this.activeModal === 'title') this.showTitle(this.hasCheckpoint);
    else if (this.activeModal === 'gallery') this.openEndingsGallery();
    else if (this.activeModal === 'settings') this.openSettings(this.returnModalAfterSettings);
    else if (this.activeModal === 'pause') this.openPause();
    else if (this.activeModal === 'rulebook' && this.lastSnapshot) {
      this.openRulebook(Date.now() < this.lastSnapshot.rulesScrambledUntil);
    } else if (this.activeModal === 'cctv') {
      this.openCctv(this.currentCctvCam);
    } else if (this.activeModal === 'terminal' && this.lastSnapshot) {
      this.openTerminal(this.lastSnapshot);
    } else if (this.activeModal === 'manifest') {
      this.openDeliveryManifest();
    } else if (this.activeModal === 'ending' && this.lastSnapshot?.v2EndingCode) {
      this.showV2Ending(this.lastSnapshot.v2EndingCode, this.lastSnapshot);
    }
  }
}
