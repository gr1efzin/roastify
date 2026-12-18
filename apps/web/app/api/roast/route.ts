import { NextResponse } from 'next/server';
import {
  encryptRoast,
  getCachedRoast,
  getSessionToken,
  isAlreadyRoasted,
} from '../../../lib/session';
import { getUserProfile, getTopArtists, getTopTracks, getRecentlyPlayed, extractTopGenres } from '../../../lib/spotify';
import { buildRoastPrompt } from '../../../lib/prompts';
import { generateRoast } from '../../../lib/llm';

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

function isLlmBillingError(status: number | undefined, message: string): boolean {
  return status === 402 || status === 429 || /credit|quota|billing|trial|limit/i.test(message);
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

export async function POST(request: Request) {
  let regenerate = false;
  try {
    const body = (await request.json()) as { regenerate?: boolean };
    regenerate = Boolean(body?.regenerate);
  } catch {
    // Empty body on initial roast load
  }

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

    const topGenres = extractTopGenres(topArtists);
    const spotifyData = { profile, topArtists, topTracks, topGenres };
    const prompt = buildRoastPrompt(spotifyData);

    let roast: string;
    try {
      roast = await generateRoast(prompt);
    } catch (llmErr: unknown) {
      const llmStatus = (llmErr as { response?: { status?: number } }).response?.status;
      const llmMessage = getErrorMessage(llmErr);
      if (isLlmBillingError(llmStatus, llmMessage)) {
        console.error('[roast] llm error', llmStatus, llmMessage);
        return brokeLlmResponse();
      }
      throw llmErr;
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
    return NextResponse.json({ error: message }, { status });
  }
}
