/**
 * Khelo India — pause menu with settings, resume, restart, change map.
 */
import type { UserSettings, GraphicsSettings } from '../save/types';
import { icon } from './icons';

type PauseCallbacks = {
  onResume: () => void;
  onSettings: (s: GraphicsSettings) => void;
  onRestart: () => void;
  onChangeMap: (mapId: string, live: boolean) => void;
};

export class PauseMenu {
  private root: HTMLElement;
  private cb: PauseCallbacks;
  private settings: UserSettings;
  private el: HTMLElement | null = null;

  constructor(root: HTMLElement, settings: UserSettings, cb: PauseCallbacks) {
    this.root = root;
    this.settings = settings;
    this.cb = cb;
  }

  mount(): void {
    this.root.innerHTML = `
      <div class="modal-backdrop" id="pause-backdrop"></div>
      <div class="modal" id="pause-modal" role="dialog" aria-modal="true" aria-label="Paused">
        <div class="modal__header">
          <div class="modal__title">Paused</div>
          <button class="modal__close" data-action="resume">${icon('close', 20)}</button>
        </div>
        <div class="modal__body">
          <div class="settings-grid">
            <div class="setting-row">
              <div><div style="font-weight:800;">Quality</div><div class="setting-desc">Rendering detail &amp; draw distance</div></div>
              <div class="quality-chip" id="quality-chip"></div>
            </div>
            <div class="setting-row">
              <div>Water detail</div>
              <label class="toggle" id="t-water" role="switch" aria-checked="${this.settings.waterDetail}"></label>
            </div>
            <div class="setting-row">
              <div>Volumetric light</div>
              <label class="toggle" id="t-volumetric" role="switch" aria-checked="${this.settings.volumetric}"></label>
            </div>
            <div class="setting-row">
              <div>Particles</div>
              <label class="toggle" id="t-particles" role="switch" aria-checked="${this.settings.particles}"></label>
            </div>
            <div class="setting-row">
              <div>Shadows</div>
              <label class="toggle" id="t-shadows" role="switch" aria-checked="${this.settings.shadows}"></label>
            </div>
            <div class="setting-row">
              <div>Bloom &amp; grading</div>
              <label class="toggle" id="t-bloom" role="switch" aria-checked="${this.settings.bloomGrading}"></label>
            </div>
            <div class="setting-row">
              <div>Time of day</div>
              <div class="select-wrap"><select id="s-atmosphere"></select></div>
            </div>
          </div>
          <p class="hint" id="save-hint">Settings saved automatically.</p>
        </div>
        <div class="modal__footer">
          <button class="btn btn--ghost btn--sm" data-action="change-map">${icon('layers', 16)} Change city</button>
          <button class="btn btn--primary btn--sm" data-action="restart">${icon('rotate', 16)} New journey</button>
          <button class="btn btn--primary btn--sm" data-action="resume">${icon('play', 16)} Resume</button>
        </div>
      </div>`;
    this.bind();
    this.renderQualityChip();
    this.renderAtmosphere();
  }

  private renderQualityChip(): void {
    const chip = document.getElementById('quality-chip')!;
    const labels: Record<string, string> = { auto: 'Auto', low: 'Low / Mobile', balanced: 'Balanced', high: 'High' };
    chip.innerHTML = ['auto', 'low', 'balanced', 'high'].map((q) =>
      `<button data-q="${q}" class="${q === this.settings.quality ? 'active' : ''}">${labels[q]}</button>`).join('');
    chip.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        this.settings = { ...this.settings, quality: b.dataset.q as any };
        this.cb.onSettings(this.settings);
        this.renderQualityChip();
      });
    });
  }

  private renderAtmosphere(): void {
    const sel = document.getElementById('s-atmosphere') as HTMLSelectElement;
    sel.innerHTML = ['cycle','afternoon','golden','dusk','night'].map((a) =>
      `<option value="${a}" ${a === this.settings.atmosphere ? 'selected' : ''}>${a}</option>`).join('');
    sel.addEventListener('change', () => {
      this.settings = { ...this.settings, atmosphere: sel.value as any };
      this.cb.onSettings(this.settings);
    });
  }

  private bindToggle(id: string, key: keyof GraphicsSettings): void {
    const el = document.getElementById(id)! as HTMLLabelElement;
    const set = (checked: boolean) => {
      el.classList.toggle('checked', checked);
      el.setAttribute('aria-checked', String(checked));
      this.settings = { ...this.settings, [key]: checked };
      this.cb.onSettings(this.settings);
    };
    set(el.classList.contains('checked'));
    el.addEventListener('click', () => set(!el.classList.contains('checked')));
  }

  private bind(): void {
    this.bindToggle('t-water', 'waterDetail');
    this.bindToggle('t-volumetric', 'volumetric');
    this.bindToggle('t-particles', 'particles');
    this.bindToggle('t-shadows', 'shadows');
    this.bindToggle('t-bloom', 'bloomGrading');

    const onClick = (e: Event) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      e.preventDefault(); e.stopPropagation();
      switch (target.dataset.action) {
        case 'resume': this.cb.onResume(); break;
        case 'restart': this.cb.onRestart(); break;
        case 'change-map': this.cb.onChangeMap('patna', true); break;
      }
    };
    const modal = document.getElementById('pause-modal')!;
    modal.addEventListener('click', onClick);
    document.getElementById('pause-backdrop')!.addEventListener('click', () => this.cb.onResume());
    this.el = modal;
  }

  close(): void {
    this.root.innerHTML = '';
    this.el = null;
  }

  updateSettings(s: UserSettings): void {
    this.settings = s;
    if (this.el) {
      this.renderQualityChip();
      this.renderAtmosphere();
      ['t-water','t-volumetric','t-particles','t-shadows','t-bloom'].forEach((id) => {
        const el = document.getElementById(id)! as HTMLLabelElement;
        const key = id.replace('t-', '') as keyof GraphicsSettings;
        el.classList.toggle('checked', !!this.settings[key]);
        el.setAttribute('aria-checked', String(this.settings[key]));
      });
    }
  }

  destroy(): void { this.close(); }
}
