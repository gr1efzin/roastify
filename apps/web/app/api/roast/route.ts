import { NextResponse } from 'next/server';
import {
  encryptRoast,
  getCachedRoast,
  getSessionToken,
  isAlreadyRoasted,
} from '../../../lib/session';
import { getUserProfile, getTopArtists, getTopTracks, getRecentlyPlayed, extractTopGenres } from '../../../lib/spotify';
import { buildRoastPrompt } from '../../../lib/prompts';
import { generateRoast, LlmError } from '../../../lib/llm';

const ROAST_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 60 * 60 * 24 * 30, // 30 days
  path: '/',
};

function getErrorMessage(err: unknown): string {
  const axiosErr = err as { response?: { data?: unknown }; message?: string };
  if (axiosErr.response?.data) {
    return typeof axiosErr.response.data === 'string'
      ? axiosErr.response.data
      : JSON.stringify(axiosErr.response.data);
  }
  return axiosErr.message ?? 'Unknown error';
}

function isSubscriptionError(status: number | undefined, message: string): boolean {
  return status === 403 && /premium|subscription/i.test(message);
}

function brokeLlmResponse() {
  return NextResponse.json(
    {
      error: 'Sorry, the owner is too broke to afford an LLM subscription.',
      code: 'BROKE_LLM',
    },
    { status: 429 }
  );
}

async function parseRequestBody(request: Request): Promise<{ ok: true; regenerate: boolean } | { ok: false; error: string }> {
  let raw = '';
  try {
    raw = await request.text();
  } catch {
    return { ok: false, error: 'Unable to read request body.' };
  }
  if (!raw.trim()) return { ok: true, regenerate: false };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON request body.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const record = parsed as Record<string, unknown>;
  if ('regenerate' in record && typeof record.regenerate !== 'boolean') {
    return { ok: false, error: 'Invalid regenerate flag.' };
  }

  return { ok: true, regenerate: Boolean(record.regenerate) };
}

async function generateWithTokenRetry(spotifyData: Parameters<typeof buildRoastPrompt>[0]): Promise<string> {
  try {
    return await generateRoast(buildRoastPrompt(spotifyData));
  } catch (err: unknown) {
    if (err instanceof LlmError && err.code === 'TOKEN_LIMIT') {
      return generateRoast(buildRoastPrompt(spotifyData, { maxArtists: 3, maxTracks: 3 }));
    }
    throw err;
  }
}

export async function POST(request: Request) {
  const parsedBody = await parseRequestBody(request);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error, code: 'BAD_INPUT' }, { status: 400 });
  }
  const { regenerate } = parsedBody;

  const cached = await getCachedRoast();
  const alreadyRoasted = await isAlreadyRoasted();

  if (regenerate && (cached || alreadyRoasted)) {
    return brokeLlmResponse();
  }

  // Return the initial roast if this browser already generated one
  if (cached) {
    return NextResponse.json(cached);
  }

  // Rate limit: one roast per browser when no cookie cache exists
  if (alreadyRoasted) {
    return brokeLlmResponse();
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  try {
    const profile = await getUserProfile(token);

    let topArtists, topTracks;
    try {
      [topArtists, topTracks] = await Promise.all([
        getTopArtists(token, 20),
        getTopTracks(token, 20),
      ]);
      if (topArtists.length === 0 && topTracks.length === 0) {
        const recent = await getRecentlyPlayed(token, 50);
        topArtists = recent.artists;
        topTracks = recent.tracks;
      }
    } catch (e: unknown) {
      const status = (e as { response?: { status: number } }).response?.status;
      if (status === 403 && !isSubscriptionError(status, getErrorMessage(e))) {
        // shortcut: no Premium — use recently-played instead, genres will be empty
        const recent = await getRecentlyPlayed(token, 50);
        topArtists = recent.artists;
        topTracks = recent.tracks;
      } else {
        throw e;
      }
    }

    if (topArtists.length === 0 && topTracks.length === 0) {
      return NextResponse.json(
        {
          error: 'Your Spotify history is empty — stream a few songs first so there is something to roast.',
          code: 'BAD_INPUT',
        },
        { status: 422 }
      );
    }

    const topGenres = extractTopGenres(topArtists);
    const spotifyData = { profile, topArtists, topTracks, topGenres };

    let roast: string;
    try {
      roast = await generateWithTokenRetry(spotifyData);
    } catch (llmErr: unknown) {
      const llmMessage = getErrorMessage(llmErr);
      console.error('[roast] llm error', llmMessage);
      if (llmErr instanceof LlmError) {
        if (llmErr.code === 'BROKE_LLM') return brokeLlmResponse();
        if (llmErr.code === 'TOKEN_LIMIT') {
          return NextResponse.json({ error: llmErr.message, code: 'TOKEN_LIMIT' }, { status: 422 });
        }
        return NextResponse.json({ error: llmErr.message, code: 'EMPTY_OUTPUT' }, { status: 502 });
      }
      return NextResponse.json(
        { error: 'The roast crashed mid-generation.', code: 'GENERATION_FAILED' },
        { status: 502 }
      );
    }

    const res = NextResponse.json({ roast, data: spotifyData });
    res.cookies.set('roast_used', '2', ROAST_COOKIE_OPTS);
    const packedRoast = encryptRoast(roast, spotifyData);
    if (packedRoast) {
      res.cookies.set('roast_cache', packedRoast, ROAST_COOKIE_OPTS);
    }
    return res;
  } catch (err: unknown) {
    // Log the full upstream error so we can debug in the terminal
    const axiosErr = err as { response?: { status: number; data: unknown }; message?: string };
    const status = axiosErr.response?.status ?? 500;
    const message = getErrorMessage(err);
    if (axiosErr.response) {
      console.error('[roast] upstream error', status, message);
    } else {
      console.error('[roast] error', axiosErr.message);
    }
    if (isSubscriptionError(status, message)) {
      return NextResponse.json({ error: message, code: 'NO_PREMIUM' }, { status: 403 });
    }
    if (status === 401) {
      return NextResponse.json({ error: message }, { status: 401 });
    }
    return NextResponse.json({ error: message, code: 'GENERATION_FAILED' }, { status });
  }
}
