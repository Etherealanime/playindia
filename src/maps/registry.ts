export type MapStatus = 'live' | 'coming-soon';

export interface MapRegistryEntry {
  id: string;
  name: string;
  hindi: string;
  state: string;
  status: MapStatus;
  tagline: string;
  blurb: string;
  accent: string;
  accentDeep: string;
  accentSoft: string;
  heroImage?: string;
  metaUrl?: string;
  sliceUrl?: string;
  landmarks?: number;
  badges?: string[];
  art: 'patna' | 'varanasi' | 'jaipur' | 'kochi' | 'shillong';
}

/** Data-driven map registry. Add a city here + a `src/maps/<id>/` module and it just works. */
export const MAPS: MapRegistryEntry[] = [
  {
    id: 'patna',
    name: 'Patna',
    hindi: 'पटना',
    state: 'Bihar',
    status: 'live',
    tagline: 'The city that takes its time.',
    blurb: 'Ganga ghats, Golghar’s spiral, Fraser Road’s shopfronts and chai at every corner — ten postcards, one riverfront city.',
    accent: '#BF5B36',
    accentDeep: '#8F3D1D',
    accentSoft: '#F1D9C9',
    heroImage: '/images/patna-hero.webp',
    metaUrl: '/maps/patna/patna-meta.json',
    sliceUrl: '/maps/patna/patna-slice.geojson',
    landmarks: 10,
    badges: ['Gandhi Maidan', 'Golghar', 'JP Ganga Path', 'Patna Junction'],
    art: 'patna',
  },
  {
    id: 'varanasi',
    name: 'Varanasi',
    hindi: 'वाराणसी',
    state: 'Uttar Pradesh',
    status: 'coming-soon',
    tagline: 'Ghats, gullies and first light.',
    blurb: 'Sunrise aartis, boatmen’s calls and a labyrinth of lanes along the oldest living city.',
    accent: '#C77A2E',
    accentDeep: '#8A4E16',
    accentSoft: '#F4E1C4',
    art: 'varanasi',
    badges: ['Dashashwamedh Ghat', 'Banaras lanes', 'Assi Ghat'],
  },
  {
    id: 'jaipur',
    name: 'Jaipur',
    hindi: 'जयपुर',
    state: 'Rajasthan',
    status: 'coming-soon',
    tagline: 'Pink mornings, kite skies.',
    blurb: 'Cycle-rickshaw lanes through the Walled City, chai at Chandpole and sunset over Nahargarh.',
    accent: '#C45B6B',
    accentDeep: '#8E3645',
    accentSoft: '#F5DDE2',
    art: 'jaipur',
    badges: ['Hawa Mahal', 'Johari Bazaar', 'Chandpole'],
  },
  {
    id: 'kochi',
    name: 'Kochi',
    hindi: 'कोच्चि',
    state: 'Kerala',
    status: 'coming-soon',
    tagline: 'Sea breeze, spice streets.',
    blurb: 'Chinese fishing nets, Fort Kochi murals and ferries hopping between spice-scented islands.',
    accent: '#2E8073',
    accentDeep: '#1D5A51',
    accentSoft: '#D7ECE6',
    art: 'kochi',
    badges: ['Fort Kochi', 'Mattancherry', 'Marine Drive'],
  },
  {
    id: 'shillong',
    name: 'Shillong',
    hindi: 'शिलांग',
    state: 'Meghalaya',
    status: 'coming-soon',
    tagline: 'Cloud streets & live music.',
    blurb: 'Pine-lined lanes, rain-washed cafés and the garage bands that gave India its rock capital.',
    accent: '#57736A',
    accentDeep: '#354B44',
    accentSoft: '#DCE6E1',
    art: 'shillong',
    badges: ['Police Bazaar', 'Ward’s Lake', 'Laitlum'],
  },
];

export function getMap(id: string): MapRegistryEntry | undefined {
  return MAPS.find((m) => m.id === id);
}

export const LIVE_MAP = MAPS.find((m) => m.status === 'live')!;
