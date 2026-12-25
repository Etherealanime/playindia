import { icon } from './icons';

/**
 * Khelo India — mobile touch controls: left joystick + action buttons.
 * Exposes normalized joystick vector and button states each frame.
 */
export interface MobileInput {
  move: { x: number; z: number };   // normalized [-1,1], z = forward
  interact: boolean;
  sprint: boolean;
  lookActive: boolean;              // touch-drag look region active
}

export class MobileControls {
  private readonly container: HTMLElement;
  private readonly joystick: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly interactBtn: HTMLElement;
  private readonly sprintBtn: HTMLElement;

  private joyCenter = { x: 0, y: 0 };
  private joyActive = false;
  private joyStart = { x: 0, y: 0 };
  private joyOffset = { x: 0, y: 0 };
  private readonly joyRadius = 46;   // px knob travel radius
  private readonly baseRadius = 46;

  private interactPressed = false;
  private sprintPressed = false;
  private lookActive = false;

  private onMove?: (v: MobileInput) => void;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'mobile-controls';
    this.container.innerHTML = `
      <div class="mobile-row">
        <div class="joystick"><div class="joystick__knob"></div></div>
        <div class="actions">
          <button class="action-btn" id="btn-sprint">${icon('bolt', 18)}</button>
          <button class="action-btn primary" id="btn-interact">${icon('postcard', 18)}</button>
        </div>
      </div>`;
    document.body.appendChild(this.container);

    this.joystick = this.container.querySelector('.joystick')!;
    this.knob = this.container.querySelector('.joystick__knob')!;
    this.interactBtn = document.getElementById('btn-interact')!;
    this.sprintBtn = document.getElementById('btn-sprint')!;

    const ptrDown = (e: PointerEvent) => {
      const rect = this.joystick.getBoundingClientRect();
      this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.joyActive = true;
      this.joyStart = { x: e.clientX, y: e.clientY };
      this.joyOffset = { x: 0, y: 0 };
      this.updateKnob();
      e.preventDefault();
    };
    const ptrMove = (e: PointerEvent) => {
      if (!this.joyActive) return;
      const dx = e.clientX - this.joyStart.x;
      const dy = e.clientY - this.joyStart.y;
      const d = Math.hypot(dx, dy);
      const scale = Math.min(1, d / this.baseRadius);
      this.joyOffset = { x: (dx / d) * this.joyRadius * scale || 0, y: (dy / d) * this.joyRadius * scale || 0 };
      if (d < 1) this.joyOffset = { x: 0, y: 0 };
      this.updateKnob();
      e.preventDefault();
    };
    const ptrUp = () => { this.joyActive = false; this.joyOffset = { x: 0, y: 0 }; this.updateKnob(); };

    this.joystick.addEventListener('pointerdown', ptrDown);
    window.addEventListener('pointermove', ptrMove);
    window.addEventListener('pointerup', ptrUp);
    window.addEventListener('pointercancel', ptrUp);

    const press = (el: HTMLElement, key: 'interact' | 'sprint') => {
      const start = () => { if (key === 'interact') this.interactPressed = true; else this.sprintPressed = true; this.tick(); };
      const end = () => { if (key === 'interact') this.interactPressed = false; else this.sprintPressed = false; this.tick(); };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); start(); });
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    };
    press(this.interactBtn, 'interact');
    press(this.sprintBtn, 'sprint');

    // Touch-drag look anywhere outside the joystick/actions.
    this.container.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('.joystick,.actions')) return;
      this.lookActive = true;
      this.tick();
    });
    this.container.addEventListener('pointerup', () => { this.lookActive = false; this.tick(); });
  }

  private updateKnob(): void {
    this.knob.style.transform = `translate(calc(-50% + ${this.joyOffset.x}px), calc(-50% + ${this.joyOffset.y}px))`;
  }

  private tick(): void {
    if (!this.onMove) return;
    const vx = this.joyOffset.x / this.joyRadius;   // screen right = world +x (east)
    const vz = -(this.joyOffset.y / this.joyRadius); // screen up = world -z (north)
    this.onMove({
      move: { x: vx, z: vz },
      interact: this.interactPressed,
      sprint: this.sprintPressed,
      lookActive: this.lookActive,
    });
  }

  onInput(cb: (v: MobileInput) => void): void { this.onMove = cb; }

  setEnabled(on: boolean): void { this.container.style.display = on ? '' : 'none'; }
  dispose(): void { this.container.remove(); }
}
