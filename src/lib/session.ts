const LAST_ORIGIN_KEY = 'maukemana:last_origin:v1';
const CACHE_PREFIX = 'maukemana:cache:v1:';

function safeSession(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function saveLastOrigin<T>(origin: T): void {
  const storage = safeSession();
  if (!storage) return;
  try {
    storage.setItem(LAST_ORIGIN_KEY, JSON.stringify(origin));
  } catch {
    // Ignore quota errors
  }
}

export function getLastOrigin<T>(): T | null {
  const storage = safeSession();
  if (!storage) return null;
  try {
    const raw = storage.getItem(LAST_ORIGIN_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function getCached<T>(key: string): T | null {
  const storage = safeSession();
  if (!storage) return null;
  try {
    const raw = storage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, value: T): void {
  const storage = safeSession();
  if (!storage) return;
  try {
    storage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // SessionStorage full; ignore silently
  }
}
