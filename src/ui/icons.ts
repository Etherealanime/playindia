/**
 * Inline SVG icon set — 24px grid, 1.8 stroke, rounded joins.
 * Keeps the UI crisp with zero icon-font/external requests.
 */
const P: Record<string, string> = {
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="7" y="5" width="3.4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.6" y="5" width="3.4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 7 9 4Zm0 0v13m6-10v13"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  settings: '<path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l1.7-1.3-1.8-3.1-2 .8a7.4 7.4 0 0 0-2.6-1.5L14.3 3h-4.2l-.4 2.4a7.4 7.4 0 0 0-2.6 1.5l-2-.8-1.8 3.1 1.7 1.3a7.6 7.6 0 0 0 0 3l-1.7 1.3 1.8 3.1 2-.8a7.4 7.4 0 0 0 2.6 1.5l.4 2.4h4.2l.4-2.4a7.4 7.4 0 0 0 2.6-1.5l2 .8 1.8-3.1-1.7-1.3Z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  volume: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/>',
  volumeOff: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z"/><path d="m16 9 5 6m0-6-5 6"/>',
  save: '<path d="M5 4h11l3 3v13H5V4Z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"/>',
  upload: '<path d="M12 16V5m0 0L8 9m4-4 4 4M5 19h14"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10 11v5m4-5v5"/>',
  flag: '<path d="M6 21V4m0 0c4-2 7 2 12 0v10c-5 2-8-2-12 0"/>',
  landmark: '<path d="M3 21h18M5 10v8m4.5-8v8m5-8v8m4.5-8v8M3 10l9-6 9 6H3Z"/>',
  waves: '<path d="M3 8c2.5 0 2.5-1.5 5-1.5S10.5 8 13 8s2.5-1.5 5-1.5S20.5 8 21 8M3 13c2.5 0 2.5-1.5 5-1.5s2.5 1.5 5 1.5 2.5-1.5 5-1.5 2.5 1.5 3 1.5M3 18c2.5 0 2.5-1.5 5-1.5s2.5 1.5 5 1.5 2.5-1.5 5-1.5 2.5 1.5 3 1.5"/>',
  crossroads: '<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5"/>',
  shop: '<path d="M4 9.5 5.5 4h13L20 9.5M4 9.5c0 1.5 1.2 2.5 2.7 2.5s2.6-1 2.6-2.5c0 1.5 1.2 2.5 2.7 2.5s2.7-1 2.7-2.5c0 1.5 1.2 2.5 2.6 2.5S20 11 20 9.5M5 12v8h14v-8M9.5 20v-5h5v5"/>',
  tree: '<path d="M12 21v-7m0 0c-3.8 0-6-2.2-6-5.2C6 6 8.6 3.5 12 3.5s6 2.5 6 5.3c0 3-2.2 5.2-6 5.2Z"/>',
  train: '<rect x="5" y="3.5" width="14" height="13.5" rx="3"/><path d="M5 10h14M9 21l1.5-4m4.5 4-1.5-4"/><circle cx="9" cy="13.6" r=".8" fill="currentColor"/><circle cx="15" cy="13.6" r=".8" fill="currentColor"/>',
  book: '<path d="M4 5.5c3-1 5.5-.5 8 1.2 2.5-1.7 5-2.2 8-1.2V19c-3-1-5.5-.5-8 1.2-2.5-1.7-5-2.2-8-1.2V5.5Z"/><path d="M12 6.7v13.5"/>',
  home: '<path d="m3.5 11 8.5-7 8.5 7M5.5 9.5V20h13V9.5M10 20v-6h4v6"/>',
  road: '<path d="M7 3 4 21m13-18 3 18M12 4v3m0 4v3m0 4v2"/>',
  chai: '<path d="M5 8h11v6.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8Zm11 1h1.8a2.8 2.8 0 0 1 0 5.6H16M8 3.5c0 1 .8 1 .8 2M12 3.5c0 1 .8 1 .8 2"/>',
  walk: '<circle cx="13" cy="4.5" r="1.6"/><path d="m9 21 2.5-6-2.5-3 1.5-5 3.5 2 2.5 3M12 8l-1 4 3 2 1 7M7 12l2-3"/>',
  auto: '<path d="M4 16V9.5C4 7.6 5.6 6 7.5 6h6c2.6 0 4.8 1.8 5.4 4.3L20 13v3h-2M4 16h2m4 0h6"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/><path d="M4 11h11"/>',
  mouse: '<rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 7v3.5"/>',
  touch: '<path d="M9 11V5.5a1.8 1.8 0 0 1 3.6 0V10m0-2.2a1.7 1.7 0 0 1 3.4 0V11m0-1.5a1.7 1.7 0 0 1 3.4 0v4.7c0 3.7-2.4 6.3-6 6.3-2.7 0-4.2-1.2-5.5-3.5L5 13.5a1.7 1.7 0 0 1 2.9-1.7L9 13"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/>',
  sparkle: '<path d="M12 3.5c.5 4.2 2.3 6 6.5 6.5-4.2.5-6 2.3-6.5 6.5-.5-4.2-2.3-6-6.5-6.5 4.2-.5 6-2.3 6.5-6.5ZM19 16c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4V8Z"/><circle cx="12" cy="13.5" r="3.5"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5M3 17l9 5 9-5"/>',
  gauge: '<path d="M4.5 17a9 9 0 1 1 15 0M12 13l4-5"/><circle cx="12" cy="14" r="1.5" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  droplet: '<path d="M12 3.5c3.5 4.4 6 7.4 6 10.5a6 6 0 0 1-12 0c0-3.1 2.5-6.1 6-10.5Z"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a2.5 2.5 0 1 1-2.5 2.5M3 16h7a2.5 2.5 0 1 1-2.5 2.5"/>',
  leaf: '<path d="M20 4C10 4 4 9 4 16c0 2 1 4 1 4s4-10 15-16ZM5 20c1-4 4-7 8-9"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8L12 3.5Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  rotate: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8L19 10h-6l0-7.5Z"/>',
  postcard: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.5 15.5 8 11l4 3.5 3-2.5 5.5 4.5M7 9h3"/>',
  crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8Z"/>',
};

export type IconName = keyof typeof P | string;

export function icon(name: IconName, size = 20, strokeWidth = 1.8): string {
  const body = P[name] ?? P.info;
  return `<svg class="icon icon--${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/** Brand mark — a stylised K + flight path inspired by a kite over the Ganga. */
export function brandMark(size = 36): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="14" fill="#BF5B36"/>
    <path d="M15 11.5v25M15 24c6-1.5 8-8 16.5-9.5M15 24c6.5 2.2 8.8 8 17 10" fill="none" stroke="#FFF9F0" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="15" cy="11.5" r="3.1" fill="#F2C14E"/>
  </svg>`;
}
