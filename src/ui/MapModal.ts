/**
 * Khelo India — map selector modal (Patna live, others coming soon).
 */
import type { MapRegistryEntry } from '../maps/registry';
import { MAPS, getMap } from '../maps/registry';
import { mapCardHtml } from './MapArt';
import { icon } from './icons';

type MapModalCallback = (mapId: string, live: boolean) => void;

export class MapModal {
  private root: HTMLElement;
  private cb: MapModalCallback;
  private el: HTMLElement | null = null;
  private openResolve: ((v: boolean) => void) | null = null;

  constructor(root: HTMLElement, cb: MapModalCallback) {
    this.root = root;
    this.cb = cb;
  }

  open(): Promise<boolean> {
    if (this.el) this.close();
    return new Promise((resolve) => {
      this.openResolve = resolve;
      const cards = MAPS.map((m) => mapCardHtml(m)).join('');
      this.root.innerHTML = `
        <div class="modal-backdrop" id="map-modal-backdrop"></div>
        <div class="modal" id="map-modal" role="dialog" aria-modal="true" aria-label="Choose a map">
          <div class="modal__header">
            <div class="modal__title">Choose a city</div>
            <button class="modal__close" data-action="close">${icon('close', 20)}</button>
          </div>
          <div class="modal__body" style="max-height:70vh;overflow:auto;">
            <p style="font-size:0.8rem;color:var(--text-muted);margin:0 0 1rem;">
              Patna is live today. More Indian cities are on the anvil — each drawn from real streets and landmarks.
            </p>
            <div class="map-list" id="map-list">${cards}</div>
          </div>
          <div class="modal__footer">
            <button class="btn btn--ghost btn--sm" data-action="close">Cancel</button>
          </div>
        </div>`;
      this.bind();
    });
  }

  close(): void {
    this.root.innerHTML = '';
    this.el = null;
    if (this.openResolve) this.openResolve(false);
    this.openResolve = null;
  }

  private bind(): void {
    const onClick = (e: Event) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action],[data-map-action]');
      if (!target) return;
      e.preventDefault(); e.stopPropagation();
      if (target.dataset.action === 'close') { this.close(); return; }
      if (target.dataset.mapAction) {
        const map = getMap(target.dataset.mapAction)!;
        if (this.openResolve) this.openResolve(true);
        this.close();
        this.cb(map.id, map.status === 'live');
      }
    };
    const onCardClick = (e: Event) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.map-card');
      if (!card) return;
      const id = card.dataset.mapId!;
      const map = getMap(id);
      if (!map) return;
      if (map.status === 'live') {
        if (this.openResolve) this.openResolve(true);
        this.close();
        this.cb(map.id, true);
      } else {
        // Gentle coming-soon hint (no-op: cards already say coming soon).
        card.style.filter = 'brightness(0.95)';
        setTimeout(() => card.style.filter = '', 120);
      }
    };
    const backdrop = document.getElementById('map-modal-backdrop')!;
    const modal = document.getElementById('map-modal')!;
    backdrop.addEventListener('click', () => { this.close(); });
    modal.addEventListener('click', onClick);
    modal.addEventListener('click', onCardClick);
    document.getElementById('map-list')!.querySelectorAll<HTMLElement>('.map-card').forEach((card) => {
      card.setAttribute('role', 'button'); card.setAttribute('tabindex', '0');
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const map = getMap(card.dataset.mapId!);
          if (!map) return;
          if (this.openResolve) this.openResolve(true);
          this.close();
          this.cb(map.id, map.status === 'live');
        }
      });
    });
    this.el = modal;
  }

  mount(): void { /* no-op: modal mounts via open() */ }
  destroy(): void { this.close(); }
  updateSettings(): void { /* no-op */ }
}
