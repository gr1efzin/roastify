import type { SpotifyData } from './spotify';

export interface StoredRoast {
  roast: string;
  data: SpotifyData;
}

const STORAGE_KEY = 'roastify:roast';

export function saveStoredRoast(payload: StoredRoast): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadStoredRoast(): StoredRoast | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoast>;
    if (typeof parsed.roast === 'string' && parsed.data) {
      return { roast: parsed.roast, data: parsed.data };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearStoredRoast(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
