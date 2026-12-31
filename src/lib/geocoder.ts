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

function buildSuggestion(feature: PhotonFeature): GeocodeSuggestion | null {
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

  // Deduplicate areaParts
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

  const fetchPhoton = async (withLang: boolean): Promise<GeocodeSuggestion[]> => {
    const params = new URLSearchParams({
      q: trimmed,
      limit: String(limit),
    });
    if (withLang) {
      params.set('lang', 'id');
    }

    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`Geocoder error: ${res.status}`);
    }
    const data = (await res.json()) as PhotonResponse;
    const features = Array.isArray(data.features) ? data.features : [];
    const results: GeocodeSuggestion[] = [];
    const seen = new Set<string>();

    for (const f of features) {
      const s = buildSuggestion(f);
      if (!s) continue;
      const key = `${s.label.toLowerCase()}:${s.lat.toFixed(3)}:${s.lng.toFixed(3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(s);
    }
    return results;
  };

  try {
    const results = await fetchPhoton(true);
    if (results.length > 0) {
      setCached(cacheKey, results);
      return results;
    }
    // Fallback without lang parameter
    const fallback = await fetchPhoton(false);
    setCached(cacheKey, fallback);
    return fallback;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Retry once without lang
    const fallback = await fetchPhoton(false);
    setCached(cacheKey, fallback);
    return fallback;
  }
}
