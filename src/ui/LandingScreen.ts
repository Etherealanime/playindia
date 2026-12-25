import { MAPS, LIVE_MAP } from '../maps/registry';
import type { SaveSummary } from '../save/types';
import { brandMark, icon } from './icons';
import { mapArt, mapCardHtml } from './MapArt';

export interface LandingCallbacks {
  onPrimary: () => void;
  onFresh: () => void;
  onOpenMaps: () => void;
  onSavedInfo: () => void;
  onMapClick: (mapId: string, live: boolean) => void;
}

function formatPlaytime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function formatWhen(ts: number): string {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function landingHtml(save: SaveSummary): string {
  const hasSave = save.exists;
  const pct = Math.min(100, Math.round((save.landmarksFound / Math.max(1, save.landmarksTotal)) * 100));
  const primaryLabel = hasSave ? 'Continue journey' : 'Start exploring';

  return `
  <div class="landing" id="top">
    <div class="ambient ambient--one" aria-hidden="true"></div>
    <div class="ambient ambient--two" aria-hidden="true"></div>
    <div class="grain" aria-hidden="true"></div>

    <header class="site-nav">
      <a class="brand" href="#top" data-action="brand" aria-label="Khelo India home">
        <span class="brand__mark">${brandMark(40)}</span>
        <span class="brand__text"><strong>खेलो इंडिया</strong><small>KHELO INDIA</small></span>
      </a>
      <nav class="site-nav__links" aria-label="Primary">
        <a href="#maps">Maps</a>
        <a href="#how">How to play</a>
        <a href="#landmarks">Landmarks</a>
      </nav>
      <div class="site-nav__actions">
        <button class="nav-ghost" data-action="saved" aria-label="Saved journey">
          ${icon('postcard', 18)}
          <span>${hasSave ? `Journey · ${save.landmarksFound}/${save.landmarksTotal}` : 'Saved journey'}</span>
        </button>
        <button class="btn btn--primary btn--sm" data-action="primary">${hasSave ? 'Continue' : 'Play now'} ${icon('arrowRight', 16)}</button>
        <button class="icon-btn site-nav__menu" data-action="open-maps" aria-label="Open map selector">${icon('layers', 20)}</button>
      </div>
    </header>

    <main>
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero__copy">
          <div class="hero__eyebrow">
            <span class="live-dot"></span>
            <span>Map 01 · Patna, Bihar</span>
            <span class="hero__eyebrow-sep"></span>
            <span>Live &amp; breathing</span>
          </div>

          <h1 class="hero__title" id="hero-title">
            <span class="hero__hindi">खेलो इंडिया</span>
            <span class="hero__eng">Patna, in <em>motion.</em></span>
          </h1>

          <p class="hero__lead">
            Wander Gandhi Maidan, chase Golghar’s spiral, hop an e-rickshaw down Fraser Road
            and collect ten postcards from a city that takes its time. Built lean with Rust + WebGL 2 —
            made for your phone and your laptop.
          </p>

          <div class="hero__cta">
            <button class="btn btn--primary btn--lg" data-action="primary">
              ${primaryLabel} ${icon('arrowRight', 20)}
            </button>
            ${
              hasSave
                ? `<button class="btn btn--ghost btn--lg" data-action="fresh">${icon('plus', 18)} New journey</button>`
                : `<button class="btn btn--ghost btn--lg" data-action="open-maps">${icon('compass', 19)} Explore maps</button>`
            }
          </div>

          <div class="hero__meta">
            <div class="hero__meta-item"><strong>10</strong><span>postcards to collect</span></div>
            <div class="hero__meta-item"><strong>5</strong><span>bike, auto &amp; bus types</span></div>
            <div class="hero__meta-item"><strong>30–60</strong><span>fps, tuned for mobile</span></div>
          </div>

          ${
            hasSave
              ? `<div class="journey-strip">
                  <div class="journey-strip__icon">${icon('postcard', 18)}</div>
                  <div class="journey-strip__text">
                    <strong>Your Patna journey is waiting</strong>
                    <span>${save.landmarksFound}/${save.landmarksTotal} postcards · ${formatPlaytime(save.playtimeSeconds)} explored · saved ${formatWhen(save.updatedAt)}</span>
                  </div>
                  <div class="journey-strip__ring" style="--pct:${pct * 3.6}deg"><span>${save.landmarksFound}/${save.landmarksTotal}</span></div>
                </div>`
              : ''
          }
        </div>

        <div class="hero__mosaic">
          <article class="mosaic-card mosaic-card--visual">
            <div class="hero-visual">
              <div class="hero-visual__art">${mapArt(LIVE_MAP)}</div>
              <div class="hero-visual__photo" aria-hidden="true"></div>
              <div class="hero-visual__shade"></div>
              <div class="hero-visual__top">
                <span class="glass-pill">${icon('pin', 14)} Patna · Bihar</span>
                <span class="glass-pill">${icon('sun', 14)} Hazy sun, 28°C</span>
              </div>
              <div class="hero-visual__bottom">
                <div>
                  <span class="overline overline--light">Golghar · est. 1786</span>
                  <h3>Climb the spiral,<br />see the whole city.</h3>
                </div>
                <button class="round-btn" data-action="primary" aria-label="${primaryLabel}">
                  ${icon('arrowUpRight', 21)}
                </button>
              </div>
            </div>
          </article>

          <article class="mosaic-card mosaic-card--note">
            <div class="note__head">
              <span class="avatar avatar--sunset">रा</span>
              <div class="note__who">
                <strong>Ravi’s chai corner</strong>
                <span>Fraser Road · a note from the street</span>
              </div>
              <span class="quote-mark" aria-hidden="true">”</span>
            </div>
            <blockquote>
              “Patna doesn’t rush you. Sit on the maidan wall, let the sun drop behind Golghar,
              and the city tells you everything.”
            </blockquote>
            <div class="note__foot">
              <span class="tag">Field notes · 01</span>
              <button class="text-btn" data-action="open-maps">See the map ${icon('arrowRight', 14)}</button>
            </div>
          </article>

          <article class="mosaic-card mosaic-card--passport">
            <div class="passport__head">
              <div>
                <span class="overline">Patna passport</span>
                <h4>${hasSave ? `${save.landmarksFound} of ${save.landmarksTotal} postcards stamped` : 'Ten places. One city.'}</h4>
              </div>
              <div class="passport__ring" style="--pct:${hasSave ? pct * 3.6 : 0}deg">
                <span>${hasSave ? `${save.landmarksFound}/${save.landmarksTotal}` : '0/10'}</span>
              </div>
            </div>
            <div class="passport__stamps" id="landmarks">
              ${['Gandhi Maidan', 'Golghar', 'JP Ganga Path', 'Patna Junction', 'Kankarbagh'].map((n) => `<span class="stamp-chip">${icon('check', 11, 2.4)}${n}</span>`).join('')}
            </div>
            <div class="passport__palette">
              <span class="overline">Colour story · Ganga at 4 pm</span>
              <div class="swatches">
                <i style="--c:#BF5B36" title="Terracotta"></i>
                <i style="--c:#E7A13E" title="Marigold"></i>
                <i style="--c:#738C68" title="Neem"></i>
                <i style="--c:#4D8BA6" title="Ganga"></i>
                <i style="--c:#F0E6D6" title="Plaster"></i>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section class="maps-section" id="maps" aria-labelledby="maps-title">
        <div class="section-head">
          <div>
            <span class="overline">The map registry</span>
            <h2 id="maps-title">One country. Many streets<br />to get <em>lost in.</em></h2>
          </div>
          <div class="section-head__side">
            <p>Every Khelo India map is drawn from real roads, real landmarks and the small rituals of its streets. Patna is live today — four more cities are on the anvil.</p>
            <button class="btn btn--ghost btn--sm" data-action="open-maps">${icon('layers', 17)} Open map selector</button>
          </div>
        </div>
        <div class="maps-grid">
          ${MAPS.map((m) => mapCardHtml(m)).join('')}
        </div>
      </section>

      <section class="how-section" id="how" aria-labelledby="how-title">
        <div class="section-head section-head--how">
          <div>
            <span class="overline">How you play</span>
            <h2 id="how-title">No checkpoints.<br />Just pull up a <em>chair.</em></h2>
          </div>
          <p>Three ways to spend an afternoon in Patna — on foot, behind a handlebar, or chasing postcards across the city.</p>
        </div>

        <div class="how-grid">
          <article class="how-card how-card--sage">
            <div class="how-card__top"><span class="how-card__num">01</span><span class="how-card__icon">${icon('walk', 26)}</span></div>
            <h3>Wander at your pace</h3>
            <p>Stroll the maidan’s lawns, read the signboards, duck past laundry lines and listen to the city’s layers. Drag to look around; sprint when the chai is calling.</p>
            <div class="how-card__foot"><span>${icon('keyboard', 15)} WASD + mouse</span><span>${icon('touch', 15)} joystick + drag</span></div>
          </article>
          <article class="how-card how-card--terra">
            <div class="how-card__top"><span class="how-card__num">02</span><span class="how-card__icon">${icon('auto', 28)}</span></div>
            <h3>Borrow a ride</h3>
            <p>Step up to a parked auto or e-rickshaw, press <kbd>E</kbd> and thread through Fraser Road traffic. Hold Shift for a little extra push; press <kbd>E</kbd> again to hop off.</p>
            <div class="how-card__foot"><span>${icon('auto', 15)} autos &amp; e-rickshaws</span><span>${icon('bolt', 15)} Shift to boost</span></div>
          </article>
          <article class="how-card how-card--blue">
            <div class="how-card__top"><span class="how-card__num">03</span><span class="how-card__icon">${icon('postcard', 26)}</span></div>
            <h3>Fill the passport</h3>
            <p>Find Golghar, JP Ganga Path, Patna Junction, Boring Road, Kankarbagh and more. Every landmark earns a postcard — and a fast-travel pin for later.</p>
            <div class="how-card__foot"><span>${icon('pin', 15)} 10 landmarks</span><span>${icon('chai', 15)} chai stops on the way</span></div>
          </article>
        </div>

        <div class="controls-strip">
          <div class="controls-strip__block">
            <span class="overline">On a laptop</span>
            <div class="keys-row">
              <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move / drive</span>
              <span>${icon('mouse', 16)} drag to look</span>
              <span><kbd>Shift</kbd> sprint / boost</span>
              <span><kbd>E</kbd> interact / ride</span>
            </div>
          </div>
          <div class="controls-divider" aria-hidden="true"></div>
          <div class="controls-strip__block">
            <span class="overline">On a phone</span>
            <div class="keys-row">
              <span>${icon('touch', 16)} left thumb joystick</span>
              <span>${icon('camera', 16)} drag to look</span>
              <span>${icon('sparkle', 16)} action buttons</span>
              <span>${icon('gauge', 16)} 30–60 fps target</span>
            </div>
          </div>
        </div>
      </section>

      <section class="city-strip" aria-label="Patna at a glance">
        <div class="city-strip__intro">
          <span class="overline overline--light">The Patna vertical slice</span>
          <h2>From the Ganga’s edge<br />to Kankarbagh’s lanes.</h2>
        </div>
        <div class="city-strip__places">
          ${[
            ['Gandhi Maidan', '60 acres of lawn, flags &amp; adda', 'flag', '#E7A13E'],
            ['Golghar', 'The 1786 beehive granary', 'landmark', '#D79A61'],
            ['JP Ganga Path', 'Marine Drive along the river', 'waves', '#6FA6BF'],
            ['Fraser Road', 'Shopfronts, signs &amp; sweets', 'shop', '#D87351'],
            ['Patna Junction', 'The red-brick gateway', 'train', '#C98A6B'],
            ['Boring Road', 'Chalk dust &amp; coaching hubs', 'book', '#A9B58E'],
            ['Kankarbagh', 'Colonies, tanks &amp; tales', 'home', '#C9B27C'],
            ['Atal Path', 'The city’s newest artery', 'road', '#9DB2B8'],
          ]
            .map(
              ([name, note, ic, col]) => `
              <div class="place-card" style="--tint:${col}">
                <span class="place-card__icon">${icon(ic, 20)}</span>
                <div><strong>${name}</strong><span>${note}</span></div>
              </div>`
            )
            .join('')}
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="site-footer__brand">
        <span class="brand__mark">${brandMark(34)}</span>
        <div><strong>खेलो इंडिया</strong><span>Khelo India — streets, stories &amp; small journeys.</span></div>
      </div>
      <p class="site-footer__attr">Map vectors © OpenStreetMap contributors (ODbL 1.0), curated for Patna. Simulation in Rust → WebAssembly, rendering in Three.js / WebGL 2.</p>
      <div class="site-footer__links">
        <span>${icon('sparkle', 15)} Built lean for phones &amp; laptops</span>
      </div>
    </footer>
  </div>`;
}

export class LandingScreen {
  private root: HTMLElement;
  private callbacks: LandingCallbacks;
  private save: SaveSummary;
  private onClick: (e: Event) => void;
  private onMapClick: (e: Event) => void;

  constructor(root: HTMLElement, callbacks: LandingCallbacks, save: SaveSummary) {
    this.root = root;
    this.callbacks = callbacks;
    this.save = save;
    this.onClick = (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!target) return;
      e.preventDefault();
      switch (target.dataset.action) {
        case 'primary': this.callbacks.onPrimary(); break;
        case 'fresh': this.callbacks.onFresh(); break;
        case 'open-maps': this.callbacks.onOpenMaps(); break;
        case 'saved': this.callbacks.onSavedInfo(); break;
        case 'brand': window.scrollTo({ top: 0, behavior: 'smooth' }); break;
      }
    };
    this.onMapClick = (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-map-action]');
      if (!btn) return;
      e.stopPropagation();
      const id = btn.dataset.mapAction!;
      const map = MAPS.find((m) => m.id === id);
      if (map) this.callbacks.onMapClick(map.id, map.status === 'live');
    };
  }

  mount(): void {
    this.root.innerHTML = landingHtml(this.save);
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('click', this.onMapClick);
    // Make live map cards clickable as a whole.
    this.root.querySelectorAll<HTMLElement>('.map-card.is-live').forEach((card) => {
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.callbacks.onMapClick(card.dataset.mapId!, true);
        }
      });
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-map-action]')) return;
        this.callbacks.onMapClick(card.dataset.mapId!, true);
      });
    });
    // Coming-soon cards still respond to click for a gentle toast.
    this.root.querySelectorAll<HTMLElement>('.map-card.is-soon').forEach((card) => {
      card.addEventListener('click', () => {
        const map = MAPS.find((m) => m.id === card.dataset.mapId);
        if (map) this.callbacks.onMapClick(map.id, false);
      });
    });
  }

  updateSave(save: SaveSummary): void {
    this.save = save;
    this.root.innerHTML = landingHtml(this.save);
    // Re-bind dynamic map cards after re-render.
    const tmp = this.root;
    tmp.querySelectorAll<HTMLElement>('.map-card.is-live').forEach((card) => {
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-map-action]')) return;
        this.callbacks.onMapClick(card.dataset.mapId!, true);
      });
    });
    tmp.querySelectorAll<HTMLElement>('.map-card.is-soon').forEach((card) => {
      card.addEventListener('click', () => {
        this.callbacks.onMapClick(card.dataset.mapId!, false);
      });
    });
  }

  destroy(): void {
    this.root.removeEventListener('click', this.onClick);
    this.root.removeEventListener('click', this.onMapClick);
    this.root.innerHTML = '';
  }
}
