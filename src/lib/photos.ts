import type { PhotoResult, PlaceItem } from '@/types/place';
import { getCached, setCached } from './session';

const EXCLUDED_KEYWORDS = [
  'logo',
  'icon',
  'map',
  'peta',
  'flag',
  'coat of arms',
  'seal',
  'symbol',
  'diagram',
  'chart',
  'locator',
  'location',
];

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface WikiSummaryResponse {
  thumbnail?: {
    source?: string;
    width?: number;
    height?: number;
  };
  content_urls?: {
    desktop?: {
      page?: string;
    };
  };
}

interface CommonsPage {
  index?: number;
  title?: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    width?: number;
    height?: number;
    mime?: string;
    descriptionurl?: string;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
    };
  }>;
}

interface CommonsResponse {
  query?: {
    pages?: Record<string, CommonsPage>;
  };
}

function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, '').trim();
}

function isBadTitleOrRatio(title: string, width?: number, height?: number): boolean {
  const lower = title.toLowerCase();
  if (lower.endsWith('.svg')) return true;
  if (EXCLUDED_KEYWORDS.some((kw) => lower.includes(kw))) return true;
  if (width && height && width > 0 && height > 0) {
    const ratio = width / height;
    if (ratio > 2.4 || ratio < 0.45) return true;
  }
  return false;
}

async function fetchFromWikipedia(wikipediaTag: string): Promise<PhotoResult | null> {
  const parts = wikipediaTag.split(':');
  if (parts.length < 2) return null;
  const lang = parts[0].trim().toLowerCase();
  const title = parts.slice(1).join(':').trim();
  if (!lang || !title || !/^[a-z]{2,3}$/.test(lang)) return null;

  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const data = (await res.json()) as WikiSummaryResponse;
  const thumb = data.thumbnail?.source;
  if (!thumb) return null;

  return {
    url: thumb,
    attribution: `Sumber: Wikipedia (${lang.toUpperCase()})`,
    sourceUrl: data.content_urls?.desktop?.page,
    source: 'wikipedia',
  };
}

async function fetchFromCommons(query: string): Promise<PhotoResult | null> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '5',
    gsrsearch: query,
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '640',
    format: 'json',
    origin: '*',
  });

  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
  if (!res.ok) return null;

  const data = (await res.json()) as CommonsResponse;
  const pages = Object.values(data.query?.pages ?? {}).sort(
    (a, b) => (a.index ?? 99) - (b.index ?? 99)
  );

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || !info.mime || !ALLOWED_MIMES.has(info.mime)) continue;
    const title = page.title || '';
    if (isBadTitleOrRatio(title, info.width, info.height)) continue;

    const imgUrl = info.thumburl || info.url;
    if (!imgUrl) continue;

    const artist = info.extmetadata?.Artist?.value
      ? stripHtml(info.extmetadata.Artist.value).slice(0, 60)
      : '';
    const license = info.extmetadata?.LicenseShortName?.value
      ? stripHtml(info.extmetadata.LicenseShortName.value)
      : '';
    const attributionParts = ['Wikimedia Commons', artist, license].filter(Boolean);

    return {
      url: imgUrl,
      attribution: attributionParts.join(' · '),
      sourceUrl: info.descriptionurl,
      source: 'commons',
    };
  }

  return null;
}

export async function fetchPlacePhoto(place: PlaceItem): Promise<PhotoResult | null> {
  const cacheKey = `photo:${place.id}`;
  const cached = getCached<PhotoResult | 'none'>(cacheKey);
  if (cached === 'none') return null;
  if (cached) return cached;

  try {
    if (place.wikipedia) {
      const wikiPhoto = await fetchFromWikipedia(place.wikipedia);
      if (wikiPhoto) {
        setCached(cacheKey, wikiPhoto);
        return wikiPhoto;
      }
    }

    const commonsPhoto = await fetchFromCommons(place.name);
    if (commonsPhoto) {
      setCached(cacheKey, commonsPhoto);
      return commonsPhoto;
    }

    // Fallback to brand name (e.g. "KFC" instead of "KFC Jalan Cut Meutia")
    if (place.brand && place.brand.toLowerCase() !== place.name.toLowerCase()) {
      const brandPhoto = await fetchFromCommons(place.brand);
      if (brandPhoto) {
        setCached(cacheKey, brandPhoto);
        return brandPhoto;
      }
    }

    // Fallback to simplified name (strip street suffixes like "Jalan ...", "Jl. ...")
    const simplified = place.name.replace(/\s+(jalan|jl\.?|cabang|branch)\s+.+$/i, '').trim();
    if (simplified.length >= 3 && simplified.toLowerCase() !== place.name.toLowerCase()) {
      const simplePhoto = await fetchFromCommons(simplified);
      if (simplePhoto) {
        setCached(cacheKey, simplePhoto);
        return simplePhoto;
      }
    }

    setCached(cacheKey, 'none');
    return null;
  } catch {
    return null;
  }
}

/**
 * Simple concurrency limiter for photo requests (max 2 concurrent)
 * to be polite to Wikimedia/Wikipedia APIs and avoid HTTP 429.
 */
export async function fetchPhotosBatch(
  places: PlaceItem[],
  onResult: (placeId: string, photo: PhotoResult | null) => void,
  concurrency = 2
): Promise<void> {
  const queue = [...places];
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (!item) break;
      const photo = await fetchPlacePhoto(item);
      onResult(item.id, photo);
    }
  });
  await Promise.all(workers);
}
