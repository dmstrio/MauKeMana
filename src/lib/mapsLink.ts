import type { PlaceItem } from '@/types/place';

/**
 * Opens Google Maps with the restaurant's name & address biased to its exact
 * coordinates at street-level zoom (18z), so Google Maps shows the real place
 * card (reviews, photos, hours) for the nearest branch rather than a raw
 * coordinate pin.
 */
export function buildGoogleMapsUrl(
  place: Pick<PlaceItem, 'name' | 'address' | 'lat' | 'lng'>
): string {
  const query = [place.name, place.address].filter(Boolean).join(' ').trim();
  const lat = place.lat.toFixed(6);
  const lng = place.lng.toFixed(6);
  return `https://www.google.com/maps/search/${encodeURIComponent(query)}/@${lat},${lng},18z`;
}
