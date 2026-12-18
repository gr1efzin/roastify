import axios from 'axios';

const spotifyApi = axios.create({
  baseURL: 'https://api.spotify.com/v1',
  timeout: 15_000,
});

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function isValidNamedItem<T extends { id?: unknown; name?: unknown }>(
  item: T | null | undefined
): item is T & { id: string; name: string } {
  return Boolean(
    item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      item.id.length > 0 &&
      typeof item.name === 'string' &&
      item.name.trim().length > 0
  );
}

export async function getUserProfile(token: string): Promise<SpotifyProfile> {
  const { data } = await spotifyApi.get('/me', { headers: authHeaders(token) });
  if (!data || typeof data !== 'object' || typeof data.id !== 'string') {
    throw new Error('Invalid Spotify profile response');
  }
  return {
    id: data.id,
    display_name: typeof data.display_name === 'string' ? data.display_name : null,
    images: Array.isArray(data.images) ? data.images : [],
  };
}

export async function getRecentlyPlayed(token: string, limit = 50) {
  const { data } = await spotifyApi.get('/me/player/recently-played', {
    params: { limit },
    headers: authHeaders(token),
  });
  // Returns unique tracks + unique artists derived from play history
  const tracks: SpotifyTrack[] = [];
  const artistMap = new Map<string, SpotifyArtist>();
  const seen = new Set<string>();
  const items = Array.isArray(data?.items) ? (data.items as { track?: SpotifyTrack | null }[]) : [];
  for (const item of items) {
    const track = item?.track;
    if (!isValidNamedItem(track)) continue;
    if (!seen.has(track.id)) {
      seen.add(track.id);
      tracks.push(track);
    }
    for (const a of Array.isArray(track.artists) ? track.artists : []) {
      if (isValidNamedItem(a) && !artistMap.has(a.id)) {
        artistMap.set(a.id, { id: a.id, name: a.name, genres: [], images: [], popularity: 0 });
      }
    }
  }
  return { tracks, artists: [...artistMap.values()] };
}

export async function getTopArtists(token: string, limit = 20) {
  const { data } = await spotifyApi.get('/me/top/artists', {
    params: { time_range: 'medium_term', limit },
    headers: authHeaders(token),
  });
  const items = Array.isArray(data?.items) ? (data.items as (SpotifyArtist | null)[]) : [];
  return items.filter(isValidNamedItem);
}

export async function getTopTracks(token: string, limit = 20) {
  const { data } = await spotifyApi.get('/me/top/tracks', {
    params: { time_range: 'medium_term', limit },
    headers: authHeaders(token),
  });
  const items = Array.isArray(data?.items) ? (data.items as (SpotifyTrack | null)[]) : [];
  return items.filter(isValidNamedItem);
}

export function extractTopGenres(artists: SpotifyArtist[]): string[] {
  const counts = new Map<string, number>();
  for (const artist of artists ?? []) {
    if (!Array.isArray(artist?.genres)) continue;
    for (const genre of artist.genres) {
      if (typeof genre === 'string' && genre.trim()) {
        counts.set(genre, (counts.get(genre) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([g]) => g);
}

// Minimal types we actually use
export interface SpotifyArtist {
  id: string;
  name: string;
  genres?: string[];
  images?: { url: string }[];
  popularity?: number;
}

export interface SpotifyTrack {
  id: string;
  name: string;
  artists?: { id: string; name: string }[];
  album?: { images?: { url: string }[] };
}

export interface SpotifyProfile {
  id: string;
  display_name?: string | null;
  images?: { url: string }[];
}

export interface SpotifyData {
  profile: SpotifyProfile;
  topArtists: SpotifyArtist[];
  topTracks: SpotifyTrack[];
  topGenres: string[];
}
