import { cookies } from 'next/headers';
import crypto from 'crypto';
import zlib from 'zlib';
import type { SpotifyData } from './spotify';

const ALG = 'aes-256-gcm';
const MAX_ROAST_COOKIE_LEN = 3800;

function getKey(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET not set');
  // Derive exactly 32 bytes from whatever length secret they provide
  return crypto.createHash('sha256').update(secret).digest();
}

function seal(plain: Buffer, encoding: BufferEncoding): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALG, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString(encoding), tag.toString(encoding), encrypted.toString(encoding)].join('.');
}

function unseal(packed: string, encoding: BufferEncoding): Buffer {
  const [ivPart, tagPart, encPart] = packed.split('.');
  if (!ivPart || !tagPart || !encPart) throw new Error('Invalid session');
  const decipher = crypto.createDecipheriv(ALG, getKey(), Buffer.from(ivPart, encoding));
  decipher.setAuthTag(Buffer.from(tagPart, encoding));
  return Buffer.concat([decipher.update(Buffer.from(encPart, encoding)), decipher.final()]);
}

export function encryptToken(token: string): string {
  return seal(Buffer.from(token, 'utf8'), 'hex');
}

export function decryptToken(packed: string): string {
  return unseal(packed, 'hex').toString('utf8');
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  const raw = store.get('spotify_session')?.value;
  if (!raw) return null;
  try {
    return decryptToken(raw);
  } catch {
    return null;
  }
}

export async function isAlreadyRoasted(): Promise<boolean> {
  const store = await cookies();
  return store.get('roast_used')?.value === '2';
}

function compactSpotifyData(data: SpotifyData): SpotifyData {
  return {
    profile: {
      id: data.profile?.id ?? '',
      display_name: data.profile?.display_name ?? null,
      images: [],
    },
    topArtists: (data.topArtists ?? []).slice(0, 5).map((a) => ({
      id: a.id,
      name: a.name,
      images: a.images?.[0]?.url ? [{ url: a.images[0].url }] : [],
    })),
    topTracks: (data.topTracks ?? []).slice(0, 3).map((t) => ({
      id: t.id,
      name: t.name,
      artists: t.artists?.[0]?.name ? [{ id: t.artists[0].id ?? '', name: t.artists[0].name }] : [],
    })),
    topGenres: data.topGenres?.[0] ? [data.topGenres[0]] : [],
  };
}

export function encryptRoast(roast: string, data: SpotifyData): string | null {
  const payload = JSON.stringify({ roast, data: compactSpotifyData(data) });
  const compressed = zlib.deflateRawSync(Buffer.from(payload, 'utf8'));
  const packed = seal(compressed, 'base64url');
  return packed.length <= MAX_ROAST_COOKIE_LEN ? packed : null;
}

function isValidRoastPayload(parsed: unknown): parsed is { roast: string; data: SpotifyData } {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const candidate = parsed as { roast?: unknown; data?: unknown };
  if (typeof candidate.roast !== 'string' || !candidate.roast.trim()) return false;
  if (!candidate.data || typeof candidate.data !== 'object' || Array.isArray(candidate.data)) {
    return false;
  }
  const data = candidate.data as Partial<SpotifyData>;
  return Array.isArray(data.topArtists) && Array.isArray(data.topTracks);
}

export async function getCachedRoast(): Promise<{ roast: string; data: SpotifyData } | null> {
  const store = await cookies();
  const raw = store.get('roast_cache')?.value;
  if (!raw) return null;
  try {
    const compressed = unseal(raw, 'base64url');
    const parsed: unknown = JSON.parse(zlib.inflateRawSync(compressed).toString('utf8'));
    if (isValidRoastPayload(parsed)) {
      return { roast: parsed.roast, data: parsed.data };
    }
    return null;
  } catch {
    return null;
  }
}
