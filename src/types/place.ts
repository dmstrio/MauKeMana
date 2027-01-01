export type CategoryId =
  | 'kuliner'
  | 'hiburan'
  | 'kopi'
  | 'belanja'
  | 'alam'
  | 'budaya'
  | 'hotel'
  | 'olahraga'
  | 'kesehatan'
  | 'bebas';

export interface GeoOrigin {
  label: string;
  sublabel?: string;
  lat: number;
  lng: number;
  source: 'gps' | 'search' | 'preset';
}

export interface PresetLocation {
  id: string;
  shortLabel: string;
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
}

export interface OsmTagFilter {
  key: string;
  values: string[];
}

export interface CategoryConfig {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
  defaultRadiusKm: number;
  osmFilters: OsmTagFilter[];
}

export interface PlaceItem {
  id: string; // e.g. "node/12345"
  name: string;
  lat: number;
  lng: number;
  distanceKm: number;
  categoryId: CategoryId;
  categoryLabel: string;
  address: string;
  cuisine?: string;
  openingHours?: string;
  website?: string;
  phone?: string;
  wikipedia?: string;
  wikidata?: string;
  brand?: string;
  score: number;
  reasons: string[];
  tags: Record<string, string>;
}

export interface PhotoResult {
  url: string;
  attribution: string;
  sourceUrl?: string;
  source: 'wikipedia' | 'commons';
}

export interface GeocodeSuggestion {
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
}

export interface AppState {
  step: 1 | 2 | 3;
  origin: GeoOrigin | null;
  categoryId: CategoryId;
  radiusKm: number;
  keyword: string;
  allPlaces: PlaceItem[];
  filteredQuery: string;
  viewMode: 'split' | 'map';
  selectedPlaceId: string | null;
  isLoading: boolean;
  errorMessage: string | null;
}
