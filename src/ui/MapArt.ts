import type { MapRegistryEntry } from '../maps/registry';
import { icon } from './icons';

/** Hand-drawn editorial SVG vignettes for each city card (no external art assets). */
export function mapArt(map: MapRegistryEntry): string {
  switch (map.art) {
    case 'patna':
      return `<svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="pt-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#F3D7B4"/><stop offset=".62" stop-color="#EDB37D"/><stop offset="1" stop-color="#D98A5E"/></linearGradient>
          <linearGradient id="pt-river" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7CAEC0"/><stop offset="1" stop-color="#3F778F"/></linearGradient>
        </defs>
        <rect width="600" height="380" fill="url(#pt-sky)"/>
        <circle cx="462" cy="98" r="46" fill="#FFF3D4" opacity=".9"/>
        <path d="M0 238c60-20 120-10 180-20s140-30 220-18 140 8 200-6v78H0Z" fill="#55725A"/>
        <path d="M0 276c80-20 170-2 250-16s170-24 350-8v128H0Z" fill="url(#pt-river)" opacity=".95"/>
        <path d="M372 185c0-64 38-105 86-105s86 41 86 105Z" fill="#E6CB9E"/>
        <path d="M372 185c0-64 38-105 86-105s86 41 86 105" fill="none" stroke="#B98F5B" stroke-width="5"/>
        <path d="M392 185c8-42 32-72 66-80M424 185c4-38 18-66 40-78M454 185c-2-34-10-60-24-76M410 185c22-20 54-30 88-28" fill="none" stroke="#C29C6D" stroke-width="4" stroke-linecap="round"/>
        <rect x="430" y="55" width="56" height="26" rx="10" fill="#D7B684"/>
        <circle cx="458" cy="55" r="9" fill="#C59D6D"/>
        <path d="M40 330c18-56 60-58 82 0M150 342c12-42 46-48 64 0" fill="none" stroke="#2F5143" stroke-width="10" stroke-linecap="round" opacity=".75"/>
        <circle cx="70" cy="248" r="34" fill="#3F634C"/><circle cx="108" cy="240" r="28" fill="#4C7458"/><circle cx="142" cy="264" r="30" fill="#355A45"/>
        <rect x="66" y="270" width="10" height="48" rx="4" fill="#4B3B2C"/>
        <rect x="128" y="278" width="9" height="40" rx="4" fill="#4B3B2C"/>
        <g transform="translate(256 234)">
          <rect x="17" y="0" width="66" height="42" rx="13" fill="#E7B33B"/>
          <path d="M8 0h84l-8-15H16Z" fill="#2C3935"/>
          <rect x="23" y="10" width="54" height="20" rx="4" fill="#243C3C"/>
          <circle cx="30" cy="46" r="10" fill="#202423"/><circle cx="72" cy="46" r="10" fill="#202423"/>
          <circle cx="30" cy="46" r="4" fill="#C9C2B4"/><circle cx="72" cy="46" r="4" fill="#C9C2B4"/>
          <rect x="30" y="-9" width="38" height="10" rx="4" fill="#D39C2C"/>
        </g>
        <path d="M0 312c120-20 280-8 600-36v104H0Z" fill="#C9B596" opacity=".65"/>
        <path d="M210 368c70-46 170-56 300-42" fill="none" stroke="#F6E9D2" stroke-width="5" stroke-linecap="round" opacity=".5"/>
      </svg>`;
    case 'varanasi':
      return `<svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="vr-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#F8E2BF"/><stop offset="1" stop-color="#E9A263"/></linearGradient></defs>
        <rect width="600" height="380" fill="url(#vr-sky)"/>
        <circle cx="150" cy="112" r="52" fill="#FFF0CB"/>
        <path d="M0 250h600v130H0Z" fill="#8A5A3D"/>
        <g fill="#C88B5B"><rect x="40" y="186" width="130" height="130"/><rect x="190" y="152" width="90" height="164"/><rect x="300" y="176" width="150" height="140"/><rect x="470" y="196" width="110" height="120"/></g>
        <g fill="#E9C79A"><rect x="58" y="206" width="24" height="110"/><rect x="98" y="206" width="24" height="110"/><rect x="138" y="206" width="18" height="110"/><rect x="206" y="176" width="20" height="140"/><rect x="242" y="176" width="20" height="140"/><rect x="326" y="196" width="26" height="120"/><rect x="374" y="196" width="26" height="120"/><rect x="420" y="196" width="20" height="120"/><rect x="500" y="216" width="22" height="100"/><rect x="544" y="216" width="22" height="100"/></g>
        <path d="M208 152V86l38-50 38 50v66Z" fill="#D59B66"/><path d="M238 152V58l8-22 8 22v94Z" fill="#F1D3A7"/>
        <path d="M340 176l22-54 22 54Zm92 0 16-40 16 40Z" fill="#C98452"/>
        <g fill="#6C4532"><rect x="0" y="286" width="600" height="16"/><rect x="0" y="312" width="600" height="15"/><rect x="0" y="338" width="600" height="14"/></g>
        <path d="M0 356h600v24H0Z" fill="#4E7380"/>
        <path d="M322 330c14-5 42-5 58 0l-8 16h-42Z" fill="#3D3229"/><path d="M350 300v30" stroke="#3D3229" stroke-width="3"/><path d="M350 300l28 22h-28Z" fill="#F3E7D2"/>
        <path d="M0 86c70-12 180-10 270 8M360 40c60-10 140-6 210 10" fill="none" stroke="#FFF6E5" stroke-width="18" stroke-linecap="round" opacity=".35"/>
      </svg>`;
    case 'jaipur':
      return `<svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="jp-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#F7DCB9"/><stop offset="1" stop-color="#E8A98E"/></linearGradient></defs>
        <rect width="600" height="380" fill="url(#jp-sky)"/>
        <circle cx="118" cy="96" r="48" fill="#FFEFD3"/>
        <path d="M0 272c70-72 140-70 210 0Zm220-22c52-54 112-52 164 0Z" fill="#D8A18A" opacity=".7"/>
        <g fill="#D9746C">
          <rect x="128" y="178" width="344" height="160"/>
          <path d="M128 178h344v-22H128Z"/>
          <rect x="150" y="124" width="52" height="58"/><rect x="232" y="102" width="64" height="80"/><rect x="326" y="116" width="58" height="66"/><rect x="408" y="132" width="48" height="50"/>
          <path d="M150 124c0-22 26-26 26-42 0 16 26 20 26 42Zm82-22c0-24 32-28 32-48 0 20 32 24 32 48Zm94 14c0-22 29-25 29-42 0 17 29 20 29 42Zm82 16c0-18 24-22 24-36 0 14 24 18 24 36Z"/>
        </g>
        <g fill="#F6E3C5">
          <path d="M148 318v-46a14 14 0 0 1 28 0v46Zm42 0v-46a14 14 0 0 1 28 0v46Zm42 0v-46a14 14 0 0 1 28 0v46Zm42 0v-46a14 14 0 0 1 28 0v46Zm42 0v-46a14 14 0 0 1 28 0v46Zm42 0v-46a14 14 0 0 1 28 0v46Zm42 0v-46a14 14 0 0 1 28 0v46Zm42 0v-46a14 14 0 0 1 28 0v46Z"/>
        </g>
        <g fill="#B85550"><rect x="158" y="196" width="16" height="26" rx="8"/><rect x="196" y="196" width="16" height="26" rx="8"/><rect x="252" y="196" width="16" height="26" rx="8"/><rect x="290" y="196" width="16" height="26" rx="8"/><rect x="342" y="196" width="16" height="26" rx="8"/><rect x="380" y="196" width="16" height="26" rx="8"/><rect x="426" y="196" width="16" height="26" rx="8"/><rect x="462" y="196" width="16" height="26" rx="8"/></g>
        <g stroke="#5E3F42" stroke-width="2" fill="none"><path d="M470 56 520 92 470 128 420 92 470 56Z"/><path d="M470 56v72M420 92h100M470 128c-10 22-26 34-44 44"/></g>
        <path d="M0 338h600v42H0Z" fill="#C7A28B"/>
        <path d="M0 350h600" stroke="#F2DEC9" stroke-width="4" stroke-dasharray="28 20"/>
      </svg>`;
    case 'kochi':
      return `<svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="kc-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#DCEBE2"/><stop offset="1" stop-color="#F2D9AF"/></linearGradient><linearGradient id="kc-sea" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#6DA99A"/><stop offset="1" stop-color="#2E6D70"/></linearGradient></defs>
        <rect width="600" height="380" fill="url(#kc-sky)"/>
        <circle cx="452" cy="104" r="46" fill="#FFF0CB"/>
        <rect y="230" width="600" height="150" fill="url(#kc-sea)"/>
        <g fill="none" stroke="#2D4A45" stroke-width="5" stroke-linecap="round">
          <path d="M84 250c28-62 34-122 26-198M186 250c-20-66-22-132-6-208M324 256c18-56 24-112 18-170"/>
          <path d="M82 64c-44-26-66 10-68 34M104 92c38-32 76-22 92 10M98 134c-36-26-62-10-78 12M174 58c38-26 72-10 86 14M198 104c-40-26-72-10-86 10M334 98c34-24 74-14 90 10M350 142c-38-22-72-10-86 10"/>
        </g>
        <g stroke="#4A362A" stroke-width="5" fill="none" stroke-linecap="round">
          <path d="M412 210 560 92M428 192l-8-60M474 156l-2-54M518 124l4-50M420 200l-42 22M560 92l28-4"/>
          <path d="M448 180c22 22 38 46 44 74M494 142c22 28 34 54 38 86M530 112c24 26 38 58 42 90"/>
        </g>
        <path d="M430 260c36-12 108-12 142 0l-22 26h-98Z" fill="#6B4A32"/><path d="M478 260v-56" stroke="#6B4A32" stroke-width="3"/><path d="M478 204l40 40h-40Z" fill="#F6E5C8"/>
        <g fill="#F4E5C7" opacity=".7"><path d="M28 286c36-10 64-10 100 0M214 296c36-10 64-10 100 0M398 282c32-8 58-8 88 0M84 328c32-8 58-8 88 0M280 342c32-8 58-8 88 0M462 318c28-7 50-7 76 0" fill="none" stroke="#E9F4EA" stroke-width="4" stroke-linecap="round"/></g>
      </svg>`;
    case 'shillong':
    default:
      return `<svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="sh-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#DDE7E1"/><stop offset="1" stop-color="#F0DFC0"/></linearGradient></defs>
        <rect width="600" height="380" fill="url(#sh-sky)"/>
        <circle cx="130" cy="96" r="42" fill="#FFF3D6"/>
        <path d="M0 262 130 162l86 64 94-98 112 104 84-62 94 90v120H0Z" fill="#829A8C"/>
        <path d="M0 304 124 224l96 62 110-74 118 78 84-52 68 54v88H0Z" fill="#557168"/>
        <path d="M0 326c80-26 180-34 290-14s210 6 310-18v86H0Z" fill="#344E47"/>
        <g fill="#2C463F"><path d="m86 256 22-56 22 56h-10v34h-24v-34Zm104 12 20-50 20 50h-9v30h-22v-30Zm118-22 22-56 22 56h-10v34h-24v-34Zm116 30 18-44 18 44h-8v26h-20v-26Z"/></g>
        <g fill="#F7F1E3" opacity=".8"><ellipse cx="418" cy="86" rx="62" ry="19"/><ellipse cx="474" cy="72" rx="40" ry="15"/><ellipse cx="222" cy="116" rx="48" ry="14"/></g>
        <path d="M0 352c120-18 260-14 380 0s150 14 220 2v26H0Z" fill="#263D37"/>
        <g transform="translate(292 312)"><rect x="-26" y="-30" width="52" height="30" rx="8" fill="#E7B85A"/><rect x="-6" y="-66" width="12" height="38" rx="3" fill="#5B3B2B"/><circle cx="0" cy="-12" r="6" fill="#3B2C24"/></g>
      </svg>`;
  }
}

/** Compact map card used on the landing page, map modal and pause "change city" sheet. */
export function mapCardHtml(map: MapRegistryEntry, opts: { compact?: boolean } = {}): string {
  const live = map.status === 'live';
  const photo = live && map.heroImage
    ? `<span class="map-card__photo" style="background-image:url('${map.heroImage}')"></span>`
    : '';
  return `
  <article class="map-card ${live ? 'is-live' : 'is-soon'} ${opts.compact ? 'map-card--compact' : ''}" data-map-id="${map.id}"
    style="--accent:${map.accent};--accent-deep:${map.accentDeep};--accent-soft:${map.accentSoft}">
    <div class="map-card__art">
      ${mapArt(map)}
      ${photo}
      <div class="map-card__top">
        <span class="pill ${live ? 'pill--live' : 'pill--soon'}">${live ? '<i class="dot"></i>Live now' : `${icon('lock', 12, 2)}Coming soon`}</span>
        <span class="map-card__num">Map ${String(['patna', 'varanasi', 'jaipur', 'kochi', 'shillong'].indexOf(map.id) + 1).padStart(2, '0')}</span>
      </div>
      <span class="map-card__hindi">${map.hindi}</span>
    </div>
    <div class="map-card__body">
      <div class="map-card__heading">
        <div>
          <h3>${map.name}</h3>
          <p class="map-card__state">${map.state}, India</p>
        </div>
        <button class="icon-btn map-card__go" data-map-action="${map.id}" aria-label="${live ? `Explore ${map.name}` : `${map.name} coming soon`}">
          ${icon(live ? 'arrowUpRight' : 'lock', 18)}
        </button>
      </div>
      <p class="map-card__blurb">${map.blurb}</p>
      ${opts.compact ? '' : `<div class="map-card__tags">${(map.badges ?? []).slice(0, 3).map((b) => `<span>${b}</span>`).join('')}</div>`}
    </div>
  </article>`;
}
