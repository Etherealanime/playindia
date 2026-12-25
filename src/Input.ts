/**
 * Khelo India — input handling.
 *
 * Desktop: WASD/arrows move, pointer-lock drag to look, Shift sprint/boost, E interact.
 * Mobile: virtual joystick + touch-drag look + action buttons.
 *
 * Produces a frame-steady input snapshot consumed by Game/Player.
 */
export interface InputState {
  move: { x: number; z: number };   // normalized, z = forward (north = -world z)
  look: { dx: number; dy: number }; // pointer delta this frame
  sprint: boolean;
  interact: boolean;                // pressed this frame
  interactHeld: boolean;
  driving: boolean;                 // wants to enter/exit vehicle
}

export class Input {
  private readonly element: HTMLElement;
  private state: InputState = {
    move: { x: 0, z: 0 },
    look: { dx: 0, dy: 0 },
    sprint: false,
    interact: false,
    interactHeld: false,
    driving: false,
  };

  private keys = new Set<string>();
  private pointerLocked = false;
  private lastMouse = { x: 0, y: 0 };
  private mouseActive = false;

  // Mobile
  private mobile: { move: { x: number; z: number }; interact: boolean; sprint: boolean; lookActive: boolean } | null = null;

  constructor(element: HTMLElement = document.body) {
    this.element = element;
    this.bindKeyboard();
    this.bindMouse();
  }

  /** Wire mobile controls (call from Game once MobileControls exists). */
  attachMobile(cb: (v: { move: { x: number; z: number }; interact: boolean; sprint: boolean; lookActive: boolean }) => void): void {
    this.mobile = { move: { x: 0, z: 0 }, interact: false, sprint: false, lookActive: false };
    // Exposed for MobileControls to call.
    (window as any).__kheloMobileCb = cb;
  }

  private bindKeyboard(): void {
    const down = (e: KeyboardEvent) => {
      this.keys.add(e.code);
      this.updateMove();
    };
    const up = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      this.updateMove();
    };
    window.addEventListener('keydown', down, { passive: true });
    window.addEventListener('keyup', up, { passive: true });

    // E interact (once per press)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE') this.state.interact = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.state.sprint = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.state.sprint = false;
    });
  }

  private updateMove(): void {
    let x = 0, z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    const m = Math.hypot(x, z);
    if (m > 0) { x /= m; z /= m; }
    this.state.move = { x, z };
  }

  private bindMouse(): void {
    // Click to request pointer lock (desktop).
    this.element.addEventListener('click', () => {
      if (document.pointerLockElement !== this.element) {
        this.element.requestPointerLock().catch(() => {});
      }
    }, { once: true });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.element;
      this.mouseActive = this.pointerLocked;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      this.state.look = { dx: e.movementX, dy: e.movementY };
      this.mouseActive = true;
    }, { passive: true });

    // Fallback drag-to-look without pointer lock (mobile-ish browsers).
    let dragging = false;
    this.element.addEventListener('pointerdown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement || e.target instanceof HTMLSelectElement) return;
      dragging = true;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.element.setPointerCapture(e.pointerId);
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this.state.look = { dx: e.clientX - this.lastMouse.x, dy: e.clientY - this.lastMouse.y };
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.mouseActive = true;
    }, { passive: true });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointercancel', () => { dragging = false; });
  }

  /** Call once per frame; returns the snapshot and resets frame-transient fields. */
  tick(): InputState {
    const out = { ...this.state };
    // Consume transient
    this.state.interact = false;
    this.state.look = { dx: 0, dy: 0 };
    return out;
  }

  /** Mobile joystick + look injection (called by MobileControls callback). */
  setMobile(move: { x: number; z: number }, interact: boolean, sprint: boolean, lookActive: boolean): void {
    this.state.move = move;
    if (interact) this.state.interact = true;
    this.state.sprint = sprint;
    if (lookActive) this.mouseActive = true; // look handled by touch drag in Game via delta
    void lookActive;
  }

  get pointerLockedRef(): boolean { return this.pointerLocked; }
  get mouseActiveRef(): boolean { return this.mouseActive; }
}
