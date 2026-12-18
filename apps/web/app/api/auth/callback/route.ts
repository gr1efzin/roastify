import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import axios from 'axios';
import { encryptToken } from '../../../../lib/session';
import { getBaseUrl } from '../../../../lib/baseUrl';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  const base = getBaseUrl();
  const store = await cookies();

  if (error || !code) {
    return NextResponse.redirect(`${base}/?error=access_denied`);
  }

  // CSRF check
  const savedState = store.get('spotify_state')?.value;
  if (!savedState || savedState !== state) {
    return NextResponse.redirect(`${base}/?error=state_mismatch`);
  }

  try {
    const { data: tokens } = await axios.post(
      'https://accounts.spotify.com/api/token',
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${base}/api/auth/callback`, // must match exactly what's in Spotify dashboard
        client_id: process.env.SPOTIFY_CLIENT_ID!,
        client_secret: process.env.SPOTIFY_CLIENT_SECRET!,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );

    if (!tokens?.access_token || typeof tokens.access_token !== 'string') {
      throw new Error('Missing Spotify access token');
    }

    const encrypted = encryptToken(tokens.access_token);
    const maxAge =
      typeof tokens.expires_in === 'number' && Number.isFinite(tokens.expires_in) && tokens.expires_in > 0
        ? tokens.expires_in
        : 3600;
    const res = NextResponse.redirect(`${base}/roast`);

    res.cookies.set('spotify_session', encrypted, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge,
      path: '/',
    });
    res.cookies.delete('spotify_state');

    return res;
  } catch (err: unknown) {
    const axErr = err as { response?: { status: number; data: unknown }; message?: string };
    console.error('[callback] token exchange failed:', axErr.response?.status, axErr.response?.data ?? axErr.message);
    console.error('[callback] redirect_uri sent:', `${base}/api/auth/callback`);
    return NextResponse.redirect(`${base}/?error=token_exchange_failed`);
  }
}
