import type { GeocodeSuggestion } from '@/types/place';
import { getCached, setCached } from './session';

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    name?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    country?: string;
    street?: string;
    district?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimItem {
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
}

function buildPhotonSuggestion(feature: PhotonFeature): GeocodeSuggestion | null {
  const coords = feature.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const [lng, lat] = coords;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;

  const p = feature.properties ?? {};
  const primary = p.name || p.district || p.city || p.town || p.village || p.street;
  if (!primary) return null;

  const areaParts = [p.district, p.city || p.town || p.village, p.state, p.country].filter(
    (part): part is string => Boolean(part) && part !== primary
  );
  const uniqueArea = Array.from(new Set(areaParts));
  const sublabel = uniqueArea.slice(0, 2).join(', ');
  const label =
    uniqueArea.length > 0 && !primary.includes(uniqueArea[0])
      ? `${primary}, ${uniqueArea[0]}`
      : primary;

  return {
    label,
    sublabel: sublabel || 'Lokasi Global',
    lat,
    lng,
  };
}

async function fetchPhoton(
  query: string,
  limit: number,
  signal?: AbortSignal
): Promise<GeocodeSuggestion[]> {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });
  const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
  const data = (await res.json()) as PhotonResponse;
  const features = Array.isArray(data.features) ? data.features : [];
  const results: GeocodeSuggestion[] = [];
  const seen = new Set<string>();

  for (const f of features) {
    const s = buildPhotonSuggestion(f);
    if (!s) continue;
    const key = `${s.label.toLowerCase()}:${s.lat.toFixed(3)}:${s.lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(s);
  }
  return results;
}

async function fetchNominatim(
  query: string,
  limit: number,
  signal?: AbortSignal
): Promise<GeocodeSuggestion[]> {
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: query,
    limit: String(limit),
  });
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    {
      signal,
      headers: { Accept: 'application/json' },
    }
  );
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const data = (await res.json()) as NominatimItem[];
  if (!Array.isArray(data)) return [];

  const results: GeocodeSuggestion[] = [];
  for (const item of data) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
    const parts = (item.display_name || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const primary = item.name || parts[0];
    if (!primary) continue;
    const sublabel = parts.slice(1, 3).join(', ') || 'Lokasi Global';
    const label = parts[1] && !primary.includes(parts[1]) ? `${primary}, ${parts[1]}` : primary;
    results.push({ label, sublabel, lat, lng });
  }
  return results;
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
  limit = 6
): Promise<GeocodeSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = `geo:${trimmed.toLowerCase()}:${limit}`;
  const cached = getCached<GeocodeSuggestion[]>(cacheKey);
  if (cached) return cached;

  // 1. Primary: Photon (no unsupported lang param)
  try {
    const results = await fetchPhoton(trimmed, limit, signal);
    if (results.length > 0) {
      setCached(cacheKey, results);
      return results;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
  }

  // 2. Fallback: OpenStreetMap Nominatim
  const fallback = await fetchNominatim(trimmed, limit, signal);
  if (fallback.length > 0) {
    setCached(cacheKey, fallback);
  }
  return fallback;
}
