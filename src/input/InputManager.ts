import { settingsStore } from '../core/Settings';

export interface InputFrame {
  moveX: number; // -1 left, +1 right
  moveZ: number; // -1 forward, +1 backward
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
  holdingBreath: boolean;
  inspecting: boolean;
}

export class InputManager {
  private canvas: HTMLCanvasElement;
  private pressed = new Set<string>();
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private pointerSmoothX = 0;
  private pointerSmoothY = 0;
  private smoothLookX = 0;
  private smoothLookY = 0;
  private isDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private dragPointerId: number | null = null;
  private pointerLocked = false;
  private overlayOpen = false;
  private portraitBlocked = false;

  // Virtual joystick (mobile landscape left thumb)
  private joyX = 0;
  private joyY = 0;
  private joySprint = false;
  private uiSprint = false;
  private rightMouseInspect = false;
  private keyQDownAt = 0;

  // Callbacks
  public onInteract?: () => void;
  public onDrop?: () => void;
  public onInspect?: () => void;
  public onInspectHoldChange?: (active: boolean) => void;
  public onPoliteRefusal?: () => void;
  public onToggleUvLight?: () => void;
  public onToggleHide?: () => void;
  public onToggleFullscreen?: () => void;
  public onToggleRulebook?: () => void;
  public onToggleCctv?: () => void;
  public onTogglePause?: () => void;
  public onAdjustSensitivity?: (delta: number) => void;
  public onChoiceKey?: (index: number) => void;
  public onDigitKey?: (index: number) => void;
  public onPointerLockChange?: (locked: boolean) => void;
  public onUserGesture?: () => void;
  public onPortraitChange?: (blocked: boolean) => void;
  public onViewportChange?: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
    this.checkOrientation();
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public setOverlayOpen(open: boolean): void {
    this.overlayOpen = open;
    if (open) {
      this.clearAllHeldInputs();
      try {
        if (document.pointerLockElement === this.canvas) {
          document.exitPointerLock?.();
        }
      } catch {
        // Ignore in restricted iframes
      }
    } else {
      this.refocusCanvas();
    }
  }

  public clearAllHeldInputs(): void {
    this.pressed.clear();
    this.isDragging = false;
    this.dragPointerId = null;
    this.joyX = 0;
    this.joyY = 0;
    this.joySprint = false;
    this.uiSprint = false;
    if (this.rightMouseInspect) {
      this.rightMouseInspect = false;
      this.onInspectHoldChange?.(false);
    }
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.pointerSmoothX = 0;
    this.pointerSmoothY = 0;
    this.smoothLookX = 0;
    this.smoothLookY = 0;
  }

  private softCompressLookPx(px: number, knee = 38, maxEff = 78): number {
    const abs = Math.abs(px);
    if (abs <= knee) return px;
    const compressed = Math.min(maxEff, knee + (abs - knee) * 0.42);
    return px < 0 ? -compressed : compressed;
  }

  public isRightMouseInspect(): boolean {
    return this.rightMouseInspect;
  }

  public isOverlayOpen(): boolean {
    return this.overlayOpen;
  }

  public isPortraitBlocked(): boolean {
    return this.portraitBlocked;
  }

  public isTouchDevice(): boolean {
    const mode = settingsStore.get().touchMode;
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      (window.innerWidth <= 960 && ('ontouchstart' in window || navigator.maxTouchPoints > 0))
    );
  }

  public setVirtualJoystick(x: number, y: number, sprint: boolean): void {
    if (this.portraitBlocked || this.overlayOpen) {
      this.joyX = 0;
      this.joyY = 0;
      this.joySprint = false;
      return;
    }
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
    this.joySprint = sprint;
  }

  public setUiSprint(active: boolean): void {
    this.uiSprint = active;
  }

  public refocusCanvas(): void {
    try {
      this.canvas.focus({ preventScroll: true });
    } catch {
      try {
        this.canvas.focus();
      } catch {
        // Ignore
      }
    }
  }

  public requestPointerLockSafe(): void {
    if (this.isTouchDevice() || this.overlayOpen) return;
    try {
      if (document.pointerLockElement === this.canvas) return;
      if (this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Silently fall back to click-drag look in iframes
          });
        }
      }
    } catch {
      // Fallback to click-drag look
    }
  }

  public requestFullscreenSafe(autoLockInGameplay = false): void {
    try {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) {
        void Promise.resolve(el.requestFullscreen())
          .then(() => {
            if (autoLockInGameplay && !this.overlayOpen) this.requestPointerLockSafe();
          })
          .catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        void Promise.resolve(el.webkitRequestFullscreen()).catch(() => {});
      }
    } catch {
      // Ignore in restricted iframes / iOS Safari
    }
  }

  public toggleFullscreenSafe(autoLockInGameplay = true): void {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      if (isFs) {
        if (doc.exitFullscreen) {
          void Promise.resolve(doc.exitFullscreen()).catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
        }
      } else {
        if (el.requestFullscreen) {
          void Promise.resolve(el.requestFullscreen())
            .then(() => {
              if (autoLockInGameplay && !this.overlayOpen) this.requestPointerLockSafe();
            })
            .catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          void Promise.resolve(el.webkitRequestFullscreen()).catch(() => {});
          if (autoLockInGameplay && !this.overlayOpen) this.requestPointerLockSafe();
        }
      }
    } catch {
      // Ignore in restricted craft.qq iframes
    }
  }

  public async tryLockLandscape(): Promise<void> {
    if (!this.isTouchDevice()) return;
    try {
      const orientation = screen.orientation as unknown as {
        lock?: (mode: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Browser does not allow programmatic orientation lock; portrait overlay handles it
    }
  }

  public checkOrientation(): void {
    const isSmallOrTouch =
      this.isTouchDevice() || (window.innerWidth <= 700 && window.innerHeight > window.innerWidth);
    const blocked = isSmallOrTouch && window.innerHeight > window.innerWidth;
    if (blocked !== this.portraitBlocked) {
      this.portraitBlocked = blocked;
      if (blocked) {
        this.clearAllHeldInputs();
      } else if (!this.overlayOpen) {
        this.refocusCanvas();
      }
      this.onPortraitChange?.(blocked);
    }
    this.onViewportChange?.();
  }

  public consumeFrame(): InputFrame {
    if (this.overlayOpen || this.portraitBlocked) {
      this.lookDeltaX = 0;
      this.lookDeltaY = 0;
      return {
        moveX: 0,
        moveZ: 0,
        lookDeltaX: 0,
        lookDeltaY: 0,
        sprint: false,
        holdingBreath: false,
        inspecting: false,
      };
    }

    let moveX = this.joyX;
    let moveZ = this.joyY;

    // WASD = Movement
    if (this.pressed.has('KeyA')) moveX -= 1;
    if (this.pressed.has('KeyD')) moveX += 1;
    if (this.pressed.has('KeyW')) moveZ -= 1;
    if (this.pressed.has('KeyS')) moveZ += 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    // Arrow Keys = Smooth Camera Look (Yaw Left/Right, Pitch Up/Down)
    const keyLookSpeed = 0.048;
    let keyX = 0;
    let keyY = 0;
    if (this.pressed.has('ArrowLeft')) keyX -= keyLookSpeed;
    if (this.pressed.has('ArrowRight')) keyX += keyLookSpeed;
    if (this.pressed.has('ArrowUp')) keyY -= keyLookSpeed * 0.78;
    if (this.pressed.has('ArrowDown')) keyY += keyLookSpeed * 0.78;

    // Smooth arrow-key ramp while filtering laptop trackpad / high-DPI micro-jitter cleanly
    this.smoothLookX = this.smoothLookX * 0.62 + keyX * 0.38;
    this.smoothLookY = this.smoothLookY * 0.62 + keyY * 0.38;
    if (Math.abs(this.smoothLookX) < 0.0001 && keyX === 0) this.smoothLookX = 0;
    if (Math.abs(this.smoothLookY) < 0.0001 && keyY === 0) this.smoothLookY = 0;

    const clampedPtrX = Math.max(-0.14, Math.min(0.14, this.lookDeltaX));
    const clampedPtrY = Math.max(-0.12, Math.min(0.12, this.lookDeltaY));
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    this.pointerSmoothX = this.pointerSmoothX * 0.34 + clampedPtrX * 0.66;
    this.pointerSmoothY = this.pointerSmoothY * 0.34 + clampedPtrY * 0.66;
    if (Math.abs(this.pointerSmoothX) < 0.00003 && clampedPtrX === 0) this.pointerSmoothX = 0;
    if (Math.abs(this.pointerSmoothY) < 0.00003 && clampedPtrY === 0) this.pointerSmoothY = 0;

    const rawX = this.pointerSmoothX + this.smoothLookX;
    const rawY = this.pointerSmoothY + this.smoothLookY;

    const s = settingsStore.get();
    const sens = s.lookSensitivity;
    const inv = s.invertY ? -1 : 1;

    const outX = Math.abs(rawX) < 0.00004 ? 0 : rawX * sens;
    const outY = Math.abs(rawY) < 0.00004 ? 0 : rawY * sens * inv;

    return {
      moveX,
      moveZ,
      lookDeltaX: outX,
      lookDeltaY: outY,
      sprint:
        this.pressed.has('ShiftLeft') ||
        this.pressed.has('ShiftRight') ||
        this.joySprint ||
        this.uiSprint,
      holdingBreath: this.pressed.has('Space'),
      inspecting: this.rightMouseInspect || this.pressed.has('KeyQ'),
    };
  }

  private bindEvents(): void {
    const handleResize = () => {
      this.checkOrientation();
      window.setTimeout(() => this.checkOrientation(), 120);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    window.addEventListener('blur', () => {
      this.clearAllHeldInputs();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clearAllHeldInputs();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      this.pointerLocked = locked;
      if (locked) {
        this.isDragging = false;
        this.dragPointerId = null;
      }
      this.onPointerLockChange?.(locked);
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    // Clicking canvas during gameplay locks mouse for 360-deg FPS free-look;
    // when already locked, Left Click triggers interact ([E]); Right Click holds Close-Up Inspection.
    this.canvas.addEventListener('pointerdown', (e) => {
      this.onUserGesture?.();
      this.refocusCanvas();
      if (this.overlayOpen || this.portraitBlocked) return;

      if (e.pointerType === 'mouse' && e.button === 2) {
        e.preventDefault();
        this.rightMouseInspect = true;
        this.onInspectHoldChange?.(true);
        return;
      }

      if (e.pointerType === 'mouse' && e.button === 0) {
        if (this.pointerLocked) {
          this.onInteract?.();
          return;
        }
        // Request FPS pointer lock immediately on desktop click, and also arm drag fallback in case iframe denies lock
        this.requestPointerLockSafe();
        this.isDragging = true;
        this.dragPointerId = e.pointerId;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      } else if (e.pointerType === 'touch') {
        if (e.clientX >= window.innerWidth * 0.32 && this.dragPointerId === null) {
          this.isDragging = true;
          this.dragPointerId = e.pointerId;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {
            // Ignore
          }
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.overlayOpen || this.portraitBlocked) return;
      if (this.pointerLocked) {
        // Guard against Chromium/Windows transient cursor-recenter spikes (> 190px in 1 event)
        if (Math.hypot(e.movementX, e.movementY) > 190) return;
        const effX = this.softCompressLookPx(e.movementX, 38, 78);
        const effY = this.softCompressLookPx(e.movementY, 34, 70);
        this.lookDeltaX += Math.max(-0.14, Math.min(0.14, effX * 0.00172));
        this.lookDeltaY += Math.max(-0.12, Math.min(0.12, effY * 0.00152));
        return;
      }
      if (this.isDragging && e.pointerId === this.dragPointerId) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        if (Math.hypot(dx, dy) > 220) return;
        const effX = this.softCompressLookPx(dx, 42, 84);
        const effY = this.softCompressLookPx(dy, 38, 74);
        const factorX = e.pointerType === 'touch' ? 0.0042 : 0.0024;
        const factorY = e.pointerType === 'touch' ? 0.0036 : 0.0021;
        this.lookDeltaX += Math.max(-0.16, Math.min(0.16, effX * factorX));
        this.lookDeltaY += Math.max(-0.14, Math.min(0.14, effY * factorY));
      }
    });

    const endDrag = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 2 && this.rightMouseInspect) {
        this.rightMouseInspect = false;
        this.onInspectHoldChange?.(false);
      }
      if (e.pointerId === this.dragPointerId) {
        this.isDragging = false;
        this.dragPointerId = null;
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    window.addEventListener('keydown', (e) => {
      this.onUserGesture?.();

      if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.toggleFullscreenSafe(true);
        this.onToggleFullscreen?.();
        return;
      }

      if (e.code === 'Escape') {
        this.onTogglePause?.();
        return;
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        this.onToggleRulebook?.();
        return;
      }

      if (e.code === 'KeyC' && !e.repeat && !this.portraitBlocked) {
        this.onToggleCctv?.();
        return;
      }

      if (!e.repeat) {
        if (e.code === 'Digit1') {
          this.onChoiceKey?.(0);
          this.onDigitKey?.(0);
        } else if (e.code === 'Digit2') {
          this.onChoiceKey?.(1);
          this.onDigitKey?.(1);
        } else if (e.code === 'Digit3') {
          this.onChoiceKey?.(2);
          this.onDigitKey?.(2);
        } else if (e.code === 'Digit4') {
          this.onChoiceKey?.(3);
          this.onDigitKey?.(3);
        }
      }

      if (this.overlayOpen || this.portraitBlocked) return;

      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
        ].includes(e.code)
      ) {
        e.preventDefault();
      }

      this.pressed.add(e.code);

      if (!e.repeat) {
        if (e.code === 'KeyQ') this.keyQDownAt = performance.now();
        if (e.code === 'KeyE') this.onInteract?.();
        if (e.code === 'KeyG') this.onDrop?.();
        if (e.code === 'KeyR') this.onPoliteRefusal?.();
        if (e.code === 'KeyV') this.onToggleUvLight?.();
        if (e.code === 'KeyH') this.onToggleHide?.();
        if (e.code === 'BracketLeft') this.onAdjustSensitivity?.(-0.05);
        if (e.code === 'BracketRight') this.onAdjustSensitivity?.(0.05);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.pressed.delete(e.code);
      if (e.code === 'KeyQ' && !this.overlayOpen && !this.portraitBlocked) {
        const heldMs = performance.now() - this.keyQDownAt;
        this.keyQDownAt = 0;
        if (heldMs > 0 && heldMs < 240) {
          this.onDrop?.();
        }
      }
    });
  }
}
