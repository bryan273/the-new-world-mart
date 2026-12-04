import { settingsStore } from '../core/Settings';

export interface InputFrame {
  moveX: number; // -1 left, +1 right
  moveZ: number; // -1 forward, +1 backward
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
}

export class InputManager {
  private canvas: HTMLCanvasElement;
  private pressed = new Set<string>();
  private lookDeltaX = 0;
  private lookDeltaY = 0;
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

  // Callbacks
  public onInteract?: () => void;
  public onDrop?: () => void;
  public onInspect?: () => void;
  public onToggleRulebook?: () => void;
  public onToggleCctv?: () => void;
  public onTogglePause?: () => void;
  public onChoiceKey?: (index: number) => void;
  public onUserGesture?: () => void;
  public onPortraitChange?: (blocked: boolean) => void;
  public onViewportChange?: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
    this.checkOrientation();
  }

  public setOverlayOpen(open: boolean): void {
    this.overlayOpen = open;
    if (open) {
      this.clearAllHeldInputs();
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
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
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.smoothLookX = 0;
    this.smoothLookY = 0;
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
      this.canvas.focus();
    }
  }

  public requestPointerLockSafe(): void {
    if (this.isTouchDevice() || this.overlayOpen) return;
    try {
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
      return { moveX: 0, moveZ: 0, lookDeltaX: 0, lookDeltaY: 0, sprint: false };
    }

    let moveX = this.joyX;
    let moveZ = this.joyY;

    if (this.pressed.has('KeyA') || this.pressed.has('ArrowLeft')) moveX -= 1;
    if (this.pressed.has('KeyD') || this.pressed.has('ArrowRight')) moveX += 1;
    if (this.pressed.has('KeyW') || this.pressed.has('ArrowUp')) moveZ -= 1;
    if (this.pressed.has('KeyS') || this.pressed.has('ArrowDown')) moveZ += 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    // Gentle low-pass smoothing on look delta to avoid frame-spike jitters in drag-look
    this.smoothLookX = this.smoothLookX * 0.28 + this.lookDeltaX * 0.72;
    this.smoothLookY = this.smoothLookY * 0.28 + this.lookDeltaY * 0.72;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    const s = settingsStore.get();
    const sens = s.lookSensitivity;
    const inv = s.invertY ? -1 : 1;

    const outX = Math.abs(this.smoothLookX) < 0.00005 ? 0 : this.smoothLookX * sens;
    const outY = Math.abs(this.smoothLookY) < 0.00005 ? 0 : this.smoothLookY * sens * inv;
    this.smoothLookX *= 0.25;
    this.smoothLookY *= 0.25;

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
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    // Click-drag & touch-drag look directly on canvas (iframe-safe)
    this.canvas.addEventListener('pointerdown', (e) => {
      this.onUserGesture?.();
      this.refocusCanvas();
      if (this.overlayOpen || this.portraitBlocked) return;

      if (e.pointerType === 'mouse' && e.button === 0) {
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
        this.lookDeltaX += Math.max(-0.25, Math.min(0.25, e.movementX * 0.0024));
        this.lookDeltaY += Math.max(-0.25, Math.min(0.25, e.movementY * 0.0024));
        return;
      }
      if (this.isDragging && e.pointerId === this.dragPointerId) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        const factor = e.pointerType === 'touch' ? 0.005 : 0.0038;
        this.lookDeltaX += Math.max(-0.25, Math.min(0.25, dx * factor));
        this.lookDeltaY += Math.max(-0.25, Math.min(0.25, dy * factor));
      }
    });

    const endDrag = (e: PointerEvent) => {
      if (e.pointerId === this.dragPointerId) {
        this.isDragging = false;
        this.dragPointerId = null;
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    window.addEventListener('keydown', (e) => {
      this.onUserGesture?.();

      if (e.code === 'Escape') {
        this.onTogglePause?.();
        return;
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        this.onToggleRulebook?.();
        return;
      }

      if (e.code === 'Digit1') {
        this.onChoiceKey?.(0);
      } else if (e.code === 'Digit2') {
        this.onChoiceKey?.(1);
      } else if (e.code === 'Digit3') {
        this.onChoiceKey?.(2);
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
        if (e.code === 'KeyE') this.onInteract?.();
        if (e.code === 'KeyQ' || e.code === 'KeyG') this.onDrop?.();
        if (e.code === 'KeyR') this.onInspect?.();
        if (e.code === 'KeyC') this.onToggleCctv?.();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.pressed.delete(e.code);
    });
  }
}
