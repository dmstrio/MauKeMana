import {
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

import {
  MAP_STYLE_URL,
  PRESET_LOCATIONS,
  getCategoryConfig,
} from '@/data/config';
import { formatDistance, getDevicePosition } from '@/lib/geo';
import { searchLocations } from '@/lib/geocoder';
import { buildGoogleMapsUrl } from '@/lib/mapsLink';
import { fetchPhotosBatch } from '@/lib/photos';
import { fetchPlaces } from '@/lib/places';
import {
  getLastOrigin,
  saveLastOrigin,
} from '@/lib/session';
import type {
  AppState,
  CategoryId,
  GeoOrigin,
  GeocodeSuggestion,
  PhotoResult,
  PlaceItem,
} from '@/types/place';

try {
  setWorkerUrl(workerUrl);
} catch {
  // Ignore if worker setup is not supported
}

const DEFAULT_ORIGIN: GeoOrigin = {
  label: PRESET_LOCATIONS[0].label,
  sublabel: PRESET_LOCATIONS[0].sublabel,
  lat: PRESET_LOCATIONS[0].lat,
  lng: PRESET_LOCATIONS[0].lng,
  source: 'preset',
};

const state: AppState = {
  step: 1,
  origin: DEFAULT_ORIGIN,
  categoryId: 'kuliner',
  radiusKm: 5,
  keyword: '',
  allPlaces: [],
  filteredQuery: '',
  viewMode: 'split',
  selectedPlaceId: null,
  isLoading: false,
  errorMessage: null,
};

const photoCache = new Map<string, PhotoResult | null>();
const skippedIds = new Set<string>();
let geocodeTimer: number | null = null;
let geocodeAbort: AbortController | null = null;
let photoRunToken = 0;

// Persistent MapLibre instance
let mapInstance: MapLibreMap | null = null;
let originMarker: Marker | null = null;
let mapStyleReady = false;
const RADIUS_SOURCE_ID = 'mk-radius-source';
const RADIUS_FILL_LAYER_ID = 'mk-radius-fill';
const RADIUS_LINE_LAYER_ID = 'mk-radius-line';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Element #${id} not found`);
  return node as T;
}

function createStaticSvg(name: string, className = 'h-5 w-5'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', className);

  const paths: Record<string, string[]> = {
    pin: ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z', 'M12 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
    external: ['M7 17 17 7', 'M7 7h10v10'],
    utensils: ['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7'],
    'ferris-wheel': ['M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', 'M12 2v4', 'M12 18v4', 'm4.93 4.93 2.83 2.83', 'm16.24 16.24 2.83 2.83', 'M2 12h4', 'M18 12h4', 'm4.93 19.07 2.83-2.83', 'm16.24 7.76 2.83-2.83', 'M9 22h6'],
    coffee: ['M10 2v2', 'M14 2v2', 'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1', 'M6 2v2'],
    'shopping-bag': ['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
    trees: ['M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z', 'M7 16v6', 'M13 19v3', 'M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5'],
    landmark: ['M3 22h18', 'M6 18v-7', 'M10 18v-7', 'M14 18v-7', 'M18 18v-7', 'm12 2 8 5H4Z'],
    bed: ['M2 4v16', 'M2 8h18a2 2 0 0 1 2 2v10', 'M2 17h20', 'M6 8v9'],
    dumbbell: ['M6.5 6.5h11', 'M6.5 17.5h11', 'M3 10v4', 'M21 10v4', 'M6 6v12', 'M18 6v12'],
    'heart-pulse': ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z', 'M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27'],
    radio: ['M4.9 19.1C1 15.2 1 8.8 4.9 4.9', 'M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5', 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', 'M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5', 'M19.1 4.9C23 8.8 23 15.1 19.1 19'],
  };

  const dList = paths[name] || paths.pin;
  for (const d of dList) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

// ---------- GeoJSON Circle Helper (WGS84 great-circle destination) ----------
function createCircleGeoJSON(
  lat: number,
  lng: number,
  radiusKm: number,
  points = 64
): GeoJSON.Feature<GeoJSON.Polygon> {
  const earthRadiusKm = 6371.0088;
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  const angDist = radiusKm / earthRadiusKm;
  const coords: [number, number][] = [];

  for (let i = 0; i <= points; i++) {
    const bearing = (i / points) * 2 * Math.PI;
    const destLat = Math.asin(
      Math.sin(latRad) * Math.cos(angDist) +
      Math.cos(latRad) * Math.sin(angDist) * Math.cos(bearing)
    );
    const destLng =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angDist) * Math.cos(latRad),
        Math.cos(angDist) - Math.sin(latRad) * Math.sin(destLat)
      );
    coords.push([(destLng * 180) / Math.PI, (destLat * 180) / Math.PI]);
  }

  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [coords],
    },
  };
}

const CATEGORY_MAP_COPY: Record<string, { title: string; subtitle: string }> = {
  kuliner: {
    title: 'Waktunya berburu makan enak!',
    subtitle: 'Atur jarak atau klik peta buat pindah area.',
  },
  hiburan: {
    title: 'Siap seru-seruan hari ini?',
    subtitle: 'Lebarkan jarak buat jangkau wahana lebih jauh.',
  },
  kopi: {
    title: 'Cari spot ngopi & santai',
    subtitle: 'Geser titik peta buat cari tempat paling pas.',
  },
  belanja: {
    title: 'Ayo cari spot belanja asyik',
    subtitle: 'Klik peta untuk pindah area, atur jarak sesukamu.',
  },
  alam: {
    title: 'Butuh udara segar sejenak?',
    subtitle: 'Atur jarak santai atau klik peta untuk ganti titik.',
  },
  budaya: {
    title: 'Jelajahi cerita di sekitar',
    subtitle: 'Geser titik peta buat intip spot budaya terdekat.',
  },
  hotel: {
    title: 'Cari tempat istirahat nyaman',
    subtitle: 'Atur jarak atau klik peta buat pilih area menginap.',
  },
  olahraga: {
    title: 'Saatnya gerak & tetap bugar!',
    subtitle: 'Geser titik peta buat cari gym atau lapangan terdekat.',
  },
  kesehatan: {
    title: 'Butuh layanan kesehatan cepat?',
    subtitle: 'Atur jarak buat temukan apotek atau klinik terdekat.',
  },
};

function updateMapOverlays(): void {
  const origin = state.origin ?? DEFAULT_ORIGIN;
  const cat = getCategoryConfig(state.categoryId);
  const pillStep1 = el('map-pill-step1');
  const pillStep2 = el('map-pill-step2');
  const cardTitle = el('map-card-title');
  const cardSub = el('map-card-subtitle');

  if (state.step === 1) {
    pillStep1.classList.remove('hidden');
    pillStep1.classList.add('inline-flex');
    pillStep2.classList.add('hidden');
    pillStep2.classList.remove('inline-flex');
    cardTitle.textContent = origin.label;
    cardSub.textContent = 'Gerakkan atau klik peta untuk geser lokasi';
  } else {
    pillStep1.classList.add('hidden');
    pillStep1.classList.remove('inline-flex');
    pillStep2.classList.remove('hidden');
    pillStep2.classList.add('inline-flex');

    const iconWrap = el('map-pill-icon');
    iconWrap.innerHTML = '';
    iconWrap.appendChild(createStaticSvg(cat.icon, 'h-4 w-4'));

    const radiusIconWrap = el('map-pill-radius-icon');
    if (!radiusIconWrap.hasChildNodes()) {
      radiusIconWrap.appendChild(createStaticSvg('radio', 'h-3.5 w-3.5'));
    }

    el('map-pill-category').textContent = cat.label;
    el('map-pill-radius').textContent = `${state.radiusKm} km`;

    const copy = CATEGORY_MAP_COPY[state.categoryId] ?? {
      title: `Mode ${cat.label}`,
      subtitle: 'Atur jarak atau klik peta buat pindah area.',
    };
    cardTitle.textContent = copy.title;
    cardSub.textContent = copy.subtitle;
  }
}

function updateRadiusCircle(shouldFit = false): void {
  if (!mapInstance || !mapStyleReady) return;
  const origin = state.origin ?? DEFAULT_ORIGIN;
  const source = mapInstance.getSource(RADIUS_SOURCE_ID) as
    | import('maplibre-gl').GeoJSONSource
    | undefined;

  if (!source) return;

  if (state.step === 2) {
    const circle = createCircleGeoJSON(origin.lat, origin.lng, state.radiusKm);
    source.setData(circle);
    mapInstance.setLayoutProperty(RADIUS_FILL_LAYER_ID, 'visibility', 'visible');
    mapInstance.setLayoutProperty(RADIUS_LINE_LAYER_ID, 'visibility', 'visible');

    if (shouldFit) {
      const coords = circle.geometry.coordinates[0];
      let minLng = Infinity;
      let maxLng = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (const [lng, lat] of coords) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      mapInstance.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding: 56, duration: 550 }
      );
    }
  } else {
    mapInstance.setLayoutProperty(RADIUS_FILL_LAYER_ID, 'visibility', 'none');
    mapInstance.setLayoutProperty(RADIUS_LINE_LAYER_ID, 'visibility', 'none');
  }
}

function syncOriginMarker(fly = false): void {
  const origin = state.origin ?? DEFAULT_ORIGIN;
  if (originMarker) {
    originMarker.setLngLat([origin.lng, origin.lat]);
  }
  if (mapInstance && fly) {
    mapInstance.flyTo({
      center: [origin.lng, origin.lat],
      zoom: state.step === 1 ? 13 : mapInstance.getZoom(),
      duration: 600,
    });
  }
  updateMapOverlays();
}

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) throw new Error('Reverse failed');
    const data = await res.json();
    const p = data?.features?.[0]?.properties;
    if (!p) throw new Error('Empty reverse');
    const parts = [p.name, p.district, p.city || p.town || p.village].filter(
      (x): x is string => Boolean(x)
    );
    const unique = Array.from(new Set(parts));
    if (unique.length > 0) return unique.slice(0, 2).join(', ');
  } catch {
    // Fallback to coordinate string
  }
  return `Titik (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

function initWorkspaceMap(): void {
  const container = document.getElementById('workspace-map');
  if (!container || mapInstance) return;

  const origin = state.origin ?? DEFAULT_ORIGIN;

  try {
    mapInstance = new MapLibreMap({
      container,
      style: MAP_STYLE_URL,
      center: [origin.lng, origin.lat],
      zoom: 13,
      attributionControl: false,
    });

    // Pulsing orange marker
    const pinWrap = document.createElement('div');
    pinWrap.className = 'mk-pin-wrap';
    const pulse = document.createElement('div');
    pulse.className = 'mk-pin-pulse';
    const dot = document.createElement('div');
    dot.className = 'mk-pin-dot';
    pinWrap.appendChild(pulse);
    pinWrap.appendChild(dot);

    originMarker = new Marker({ element: pinWrap })
      .setLngLat([origin.lng, origin.lat])
      .addTo(mapInstance);

    mapInstance.on('load', () => {
      mapStyleReady = true;
      mapInstance!.addSource(RADIUS_SOURCE_ID, {
        type: 'geojson',
        data: createCircleGeoJSON(origin.lat, origin.lng, state.radiusKm),
      });

      mapInstance!.addLayer({
        id: RADIUS_FILL_LAYER_ID,
        type: 'fill',
        source: RADIUS_SOURCE_ID,
        layout: { visibility: state.step === 2 ? 'visible' : 'none' },
        paint: {
          'fill-color': '#f97316',
          'fill-opacity': 0.14,
        },
      });

      mapInstance!.addLayer({
        id: RADIUS_LINE_LAYER_ID,
        type: 'line',
        source: RADIUS_SOURCE_ID,
        layout: { visibility: state.step === 2 ? 'visible' : 'none' },
        paint: {
          'line-color': '#f97316',
          'line-width': 2,
          'line-dasharray': [2, 2],
        },
      });

      updateRadiusCircle(state.step === 2);
      updateMapOverlays();
    });

    // Click anywhere on map to move origin pin
    mapInstance.on('click', async (e) => {
      const { lat, lng } = e.lngLat;
      const tempOrigin: GeoOrigin = {
        label: `Titik (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        lat,
        lng,
        source: 'search',
      };
      state.origin = tempOrigin;
      saveLastOrigin(tempOrigin);
      syncOriginMarker(false);
      updateRadiusCircle(false);
      if (state.step === 2) {
        el('step2-origin-label').textContent = tempOrigin.label;
      }

      const resolvedName = await reverseGeocode(lat, lng);
      if (state.origin && state.origin.lat === lat && state.origin.lng === lng) {
        state.origin.label = resolvedName;
        saveLastOrigin(state.origin);
        updateMapOverlays();
        if (state.step === 2) {
          el('step2-origin-label').textContent = resolvedName;
        }
      }
    });

    // ResizeObserver keeps map sharp on layout shifts
    const observer = new ResizeObserver(() => {
      mapInstance?.resize();
    });
    observer.observe(container);

    // Floating control buttons
    el('map-zoom-in-btn').addEventListener('click', () => mapInstance?.zoomIn());
    el('map-zoom-out-btn').addEventListener('click', () => mapInstance?.zoomOut());
    el('map-recenter-btn').addEventListener('click', () => {
      const cur = state.origin ?? DEFAULT_ORIGIN;
      mapInstance?.flyTo({ center: [cur.lng, cur.lat], zoom: 13, duration: 500 });
    });
  } catch {
    // Graceful degradation if WebGL is unavailable
  }
}

// ---------- Step Navigation & Header ----------
function updateStepUI(): void {
  const split = el('split-workspace');
  const s1 = el('step-1');
  const s2 = el('step-2');
  const s3 = el('step-3');

  const isResults = state.step === 3;
  split.classList.toggle('hidden', isResults);
  split.classList.toggle('grid', !isResults);

  s1.classList.toggle('hidden', state.step !== 1);
  s1.classList.toggle('flex', state.step === 1);
  s2.classList.toggle('hidden', state.step !== 2);
  s2.classList.toggle('flex', state.step === 2);
  s3.classList.toggle('hidden', !isResults);
  s3.classList.toggle('flex', isResults);

  // Header step pills (pill style, NO border-b-2)
  document.querySelectorAll<HTMLButtonElement>('[data-step-nav]').forEach((btn) => {
    const num = Number(btn.dataset.stepNav);
    const badge = btn.querySelector('.step-badge') as HTMLElement;
    const numEl = btn.querySelector('.step-num') as HTMLElement;
    const checkEl = btn.querySelector('.step-check') as HTMLElement;

    const isActive = num === state.step;
    const isDone = num < state.step;

    btn.classList.remove(
      'border-orange-300',
      'bg-orange-50',
      'text-orange-600',
      'border-transparent',
      'text-brand-navy',
      'text-slate-400'
    );
    badge.classList.remove(
      'bg-brand-orange',
      'bg-brand-navy',
      'bg-slate-200',
      'text-white',
      'text-slate-500'
    );

    if (isActive) {
      btn.classList.add('border-orange-300', 'bg-orange-50', 'text-orange-600');
      badge.classList.add('bg-brand-orange', 'text-white');
      numEl.classList.remove('hidden');
      checkEl.classList.add('hidden');
    } else if (isDone) {
      btn.classList.add('border-transparent', 'text-brand-navy');
      badge.classList.add('bg-brand-navy', 'text-white');
      numEl.classList.add('hidden');
      checkEl.classList.remove('hidden');
    } else {
      btn.classList.add('border-transparent', 'text-slate-400');
      badge.classList.add('bg-slate-200', 'text-slate-500');
      numEl.classList.remove('hidden');
      checkEl.classList.add('hidden');
    }
  });

  // Toggle mobile "← Awal" button visibility (only on steps 2 & 3)
  const mobileHomeBtn = document.getElementById('mobile-home-btn');
  if (mobileHomeBtn) {
    mobileHomeBtn.classList.toggle('hidden', state.step === 1);
    mobileHomeBtn.classList.toggle('inline-flex', state.step !== 1);
  }

  // Update connecting lines between steps
  document.querySelectorAll<HTMLElement>('[data-step-line]').forEach((line) => {
    const lineIdx = Number(line.dataset.stepLine);
    const done = state.step > lineIdx;
    line.classList.toggle('bg-brand-navy', done);
    line.classList.toggle('bg-slate-200', !done);
  });

  if (state.step === 2 && state.origin) {
    el('step2-origin-label').textContent = state.origin.label;
    updateCategoryUI();
  }

  if (!isResults && mapInstance) {
    window.setTimeout(() => {
      mapInstance?.resize();
      updateRadiusCircle(state.step === 2);
      updateMapOverlays();
    }, 60);
  }
}

function goToStep(step: 1 | 2 | 3): void {
  state.step = step;
  updateStepUI();
}

// ---------- Step 1: Location Selection ----------
function selectOrigin(origin: GeoOrigin): void {
  state.origin = origin;
  saveLastOrigin(origin);
  el('location-suggestions').classList.add('hidden');
  el('location-search-error').classList.add('hidden');
  el('gps-status').classList.add('hidden');
  syncOriginMarker(true);
  goToStep(2);
}

function renderSuggestions(items: GeocodeSuggestion[]): void {
  const box = el('location-suggestions');
  box.innerHTML = '';
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'px-4 py-3 text-xs text-slate-500';
    empty.textContent = 'Lokasi tidak ditemukan. Coba ketik nama kota atau wilayah lain.';
    box.appendChild(empty);
    box.classList.remove('hidden');
    return;
  }

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'flex w-full cursor-pointer items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 text-left transition last:border-b-0 hover:bg-orange-50/70';

    const left = document.createElement('div');
    left.className = 'flex min-w-0 items-center gap-2';
    const icon = createStaticSvg('pin', 'h-3.5 w-3.5 shrink-0 text-brand-orange');
    const name = document.createElement('span');
    name.className = 'truncate text-xs font-semibold text-brand-navy sm:text-sm';
    name.textContent = item.label;
    left.appendChild(icon);
    left.appendChild(name);

    const badge = document.createElement('span');
    badge.className = 'shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500';
    badge.textContent = item.sublabel;

    btn.appendChild(left);
    btn.appendChild(badge);

    btn.addEventListener('click', () => {
      selectOrigin({
        label: item.label,
        sublabel: item.sublabel,
        lat: item.lat,
        lng: item.lng,
        source: 'search',
      });
    });

    box.appendChild(btn);
  }
  box.classList.remove('hidden');
}

function initStep1(): void {
  const gpsBtn = el<HTMLButtonElement>('use-gps-btn');
  const gpsStatus = el('gps-status');
  const input = el<HTMLInputElement>('location-input');
  const clearBtn = el<HTMLButtonElement>('location-clear-btn');
  const form = el<HTMLFormElement>('location-search-form');
  const searchError = el('location-search-error');
  const suggestionsBox = el('location-suggestions');

  gpsBtn.addEventListener('click', async () => {
    gpsStatus.classList.add('hidden');
    const titleSpan = gpsBtn.querySelector('span > span');
    const originalText = titleSpan?.textContent || '';
    gpsBtn.disabled = true;
    gpsBtn.classList.add('opacity-80');
    if (titleSpan) titleSpan.textContent = 'Mendeteksi lokasi GPS...';

    try {
      const pos = await getDevicePosition();
      selectOrigin({
        label: 'Lokasi Saat Ini (GPS)',
        sublabel: `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`,
        lat: pos.lat,
        lng: pos.lng,
        source: 'gps',
      });
    } catch (err) {
      gpsStatus.textContent =
        err instanceof Error ? err.message : 'Gagal mengakses GPS perangkat.';
      gpsStatus.classList.remove('hidden');
    } finally {
      gpsBtn.disabled = false;
      gpsBtn.classList.remove('opacity-80');
      if (titleSpan && originalText) titleSpan.textContent = originalText;
    }
  });

  input.addEventListener('input', () => {
    const val = input.value.trim();
    clearBtn.classList.toggle('hidden', val.length === 0);
    clearBtn.classList.toggle('flex', val.length > 0);
    searchError.classList.add('hidden');

    if (geocodeTimer) window.clearTimeout(geocodeTimer);
    if (geocodeAbort) geocodeAbort.abort();

    if (val.length < 2) {
      suggestionsBox.classList.add('hidden');
      return;
    }

    geocodeTimer = window.setTimeout(async () => {
      geocodeAbort = new AbortController();
      try {
        const results = await searchLocations(val, geocodeAbort.signal, 5);
        renderSuggestions(results);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }, 250);
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.classList.add('hidden');
    clearBtn.classList.remove('flex');
    suggestionsBox.classList.add('hidden');
    searchError.classList.add('hidden');
    input.focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (val.length < 2) {
      searchError.textContent = 'Ketik minimal 2 huruf untuk mencari lokasi.';
      searchError.classList.remove('hidden');
      return;
    }
    searchError.classList.add('hidden');
    if (geocodeAbort) geocodeAbort.abort();
    geocodeAbort = new AbortController();
    try {
      const results = await searchLocations(val, geocodeAbort.signal, 5);
      if (results.length === 1) {
        selectOrigin({
          label: results[0].label,
          sublabel: results[0].sublabel,
          lat: results[0].lat,
          lng: results[0].lng,
          source: 'search',
        });
      } else {
        renderSuggestions(results);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      searchError.textContent = 'Gagal menghubungi layanan pencarian lokasi. Coba lagi.';
      searchError.classList.remove('hidden');
    }
  });

  document.addEventListener('click', (e) => {
    const target = e.target as Node;
    if (!form.contains(target) && !suggestionsBox.contains(target)) {
      suggestionsBox.classList.add('hidden');
    }
  });

  // Preset chips: hover previews on map, click selects
  document.querySelectorAll<HTMLButtonElement>('[data-preset-id]').forEach((btn) => {
    const lat = Number(btn.dataset.presetLat);
    const lng = Number(btn.dataset.presetLng);
    const label = btn.dataset.presetLabel || 'Lokasi';
    const sublabel = btn.dataset.presetSublabel || '';

    const previewOnMap = () => {
      if (!mapInstance) return;
      originMarker?.setLngLat([lng, lat]);
      mapInstance.flyTo({ center: [lng, lat], zoom: 13, duration: 550 });
      el('map-card-title').textContent = label;
    };

    btn.addEventListener('mouseenter', previewOnMap);
    btn.addEventListener('focus', previewOnMap);
    btn.addEventListener('click', () => {
      selectOrigin({ label, sublabel, lat, lng, source: 'preset' });
    });
  });
}

// ---------- Step 2: Category & Radius ----------
const CATEGORY_KEYWORD_EXAMPLES: Record<string, string> = {
  kuliner: 'Contoh: ramen, sate, bakso, sushi, seafood',
  hiburan: 'Contoh: kolam renang, bioskop, playground, waterpark',
  kopi: 'Contoh: matcha, cokelat, kopi susu, gelato, rooftop',
  belanja: 'Contoh: toko buku, elektronik, thrifting, florist, mall',
  alam: 'Contoh: taman kota, danau, pantai, hutan kota',
  budaya: 'Contoh: galeri seni, sejarah, perpustakaan, monumen',
  hotel: 'Contoh: hotel bintang 4, villa, guest house, resort',
  olahraga: 'Contoh: gym, futsal, kolam renang, badminton',
  kesehatan: 'Contoh: apotek 24 jam, klinik gigi, rumah sakit',
};

function updateCategoryUI(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-category-card]').forEach((card) => {
    const id = card.dataset.categoryCard as CategoryId;
    const isSelected = id === state.categoryId;
    const check = card.querySelector('.cat-check') as HTMLElement;
    const iconWrap = card.querySelector('.cat-icon') as HTMLElement;

    card.classList.toggle('border-brand-orange', isSelected);
    card.classList.toggle('bg-orange-50/70', isSelected);
    card.classList.toggle('border-slate-200', !isSelected);
    card.classList.toggle('bg-white', !isSelected);

    check.classList.toggle('hidden', !isSelected);
    check.classList.toggle('flex', isSelected);

    iconWrap.classList.toggle('bg-orange-100', isSelected);
    iconWrap.classList.toggle('text-brand-orange', isSelected);
    iconWrap.classList.toggle('bg-slate-50', !isSelected);
    iconWrap.classList.toggle('text-brand-navy', !isSelected);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-radius-km]').forEach((pill) => {
    const km = Number(pill.dataset.radiusKm);
    const active = km === state.radiusKm;
    pill.classList.toggle('bg-brand-navy', active);
    pill.classList.toggle('text-white', active);
    pill.classList.toggle('border-brand-navy', active);
    pill.classList.toggle('bg-white', !active);
    pill.classList.toggle('text-brand-navy', !active);
    pill.classList.toggle('border-slate-200', !active);
  });
  const exampleEl = document.getElementById('keyword-example');
  if (exampleEl) {
    exampleEl.textContent =
      CATEGORY_KEYWORD_EXAMPLES[state.categoryId] ??
      'Contoh: ramen, sate, bakso, sushi, seafood';
  }
}

function initStep2(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-category-card]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.dataset.categoryCard as CategoryId;
      const defaultRadius = Number(card.dataset.defaultRadius) || 5;
      state.categoryId = id;
      state.radiusKm = defaultRadius;
      el('radius-hint').textContent = `Default ${getCategoryConfig(id).shortLabel}: ${defaultRadius} km`;
      updateCategoryUI();
      updateRadiusCircle(true);
      updateMapOverlays();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-radius-km]').forEach((pill) => {
    pill.addEventListener('click', () => {
      state.radiusKm = Number(pill.dataset.radiusKm);
      el('radius-hint').textContent = `Jarak maksimal: ${state.radiusKm} km`;
      updateCategoryUI();
      updateRadiusCircle(true);
      updateMapOverlays();
    });
  });

  el('step2-change-origin-btn').addEventListener('click', () => goToStep(1));
  el('step2-back-btn').addEventListener('click', () => goToStep(1));

  el('search-places-btn').addEventListener('click', () => {
    state.keyword = el<HTMLInputElement>('keyword-input').value.trim();
    runPlaceSearch();
  });
}

// ---------- Step 3: Results (Full-Width No Map) ----------
function getActivePlaces(): { top5: PlaceItem[]; nearest: PlaceItem[]; totalCount: number } {
  const candidates = state.allPlaces.filter((p) => !skippedIds.has(p.id));
  const top5 = candidates.slice(0, 5);
  const top5Ids = new Set(top5.map((p) => p.id));

  const filterLower = state.filteredQuery.trim().toLowerCase();
  const nearest = state.allPlaces
    .filter((p) => !top5Ids.has(p.id))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .filter((p) =>
      filterLower.length === 0 ? true : p.name.toLowerCase().includes(filterLower)
    );

  return { top5, nearest, totalCount: state.allPlaces.length };
}

function applyPhotoToCard(placeId: string, photo: PhotoResult | null): void {
  const container = document.querySelector<HTMLElement>(`[data-photo-for="${CSS.escape(placeId)}"]`);
  if (!container || !photo) return;

  container.innerHTML = '';
  const img = document.createElement('img');
  img.src = photo.url;
  img.alt = container.dataset.placeName || 'Foto tempat';
  img.loading = 'lazy';
  img.className = 'h-full w-full object-cover transition duration-300 group-hover:scale-105';
  img.title = photo.attribution;
  img.onerror = () => {
    container.innerHTML = '';
    container.appendChild(
      createStaticSvg(getCategoryConfig(state.categoryId).icon, 'h-8 w-8 text-slate-400')
    );
  };
  container.appendChild(img);
}

function buildTop5Card(place: PlaceItem, rank: number): HTMLElement {
  const card = document.createElement('article');
  card.className = `mk-fade-up group flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-xl border bg-white shadow-2xs transition hover:shadow-md sm:w-auto sm:shrink ${rank === 1 ? 'border-orange-300 ring-1 ring-orange-200' : 'border-slate-200 hover:border-orange-300'
    }`;

  // Compact photo area that fits 1280x720 without outer scroll
  const media = document.createElement('div');
  media.className = 'relative h-24 w-full shrink-0 overflow-hidden bg-slate-100 lg:h-28';

  const photoBox = document.createElement('div');
  photoBox.dataset.photoFor = place.id;
  photoBox.dataset.placeName = place.name;
  photoBox.className = 'relative flex h-full w-full items-center justify-center bg-slate-100 text-slate-400';
  photoBox.appendChild(
    createStaticSvg(getCategoryConfig(place.categoryId).icon, 'h-8 w-8')
  );
  media.appendChild(photoBox);

  const cachedPhoto = photoCache.get(place.id);
  if (cachedPhoto) {
    window.requestAnimationFrame(() => applyPhotoToCard(place.id, cachedPhoto));
  }

  const rankBadge = document.createElement('span');
  rankBadge.className = 'absolute left-2 top-2 z-10 inline-flex h-6 min-w-[26px] items-center justify-center rounded-md bg-brand-orange px-1.5 text-[11px] font-extrabold text-white shadow-sm';
  rankBadge.textContent = `#${rank}`;
  media.appendChild(rankBadge);

  const body = document.createElement('div');
  body.className = 'flex flex-1 flex-col p-3';

  const title = document.createElement('h3');
  title.className = 'truncate text-sm font-extrabold text-brand-navy';
  title.title = place.name;
  title.textContent = place.name;

  const distText = document.createElement('p');
  distText.className = 'mt-0.5 truncate text-[11px] font-medium text-slate-500';
  distText.textContent = place.address
    ? `${formatDistance(place.distanceKm)} · ${place.address}`
    : `${formatDistance(place.distanceKm)} dari lokasimu`;

  const reasonsWrap = document.createElement('div');
  reasonsWrap.className = 'mt-2 mb-2.5 flex flex-wrap gap-1';
  for (const reason of place.reasons) {
    const chip = document.createElement('span');
    chip.className = 'rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-brand-navy';
    chip.textContent = reason;
    reasonsWrap.appendChild(chip);
  }

  const mapsLink = document.createElement('a');
  mapsLink.href = buildGoogleMapsUrl(place);
  mapsLink.target = '_blank';
  mapsLink.rel = 'noopener noreferrer';
  mapsLink.className = 'mt-auto inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-lg bg-brand-orange px-3 text-xs font-bold text-white transition hover:bg-brand-orange-hover';
  const mapsLabel = document.createElement('span');
  mapsLabel.textContent = 'Lihat di Google Maps';
  mapsLink.appendChild(mapsLabel);
  mapsLink.appendChild(createStaticSvg('external', 'h-3 w-3'));

  body.appendChild(title);
  body.appendChild(distText);
  body.appendChild(reasonsWrap);
  body.appendChild(mapsLink);

  card.appendChild(media);
  card.appendChild(body);
  return card;
}

function buildNearbyRow(place: PlaceItem): HTMLElement {
  const row = document.createElement('div');
  row.className = 'flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 transition hover:border-orange-300 hover:bg-orange-50/20';

  const left = document.createElement('div');
  left.className = 'flex min-w-0 flex-1 items-center gap-2.5';

  const iconBox = document.createElement('div');
  iconBox.className = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-brand-navy';
  iconBox.appendChild(createStaticSvg(getCategoryConfig(place.categoryId).icon, 'h-4 w-4'));

  const text = document.createElement('div');
  text.className = 'min-w-0';

  const title = document.createElement('p');
  title.className = 'truncate text-xs font-bold text-brand-navy';
  title.textContent = place.name;

  const addr = document.createElement('p');
  addr.className = 'truncate text-[11px] text-slate-500';
  addr.textContent = place.address
    ? `${formatDistance(place.distanceKm)} · ${place.address}`
    : `${formatDistance(place.distanceKm)} · ${place.categoryLabel}`;

  text.appendChild(title);
  text.appendChild(addr);
  left.appendChild(iconBox);
  left.appendChild(text);

  const gmap = document.createElement('a');
  gmap.href = buildGoogleMapsUrl(place);
  gmap.target = '_blank';
  gmap.rel = 'noopener noreferrer';
  gmap.className = 'inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-brand-orange transition hover:text-brand-orange-hover';
  const gmapText = document.createElement('span');
  gmapText.textContent = 'Maps';
  gmap.appendChild(gmapText);
  gmap.appendChild(createStaticSvg('external', 'h-3 w-3'));

  row.appendChild(left);
  row.appendChild(gmap);
  return row;
}

function renderResults(): void {
  const { top5, nearest, totalCount } = getActivePlaces();

  el('top5-count-label').textContent =
    totalCount > 0 ? `${top5.length} dari ${totalCount} tempat` : '0 tempat';
  el('nearby-count-label').textContent = `${nearest.length} lainnya`;
  el<HTMLButtonElement>('shuffle-top5-btn').disabled = totalCount <= 5;

  const top5List = el('top5-list');
  top5List.innerHTML = '';

  if (top5.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'col-span-full rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500';
    empty.textContent = 'Belum ada tempat yang cocok di radius ini. Coba perluas radius pencarian.';
    top5List.appendChild(empty);
  } else {
    top5.forEach((place, idx) => {
      top5List.appendChild(buildTop5Card(place, idx + 1));
    });
  }

  const nearbyList = el('nearby-list');
  nearbyList.innerHTML = '';
  if (nearest.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'col-span-full py-4 text-center text-xs text-slate-400';
    empty.textContent = 'Tidak ada hasil tambahan yang sesuai filter nama.';
    nearbyList.appendChild(empty);
  } else {
    for (const place of nearest.slice(0, 60)) {
      nearbyList.appendChild(buildNearbyRow(place));
    }
  }

  const needsPhoto = top5.filter((p) => !photoCache.has(p.id));
  if (needsPhoto.length > 0) {
    const myToken = ++photoRunToken;
    fetchPhotosBatch(
      needsPhoto,
      (placeId, photo) => {
        if (myToken !== photoRunToken) return;
        photoCache.set(placeId, photo);
        applyPhotoToCard(placeId, photo);
      },
      2
    );
  }
}

async function runPlaceSearch(): Promise<void> {
  if (!state.origin) return;
  skippedIds.clear();
  goToStep(3);

  const cat = getCategoryConfig(state.categoryId);
  el('results-summary-text').textContent = state.keyword
    ? `${state.origin.label} · ${cat.label} ("${state.keyword}") · ${state.radiusKm} km`
    : `${state.origin.label} · ${cat.label} · ${state.radiusKm} km`;

  el('loading-message').textContent = `Mencari ${cat.label.toLowerCase()} di sekitar ${state.origin.label}...`;
  el('results-loading').classList.remove('hidden');
  el('results-loading').classList.add('flex');
  el('results-error').classList.add('hidden');
  el('results-content').classList.add('hidden');

  try {
    const places = await fetchPlaces({
      lat: state.origin.lat,
      lng: state.origin.lng,
      categoryId: state.categoryId,
      radiusKm: state.radiusKm,
      keyword: state.keyword,
    });
    state.allPlaces = places;
    state.filteredQuery = '';
    el<HTMLInputElement>('nearby-filter-input').value = '';

    el('results-loading').classList.add('hidden');
    el('results-loading').classList.remove('flex');
    el('results-content').classList.remove('hidden');
    renderResults();
  } catch (err) {
    el('results-loading').classList.add('hidden');
    el('results-loading').classList.remove('flex');
    el('results-error').classList.remove('hidden');
    el('results-error-message').textContent =
      err instanceof Error
        ? err.message
        : 'Gagal memuat data tempat. Silakan coba lagi.';
  }
}

function initStep3(): void {
  el('change-location-btn').addEventListener('click', () => goToStep(1));
  el('change-filter-btn').addEventListener('click', () => goToStep(2));
  el('error-change-filter-btn').addEventListener('click', () => goToStep(2));
  el('retry-search-btn').addEventListener('click', () => runPlaceSearch());
  el('shuffle-top5-btn').addEventListener('click', () => {
    if (state.allPlaces.length <= 5) return;
    const { top5 } = getActivePlaces();
    for (const p of top5) {
      skippedIds.add(p.id);
    }
    const remaining = state.allPlaces.filter((p) => !skippedIds.has(p.id));
    if (remaining.length === 0) {
      skippedIds.clear();
    }
    renderResults();
  });

  el<HTMLInputElement>('nearby-filter-input').addEventListener('input', (e) => {
    state.filteredQuery = (e.target as HTMLInputElement).value;
    const { nearest } = getActivePlaces();
    el('nearby-count-label').textContent = `${nearest.length} lainnya`;
    const nearbyList = el('nearby-list');
    nearbyList.innerHTML = '';
    if (nearest.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'col-span-full py-4 text-center text-xs text-slate-400';
      empty.textContent = 'Tidak ada hasil yang sesuai filter nama.';
      nearbyList.appendChild(empty);
    } else {
      for (const place of nearest.slice(0, 60)) {
        nearbyList.appendChild(buildNearbyRow(place));
      }
    }
  });
}

// ---------- Boot ----------
function init(): void {
  const savedOrigin = getLastOrigin<GeoOrigin>();
  if (savedOrigin) {
    state.origin = savedOrigin;
  }

  el('brand-home-btn').addEventListener('click', () => goToStep(1));
  document.getElementById('mobile-home-btn')?.addEventListener('click', () => goToStep(1));
  document.querySelectorAll<HTMLButtonElement>('[data-step-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.stepNav) as 1 | 2 | 3;
      if (target === 3 && state.allPlaces.length === 0) {
        if (state.origin) runPlaceSearch();
        return;
      }
      goToStep(target);
    });
  });

  initStep1();
  initStep2();
  initStep3();
  initWorkspaceMap();
  updateCategoryUI();
  updateStepUI();
}

init();
