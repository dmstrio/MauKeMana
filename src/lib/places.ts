import { OVERPASS_ENDPOINTS, getCategoryConfig } from '@/data/config';
import type { CategoryId, PlaceItem } from '@/types/place';
import { haversineKm } from './geo';
import { getCached, setCached } from './session';

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat: number;
    lon: number;
  };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function computeBbox(lat: number, lng: number, radiusKm: number): string {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  const lngDelta = radiusKm / (111.32 * cosLat);
  const south = (lat - latDelta).toFixed(5);
  const west = (lng - lngDelta).toFixed(5);
  const north = (lat + latDelta).toFixed(5);
  const east = (lng + lngDelta).toFixed(5);
  return `${south},${west},${north},${east}`;
}

function buildOverpassQuery(
  lat: number,
  lng: number,
  radiusKm: number,
  categoryId: CategoryId,
  keyword: string
): string {
  const cleanKeyword = keyword.trim();
  const bbox = computeBbox(lat, lng, radiusKm);
  const clauses: string[] = [];

  if (cleanKeyword.length >= 2) {
    // Fast indexed keyword search using bounding box
    const regex = escapeRegex(cleanKeyword);
    clauses.push(`node["name"~"${regex}",i];`);
    clauses.push(`way["name"~"${regex}",i];`);
    clauses.push(`node["cuisine"~"${regex}",i]["name"];`);
  } else {
    // Fast bounding-box category search (uses spatial index)
    const category = getCategoryConfig(categoryId);
    for (const filter of category.osmFilters) {
      const valuePattern = filter.values.join('|');
      clauses.push(`node["${filter.key}"~"^(${valuePattern})$"]["name"];`);
      clauses.push(`way["${filter.key}"~"^(${valuePattern})$"]["name"];`);
    }
  }

  const maxLimit = radiusKm >= 15 ? 80 : 120;
  return `[out:json][timeout:10][bbox:${bbox}];\n(\n  ${clauses.join('\n  ')}\n);\nout center tags ${maxLimit};`;
}

function formatAddress(tags: Record<string, string>): string {
  const street = tags['addr:street'] || tags['addr:full'];
  const houseNumber = tags['addr:housenumber'];
  const suburb =
    tags['addr:suburb'] ||
    tags['addr:neighbourhood'] ||
    tags['addr:quarter'] ||
    tags['addr:district'];
  const city = tags['addr:city'] || tags['addr:town'] || tags['addr:village'];

  const parts: string[] = [];
  if (street) {
    parts.push(houseNumber ? `${street} No. ${houseNumber}` : street);
  }
  if (suburb && suburb !== street) {
    parts.push(suburb);
  }
  if (city && city !== suburb) {
    parts.push(city);
  }
  return parts.join(', ');
}

export function scorePlace(
  tags: Record<string, string>,
  distanceKm: number,
  radiusKm: number,
  keyword: string
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  const hasWiki = Boolean(tags.wikipedia || tags.wikidata);
  const hasWebsite = Boolean(tags.website || tags['contact:website']);
  const hasHours = Boolean(tags.opening_hours);
  const hasPhone = Boolean(tags.phone || tags['contact:phone']);
  const hasCuisineOrBrand = Boolean(tags.cuisine || tags.brand);
  const hasAddress = Boolean(tags['addr:street'] || tags['addr:full']);

  if (hasWiki) {
    score += 38;
    reasons.push('Destinasi Terkenal');
  }
  if (hasWebsite) {
    score += 18;
    reasons.push('Punya Situs Resmi');
  }
  if (hasHours) {
    score += 16;
    reasons.push('Ada Info Jam Buka');
  }
  if (hasPhone) {
    score += 10;
    if (reasons.length < 3) reasons.push('Ada Info Kontak');
  }
  if (hasCuisineOrBrand) {
    score += 10;
    if (reasons.length < 3 && tags.cuisine) {
      const firstCuisine = tags.cuisine.split(';')[0].replace(/_/g, ' ');
      reasons.push(
        firstCuisine.charAt(0).toUpperCase() + firstCuisine.slice(1)
      );
    }
  }
  if (hasAddress) {
    score += 8;
    if (reasons.length < 3) reasons.push('Alamat Lengkap');
  }

  // Keyword match boost
  const cleanKw = keyword.trim().toLowerCase();
  const nameLower = (tags.name || '').toLowerCase();
  if (cleanKw.length >= 2 && nameLower.includes(cleanKw)) {
    score += 45;
    if (!reasons.includes('Sesuai Kata Kunci')) {
      reasons.unshift('Sesuai Kata Kunci');
    }
  }

  // Distance factor (closer = higher score)
  const safeRadius = Math.max(radiusKm, 1);
  const proximityRatio = Math.max(0, 1 - distanceKm / safeRadius);
  score += Math.round(proximityRatio * 20);

  if (reasons.length === 0) {
    reasons.push('Terdekat');
  }

  return { score, reasons: reasons.slice(0, 3) };
}

async function fetchWithTimeout(
  url: string,
  body: string,
  timeoutMs: number
): Promise<OverpassResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: `data=${encodeURIComponent(body)}`,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as OverpassResponse;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchPlaces(params: {
  lat: number;
  lng: number;
  categoryId: CategoryId;
  radiusKm: number;
  keyword?: string;
}): Promise<PlaceItem[]> {
  const { lat, lng, categoryId, radiusKm, keyword = '' } = params;
  const cleanKeyword = keyword.trim();
  const cacheKey = `places:${lat.toFixed(3)},${lng.toFixed(3)},${categoryId},${radiusKm},${cleanKeyword.toLowerCase()}`;

  const cached = getCached<PlaceItem[]>(cacheKey);
  if (cached) return cached;

  const query = buildOverpassQuery(lat, lng, radiusKm, categoryId, cleanKeyword);
  const category = getCategoryConfig(categoryId);

  let data: OverpassResponse | null = null;
  let lastError: unknown = null;

  // Fast race across public Overpass servers with short 10s timeout
  try {
    data = await Promise.any(
      OVERPASS_ENDPOINTS.map((endpoint) => fetchWithTimeout(endpoint, query, 10000))
    );
  } catch (err) {
    lastError = err;
  }

  if (!data || !Array.isArray(data.elements)) {
    throw lastError instanceof Error
      ? new Error(
          'Server kami sedang ramai, daftar tempat belum bisa dimuat saat ini. Tunggu beberapa detik lalu coba lagi.'
        )
      : new Error('Server kami sedang ramai. Silakan coba lagi dalam beberapa saat.');
  }

  const seen = new Set<string>();
  const places: PlaceItem[] = [];

  for (const el of data.elements) {
    const tags = el.tags;
    if (!tags || !tags.name) continue;

    const itemLat = el.lat ?? el.center?.lat;
    const itemLng = el.lon ?? el.center?.lon;
    if (typeof itemLat !== 'number' || typeof itemLng !== 'number') continue;

    const uniqueId = `${el.type}/${el.id}`;
    const nameKey = `${tags.name.trim().toLowerCase()}:${itemLat.toFixed(4)}:${itemLng.toFixed(4)}`;
    if (seen.has(uniqueId) || seen.has(nameKey)) continue;
    seen.add(uniqueId);
    seen.add(nameKey);

    const distanceKm = haversineKm(lat, lng, itemLat, itemLng);
    if (distanceKm > radiusKm) continue;
    const { score, reasons } = scorePlace(tags, distanceKm, radiusKm, cleanKeyword);

    places.push({
      id: uniqueId,
      name: tags.name.trim(),
      lat: itemLat,
      lng: itemLng,
      distanceKm,
      categoryId,
      categoryLabel: category.label,
      address: formatAddress(tags),
      cuisine: tags.cuisine,
      openingHours: tags.opening_hours,
      website: tags.website || tags['contact:website'],
      phone: tags.phone || tags['contact:phone'],
      wikipedia: tags.wikipedia,
      wikidata: tags.wikidata,
      brand: tags.brand,
      score,
      reasons,
      tags,
    });
  }

  // If user gave a keyword, keep matching ones prioritized; otherwise return all sorted by score
  places.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);

  setCached(cacheKey, places);
  return places;
}
