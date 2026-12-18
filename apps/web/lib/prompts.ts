import type { SpotifyData } from './spotify';

const MAX_NAME_LEN = 40;
const MAX_ARTIST_LEN = 60;
const MAX_TRACK_LEN = 80;
const MAX_GENRE_LEN = 40;

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function buildRoastPrompt(
  data: SpotifyData,
  options: { maxArtists?: number; maxTracks?: number } = {}
): string {
  const maxArtists = options.maxArtists ?? 8;
  const maxTracks = options.maxTracks ?? 5;

  const artists = (data.topArtists ?? [])
    .slice(0, maxArtists)
    .map((a) => sanitizeText(a?.name, MAX_ARTIST_LEN))
    .filter(Boolean)
    .join(', ');
  const tracks = (data.topTracks ?? [])
    .slice(0, maxTracks)
    .map((t) => {
      const trackName = sanitizeText(t?.name, MAX_TRACK_LEN);
      if (!trackName) return '';
      const artistName = sanitizeText(t?.artists?.[0]?.name, MAX_ARTIST_LEN);
      return artistName ? `"${trackName}" by ${artistName}` : `"${trackName}"`;
    })
    .filter(Boolean)
    .join(', ');
  const genres = (data.topGenres ?? [])
    .slice(0, 8)
    .map((g) => sanitizeText(g, MAX_GENRE_LEN))
    .filter(Boolean)
    .join(', ');
  const name = sanitizeText(data.profile?.display_name, MAX_NAME_LEN) || 'this person';

  return `You are the most savage, ruthless comedy roast writer alive. Your job is to absolutely DESTROY ${name}'s music taste based on their Spotify data. No mercy. No softening. No diplomatic qualifiers.

Rules:
- Be BRUTALLY specific — name the exact artists and tracks and explain WHY they're embarrassing
- Make cutting pop culture comparisons (e.g. "this is the playlist of someone who peaked in middle school")
- Attack the personality this taste reveals, not just the music itself
- Use wit and specificity — generic insults are lazy, make it sting with precision
- DO NOT start with "Oh", "Well", "Look", or any warm-up phrase — open with the kill shot
- 150-200 words max
- End with ONE backhanded compliment so cruel it almost counts as a second insult
- Do NOT include any disclaimers, apologies, or softening language whatsoever

Their Spotify data:
- Top Artists: ${artists || 'none'}
- Top Tracks: ${tracks || 'none'}${genres ? `\n- Top Genres: ${genres}` : ''}

Now destroy them:`;
}
