import {
  getDict,
  getLocale,
  LOCALE_LABELS,
  LocaleCode,
  onLocaleChange,
  RuleId,
  setLocale,
  SUPPORTED_LOCALES,
} from '../i18n';
import { applyPreset, GraphicsPreset, settingsStore, TouchMode } from '../core/Settings';
import {
  ALL_V2_ENDINGS,
  EndingId,
  formatShiftClock,
  getUnlockedEndings,
  recordUnlockedEnding,
  ShiftSnapshot,
  V2EndingCode,
} from '../core/ShiftState';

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
  onRejectBell: () => void;
  onToggleShutter: () => void;
  onToggleHide: () => void;
  onToggleNightVision: () => void;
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
}

export class UIManager {
  private root: HTMLElement;
  private actions: UIActions;

  // Persistent DOM layers
  private vignetteEl!: HTMLDivElement;
  private hudLayer!: HTMLDivElement;
  private clockEl!: HTMLDivElement;
  private statsRowEl!: HTMLDivElement;
  private objEl!: HTMLDivElement;
  private heldEl!: HTMLDivElement;
  private quickbarEl!: HTMLDivElement;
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

  constructor(root: HTMLElement, actions: UIActions) {
    this.root = root;
    this.actions = actions;
    this.buildBaseLayers();

    onLocaleChange(() => this.refreshCurrentView());
    settingsStore.subscribe(() => this.applySettingsToUi());
    this.applySettingsToUi();
  }

  private buildBaseLayers(): void {
    this.root.innerHTML = '';

    this.vignetteEl = document.createElement('div');
    this.vignetteEl.className = 'horror-vignette';
    this.root.appendChild(this.vignetteEl);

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
      <button class="hud-btn" data-act="rulebook" id="btn-hud-rulebook"></button>
      <button class="hud-btn" data-act="cctv" id="btn-hud-cctv"></button>
      <button class="hud-btn" data-act="pause" id="btn-hud-pause">⚙</button>
    `;
    toolbar.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      this.actions.onUserGesture();
      const act = btn.getAttribute('data-act');
      if (act === 'rulebook') this.actions.onOpenRulebook();
      if (act === 'cctv') this.actions.onOpenCctv();
      if (act === 'pause') this.openPause();
    });

    topBar.append(leftBox, toolbar);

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

    // Kopdes V2 Counter Quickbar (Reject Anomaly Bell, Shutter, Hide)
    this.quickbarEl = document.createElement('div');
    this.quickbarEl.className = 'counter-quickbar';
    this.quickbarEl.innerHTML = `
      <button class="btn-reject-bell" id="btn-reject-anomaly"></button>
      <button class="hud-btn" id="btn-toggle-shutter"></button>
      <button class="hud-btn" id="btn-toggle-hide"></button>
    `;
    this.quickbarEl.querySelector('#btn-reject-anomaly')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onRejectBell();
    });
    this.quickbarEl.querySelector('#btn-toggle-shutter')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onToggleShutter();
    });
    this.quickbarEl.querySelector('#btn-toggle-hide')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onToggleHide();
    });

    // Kopdes V2 Register Change & Hand-Bag Strip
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
    const inspectBtn = document.createElement('button');
    inspectBtn.className = 'touch-action-small';
    inspectBtn.id = 'btn-touch-inspect';
    inspectBtn.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.actions.onInspect();
    });
    subRow.append(dropBtn, inspectBtn);
    touchActions.append(this.touchInteractBtn, subRow);
    this.touchLayer.append(joyZone, touchActions);

    const bottomCenterStack = document.createElement('div');
    bottomCenterStack.className = 'hud-bottom-center';
    bottomCenterStack.append(this.changeStripEl, this.promptBtn, this.subtitleEl);

    this.hudLayer.append(
      topBar,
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

  private updateHudLabels(): void {
    const d = getDict();
    const rb = this.hudLayer.querySelector('#btn-hud-rulebook');
    const cc = this.hudLayer.querySelector('#btn-hud-cctv');
    const bl = this.hudLayer.querySelector('#btn-hud-bell');
    const dr = this.hudLayer.querySelector('#btn-touch-drop');
    const ins = this.hudLayer.querySelector('#btn-touch-inspect');
    if (rb) rb.textContent = `[Tab] ${d.hud.rulebook}`;
    if (cc) cc.textContent = `[C] ${d.hud.cctv}`;
    if (bl) bl.textContent = d.hud.bell;
    if (dr) dr.textContent = d.hud.drop;
    if (ins) ins.textContent = d.hud.inspect;
    const rej = this.quickbarEl?.querySelector('#btn-reject-anomaly');
    const shu = this.quickbarEl?.querySelector('#btn-toggle-shutter');
    const hid = this.quickbarEl?.querySelector('#btn-toggle-hide');
    if (rej) rej.textContent = `🔔 ${d.v2.hud.rejectBellBtn}`;
    if (shu) shu.textContent = d.v2.hud.shutterBtn;
    if (hid) hid.textContent = this.lastSnapshot?.playerHiding ? d.v2.hud.unhideBtn : d.v2.hud.hideBtn;
    this.touchInteractBtn.textContent = d.hud.interact;
    this.mashBtn.textContent = d.hud.escapeMash;

    this.portraitOverlay.innerHTML = `
      <div class="portrait-icon">📱↻</div>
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
    const showTouch = s.touchMode === 'on' || (s.touchMode === 'auto' && isCoarse);
    this.touchLayer.classList.toggle('hidden', !showTouch);
    this.hudLayer.classList.toggle('touch-active', showTouch);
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
  }

  public updateHud(
    snapshot: ShiftSnapshot,
    objectiveText: string,
    heldLabel: string | null,
    promptLabel: string | null,
    checkoutMode: 'none' | 'change' | 'hand_bag' = 'none'
  ): void {
    this.lastSnapshot = snapshot;
    const d = getDict();
    this.clockEl.textContent = formatShiftClock(snapshot.shiftMinutes);

    // 3-Strike Pips + Shift Wage
    const pips = [0, 1, 2]
      .map((i) => `<span class="strike-pip ${i < snapshot.strikes ? 'hit' : ''}"></span>`)
      .join('');
    this.statsRowEl.innerHTML = `
      <span>${d.v2.hud.strikes}: <span class="strike-pips">${pips}</span></span>
      <span class="hud-wage">${d.v2.hud.wage}: $${snapshot.wagesEarned.toFixed(2)}</span>
    `;

    const hidBtn = this.quickbarEl?.querySelector('#btn-toggle-hide');
    if (hidBtn) {
      hidBtn.textContent = snapshot.playerHiding ? d.v2.hud.unhideBtn : d.v2.hud.hideBtn;
    }

    this.objEl.textContent = `${d.hud.objectiveLabel}: ${objectiveText}`;

    // Register Change / Hand-Bag Strip
    if (checkoutMode === 'change') {
      this.changeStripEl.classList.remove('hidden');
      if (this.changeStripEl.getAttribute('data-mode') !== 'change') {
        this.changeStripEl.setAttribute('data-mode', 'change');
        this.changeStripEl.innerHTML = `
          <span style="font-size:12px;color:var(--gold);font-weight:700">${d.v2.hud.selectChange}</span>
          <button class="hud-btn" data-chg="0">${d.v2.hud.exactBtn}</button>
          <button class="hud-btn" data-chg="5">${d.v2.hud.change5Btn}</button>
          <button class="hud-btn" data-chg="10">${d.v2.hud.change10Btn}</button>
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
      if (this.changeStripEl.getAttribute('data-mode') !== 'hand_bag') {
        this.changeStripEl.setAttribute('data-mode', 'hand_bag');
        this.changeStripEl.innerHTML = `
          <button class="btn btn-primary" id="btn-hand-packed-bag">${d.v2.hud.handBagBtn}</button>
        `;
        this.changeStripEl.querySelector('#btn-hand-packed-bag')?.addEventListener('click', () => {
          this.actions.onUserGesture();
          this.actions.onHandPackedBag();
        });
      }
    } else {
      this.changeStripEl.classList.add('hidden');
      this.changeStripEl.setAttribute('data-mode', 'none');
    }

    if (heldLabel) {
      this.heldEl.textContent = `${d.hud.heldPrefix} ${heldLabel}`;
      this.heldEl.classList.remove('hidden');
    } else {
      this.heldEl.classList.add('hidden');
    }

    if (promptLabel) {
      this.promptBtn.textContent = `[E] ${promptLabel}`;
      this.promptBtn.classList.remove('hidden');
      this.crosshairEl.classList.add('active');
      this.touchInteractBtn.textContent = promptLabel;
    } else {
      this.promptBtn.classList.add('hidden');
      this.crosshairEl.classList.remove('active');
      this.touchInteractBtn.textContent = d.hud.interact;
    }

    // Subtle horror vignette based on awareness & hands dirty (clamped under reducedIntensity)
    const maxVig = settingsStore.get().reducedIntensity ? 0.22 : 0.52;
    const redAlpha = Math.min(maxVig, snapshot.awareness * 0.06 + (snapshot.handsDirty ? 0.2 : 0));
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

  public closeModal(): void {
    this.activeModal = 'none';
    this.currentChoice = null;
    this.cctvCanvas = null;
    this.cctvAnomalyEl = null;
    this.modalHost.innerHTML = '';
    this.actions.onOverlayStateChange(false);
  }

  public showTitle(hasCheckpoint: boolean): void {
    this.hasCheckpoint = hasCheckpoint;
    this.activeModal = 'title';
    this.setHudVisible(false);
    this.actions.onOverlayStateChange(true);
    const d = getDict();
    const curLang = getLocale();

    this.modalHost.innerHTML = `
      <div class="title-screen" id="title-screen">
        <div class="title-eyebrow">${d.titleScreen.open24Hours}</div>
        <h1 class="title-main">${d.titleScreen.title}</h1>
        <p class="title-sub">${d.titleScreen.subtitle}</p>
        <div class="title-actions">
          <button class="btn btn-primary" id="btn-play">${d.titleScreen.play}</button>
          ${hasCheckpoint ? `<button class="btn" id="btn-continue">${d.titleScreen.continueShift}</button>` : ''}
          <button class="btn" id="btn-endings-gallery">${d.v2.hud.endingsBtn} (${getUnlockedEndings().length}/10)</button>
          <button class="btn" id="btn-settings">${d.titleScreen.settings}</button>
        </div>
        <div class="lang-bar" id="title-lang-bar">
          ${SUPPORTED_LOCALES.map(
            (code) =>
              `<button class="lang-pill ${code === curLang ? 'active' : ''}" data-lang="${code}">${LOCALE_LABELS[code]}</button>`
          ).join('')}
        </div>
        <p style="margin-top:16px;font-size:12px;color:var(--muted)">${d.titleScreen.controlsHint}</p>
      </div>
    `;

    this.modalHost.querySelector('#btn-play')?.addEventListener('click', () => {
      this.actions.onUserGesture();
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
    this.modalHost.querySelectorAll('.lang-pill').forEach((el) => {
      el.addEventListener('click', () => {
        const lang = el.getAttribute('data-lang') as LocaleCode;
        setLocale(lang);
      });
    });
  }

  public showOpeningCinematic(onComplete: () => void): void {
    this.activeModal = 'opening';
    this.setHudVisible(false);
    this.actions.onOverlayStateChange(true);
    const d = getDict();

    this.modalHost.innerHTML = `
      <div class="cinematic-overlay" id="opening-cinematic">
        <div style="color:var(--cyan);font-family:monospace;font-size:14px;letter-spacing:0.2em;margin-bottom:10px">${d.opening.timestamp} · ${d.opening.storeName}</div>
        <p style="max-width:600px;font-size:18px;margin:8px 0 18px">"${d.opening.innerVoice}"</p>
        <div class="setting-group" style="max-width:600px;text-align:left;margin-bottom:18px">
          <div style="margin-bottom:6px"><b style="color:var(--cyan)">${d.speakers.mrVale}:</b> "${d.opening.valeCall1}"</div>
          <div style="margin-bottom:6px"><b style="color:var(--gold)">${d.speakers.player}:</b> "${d.opening.playerReply1}"</div>
          <div><b style="color:var(--cyan)">${d.speakers.mrVale}:</b> "${d.opening.valeCall2}"</div>
        </div>
        <button class="btn btn-primary" id="btn-begin-shift">${d.hud.clockIn}</button>
      </div>
    `;

    this.modalHost.querySelector('#btn-begin-shift')?.addEventListener('click', () => {
      this.actions.onUserGesture();
      this.closeModal();
      this.setHudVisible(true);
      onComplete();
    });
  }

  public openSettings(returnTo: 'title' | 'pause' | 'none' = 'none'): void {
    this.returnModalAfterSettings = returnTo;
    this.activeModal = 'settings';
    this.actions.onOverlayStateChange(true);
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
              <div class="setting-row"><span>${d.settings.sensitivity}</span><input type="range" id="ctrl-sens" min="0.4" max="2.2" step="0.1" value="${s.lookSensitivity}" /></div>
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
    bindRange('#vol-master', 'masterVolume');
    bindRange('#vol-amb', 'ambienceVolume');
    bindRange('#vol-sfx', 'sfxVolume');
    bindRange('#vol-voice', 'voiceVolume');
    bindRange('#ctrl-sens', 'lookSensitivity');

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
    const d = getDict();

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="pause-modal">
        <div class="modal-card" style="max-width:420px;text-align:center">
          <h2 class="modal-title" style="margin-bottom:16px">${d.hud.pausedTitle}</h2>
          <div style="display:flex;flex-direction:column;gap:10px">
            <button class="btn btn-primary" id="btn-resume">${d.hud.resume}</button>
            <button class="btn" id="btn-pause-settings">${d.titleScreen.settings}</button>
            <button class="btn" id="btn-pause-restart">${d.hud.restart}</button>
            <button class="btn btn-danger" id="btn-pause-title">${d.hud.backToTitle}</button>
          </div>
        </div>
      </div>
    `;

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
    const d = getDict();
    const ids: RuleId[] = ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09'];

    this.modalHost.innerHTML = `
      <div class="modal-backdrop" id="rulebook-modal">
        <div class="modal-card">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">${d.rulebookUi.title}</h2>
              <div style="font-size:12px;color:var(--muted)">${d.rulebookUi.subtitle}</div>
            </div>
            <button class="btn" id="btn-close-rulebook">${d.hud.close}</button>
          </div>
          ${
            scrambled
              ? `<div class="rule-item scrambled" style="margin-bottom:12px"><b>${d.rulebookUi.corruptedBanner}</b></div>`
              : `<div style="font-size:12px;color:var(--green);margin-bottom:10px">${d.rulebookUi.verifiedStamp}</div>`
          }
          <div class="setting-group" style="margin-bottom:12px">
            <h4>${d.v2.guide.header}</h4>
            <div style="font-size:12px;color:var(--ink);margin-bottom:6px">
              ${d.v2.guide.serveSteps.map((s) => `<div>• ${s}</div>`).join('')}
            </div>
            <div style="font-size:12px;color:#ffb8b8;margin-bottom:6px">
              ${d.v2.guide.anomalyTells.map((s) => `<div>⚠ ${s}</div>`).join('')}
            </div>
            <div style="font-size:12px;color:var(--gold)">
              ${d.v2.guide.nightRules.map((s) => `<div>★ ${s}</div>`).join('')}
            </div>
          </div>
          ${ids
            .map((id) => {
              const r = d.rules[id];
              return `<div class="rule-item ${scrambled ? 'scrambled' : ''}">
                <b style="color:var(--cyan)">${r.number}.</b> ${scrambled ? r.corruptedText : r.printedText}
              </div>`;
            })
            .join('')}
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-close-rulebook')?.addEventListener('click', () => this.closeModal());
  }

  public openCctv(selectedCam = 0): { canvas: HTMLCanvasElement; anomalyEl: HTMLDivElement } {
    this.currentCctvCam = selectedCam;
    this.activeModal = 'cctv';
    this.actions.onOverlayStateChange(true);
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

  private getEndingArtUrl(code: V2EndingCode): string {
    const idx = code.slice(1).padStart(2, '0');
    return `./media/ending_${idx}.webp`;
  }

  public openEndingsGallery(): void {
    this.activeModal = 'gallery';
    this.actions.onOverlayStateChange(true);
    const d = getDict();
    const unlocked = new Set<V2EndingCode>(getUnlockedEndings());
    const countText = d.v2.gallery.unlockedCount
      .replace('{done}', String(unlocked.size))
      .replace('{total}', '10');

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
              const artUrl = this.getEndingArtUrl(code);
              return `
                <div class="gallery-card ${isOpen ? 'unlocked' : 'locked'}">
                  <img class="gallery-thumb" src="${artUrl}" alt="${entry.code}" loading="lazy" />
                  <div style="font-size:10.5px;font-weight:800;color:${isOpen ? 'var(--cyan)' : 'var(--muted)'}">${entry.code}</div>
                  <div style="font-size:13.5px;font-weight:800;margin:3px 0">${isOpen ? entry.title : d.v2.gallery.lockedTitle}</div>
                  <div style="font-size:11.5px;line-height:1.35;color:${isOpen ? 'var(--gold)' : 'var(--muted)'}">
                    ${isOpen ? entry.tagline : entry.unlockHint}
                  </div>
                </div>
              `;
            }).join('')}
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
    this.lastSnapshot = snapshot;
    this.activeModal = 'ending';
    this.setHudVisible(false);
    this.actions.onOverlayStateChange(true);
    const d = getDict();
    const entry = d.v2.endings[code];
    const art = this.getEndingArtUrl(code);

    this.modalHost.innerHTML = `
      <div class="cinematic-overlay" id="ending-screen">
        <div class="ending-card">
          <img class="ending-art" src="${art}" alt="${entry.title}" />
          <div style="color:var(--cyan);font-size:12px;font-weight:800;letter-spacing:0.2em">${entry.code}</div>
          <h2 style="margin:4px 0 6px;font-size:28px">${entry.title}</h2>
          <p style="color:var(--gold);margin:0 0 12px;font-weight:600">${entry.tagline}</p>
          ${entry.paragraphs.map((p) => `<p style="font-size:14px;color:var(--ink);margin:0 0 8px">${p}</p>`).join('')}
          <div style="display:flex;gap:14px;flex-wrap:wrap;margin:14px 0;font-size:13px;color:var(--muted)">
            <span>${d.v2.hud.strikes}: <b>${snapshot.strikes}/3</b></span>
            <span>${d.v2.hud.wage}: <b>$${snapshot.wagesEarned.toFixed(2)}</b></span>
            <span>${d.endings.stats.evidence}: <b>${snapshot.evidence}</b></span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn btn-primary" id="btn-end-again">${d.endings.stats.playAgain}</button>
            <button class="btn" id="btn-end-title">${d.endings.stats.returnToTitle}</button>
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
