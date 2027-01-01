import type { CategoryConfig, PresetLocation } from '@/types/place';

export const BRAND_COLORS = {
  navy: '#023453',
  orange: '#f97316',
  surface: '#ffffff',
} as const;

export const RADIUS_OPTIONS_KM = [1, 3, 5, 10, 25, 50] as const;

export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
] as const;

export const PRESET_LOCATIONS: PresetLocation[] = [
  {
    id: 'menteng',
    shortLabel: 'Menteng',
    label: 'Menteng, Jakarta Pusat',
    sublabel: 'Jakarta, Indonesia',
    lat: -6.1944,
    lng: 106.8229,
  },
  {
    id: 'ancol',
    shortLabel: 'Ancol',
    label: 'Ancol, Jakarta Utara',
    sublabel: 'Jakarta, Indonesia',
    lat: -6.1256,
    lng: 106.838,
  },
  {
    id: 'blok-m',
    shortLabel: 'Blok M',
    label: 'Blok M, Jakarta Selatan',
    sublabel: 'Jakarta, Indonesia',
    lat: -6.2442,
    lng: 106.8006,
  },
  {
    id: 'sentul',
    shortLabel: 'Sentul',
    label: 'Sentul City, Bogor',
    sublabel: 'Jawa Barat, Indonesia',
    lat: -6.5646,
    lng: 106.8588,
  },
  {
    id: 'braga',
    shortLabel: 'Braga',
    label: 'Braga, Bandung',
    sublabel: 'Jawa Barat, Indonesia',
    lat: -6.9175,
    lng: 107.6094,
  },
  {
    id: 'ubud',
    shortLabel: 'Ubud',
    label: 'Ubud, Gianyar',
    sublabel: 'Bali, Indonesia',
    lat: -8.5069,
    lng: 115.2625,
  },
  {
    id: 'shibuya',
    shortLabel: 'Shibuya',
    label: 'Shibuya, Tokyo',
    sublabel: 'Tokyo, Jepang',
    lat: 35.6595,
    lng: 139.7004,
  },
  {
    id: 'paris',
    shortLabel: 'Paris',
    label: 'Menara Eiffel, Paris',
    sublabel: 'Paris, Prancis',
    lat: 48.8584,
    lng: 2.2945,
  },
  {
    id: 'singapore',
    shortLabel: 'Marina Bay',
    label: 'Marina Bay, Singapura',
    sublabel: 'Singapura',
    lat: 1.2834,
    lng: 103.8607,
  },
];

export const CATEGORIES: CategoryConfig[] = [
  {
    id: 'kuliner',
    label: 'Kuliner & Makan',
    shortLabel: 'Kuliner',
    description: 'Restoran, warung, rumah makan & jajanan',
    icon: 'utensils',
    defaultRadiusKm: 5,
    osmFilters: [
      { key: 'amenity', values: ['restaurant', 'fast_food', 'food_court'] },
    ],
  },
  {
    id: 'hiburan',
    label: 'Hiburan & Wisata',
    shortLabel: 'Hiburan',
    description: 'Taman bermain, wahana, kebun binatang & objek wisata',
    icon: 'ferris-wheel',
    defaultRadiusKm: 25,
    osmFilters: [
      { key: 'tourism', values: ['attraction', 'theme_park', 'zoo', 'aquarium', 'viewpoint'] },
      { key: 'leisure', values: ['water_park', 'amusement_arcade', 'stadium', 'bowling_alley'] },
      { key: 'amenity', values: ['cinema', 'theatre', 'arts_centre'] },
    ],
  },
  {
    id: 'kopi',
    label: 'Kopi & Nongkrong',
    shortLabel: 'Kopi',
    description: 'Kafe, kedai kopi, teh, roti & tempat santai',
    icon: 'coffee',
    defaultRadiusKm: 5,
    osmFilters: [
      { key: 'amenity', values: ['cafe', 'ice_cream', 'pub', 'bar'] },
      { key: 'shop', values: ['coffee', 'bakery', 'pastry'] },
    ],
  },
  {
    id: 'belanja',
    label: 'Belanja',
    shortLabel: 'Belanja',
    description: 'Mal, pusat perbelanjaan, pasar & butik',
    icon: 'shopping-bag',
    defaultRadiusKm: 10,
    osmFilters: [
      { key: 'shop', values: ['mall', 'department_store', 'supermarket', 'books', 'gift'] },
      { key: 'amenity', values: ['marketplace'] },
    ],
  },
  {
    id: 'alam',
    label: 'Taman & Alam',
    shortLabel: 'Alam',
    description: 'Taman kota, pantai, air terjun & hutan',
    icon: 'trees',
    defaultRadiusKm: 10,
    osmFilters: [
      { key: 'leisure', values: ['park', 'garden', 'nature_reserve', 'playground'] },
      { key: 'natural', values: ['beach', 'waterfall', 'peak', 'spring'] },
    ],
  },
  {
    id: 'budaya',
    label: 'Museum & Budaya',
    shortLabel: 'Budaya',
    description: 'Museum, galeri seni, monumen & bangunan bersejarah',
    icon: 'landmark',
    defaultRadiusKm: 10,
    osmFilters: [
      { key: 'tourism', values: ['museum', 'gallery'] },
      { key: 'historic', values: ['monument', 'memorial', 'castle', 'ruins', 'archaeological_site'] },
    ],
  },
  {
    id: 'hotel',
    label: 'Hotel & Penginapan',
    shortLabel: 'Penginapan',
    description: 'Hotel, guest house, hostel & resor',
    icon: 'bed',
    defaultRadiusKm: 10,
    osmFilters: [
      { key: 'tourism', values: ['hotel', 'guest_house', 'hostel', 'resort', 'motel'] },
    ],
  },
  {
    id: 'olahraga',
    label: 'Olahraga & Gym',
    shortLabel: 'Olahraga',
    description: 'Gym, pusat kebugaran, kolam renang & lapangan',
    icon: 'dumbbell',
    defaultRadiusKm: 10,
    osmFilters: [
      { key: 'leisure', values: ['fitness_centre', 'sports_centre', 'swimming_pool', 'golf_course'] },
    ],
  },
  {
    id: 'kesehatan',
    label: 'Kesehatan & Apotek',
    shortLabel: 'Kesehatan',
    description: 'Rumah sakit, klinik, dokter & apotek terdekat',
    icon: 'heart-pulse',
    defaultRadiusKm: 5,
    osmFilters: [
      { key: 'amenity', values: ['hospital', 'clinic', 'pharmacy', 'doctors', 'dentist'] },
    ],
  },
];

export function getCategoryConfig(id: string): CategoryConfig {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}
