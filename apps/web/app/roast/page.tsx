'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import RoastLoading from '../components/RoastLoading';
import RoastCard from '../components/RoastCard';
import OopsView, { type OopsReason } from '../components/OopsView';
import { loadStoredRoast, saveStoredRoast } from '../../lib/storage';
import type { SpotifyData } from '../../lib/spotify';
import styles from './page.module.css';

interface RoastResult {
  roast: string;
  data: SpotifyData;
}

type PageState = 'loading' | 'done' | OopsReason;

function isValidRoastResult(value: unknown): value is RoastResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Partial<RoastResult>;
  return (
    typeof candidate.roast === 'string' &&
    candidate.roast.trim().length > 0 &&
    Boolean(candidate.data) &&
    typeof candidate.data === 'object' &&
    Array.isArray(candidate.data?.topArtists) &&
    Array.isArray(candidate.data?.topTracks)
  );
}

function resolveErrorState(err: unknown): OopsReason | 'redirect_home' {
  const axErr = err as { response?: { status?: number; data?: { code?: string; error?: string } } };
  const status = axErr.response?.status;
  const code = axErr.response?.data?.code;
  const msg = axErr.response?.data?.error ?? '';

  if (status === 401) return 'redirect_home';
  if (code === 'NO_PREMIUM' || (status === 403 && /premium|subscription/i.test(msg))) {
    return 'no_premium';
  }
  if (code === 'BROKE_LLM' || status === 429) {
    return 'no_llm';
  }
  if (code === 'TOKEN_LIMIT' || code === 'EMPTY_OUTPUT') {
    return 'token_limit';
  }
  if (code === 'BAD_INPUT' || status === 400 || status === 422) {
    return 'bad_input';
  }
  return 'generation_failed';
}

export default function RoastPage() {
  const [state, setState] = useState<PageState>('loading');
  const [result, setResult] = useState<RoastResult | null>(null);
  const [creatingAnother, setCreatingAnother] = useState(false);

  const loadRoast = useCallback(async (isCancelled?: () => boolean) => {
    setState('loading');
    try {
      const res = await axios.post<RoastResult>('/api/roast');
      if (isCancelled?.()) return;
      if (!isValidRoastResult(res.data)) {
        setState('generation_failed');
        return;
      }
      saveStoredRoast(res.data);
      setResult(res.data);
      setState('done');
    } catch (err: unknown) {
      if (isCancelled?.()) return;
      const next = resolveErrorState(err);
      if (next === 'redirect_home') {
        window.location.href = '/';
        return;
      }
      if (next === 'no_llm') {
        const saved = loadStoredRoast();
        if (saved) {
          setResult(saved);
          setState('done');
          return;
        }
      }
      setState(next);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadRoast(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadRoast]);

  const handleCreateAnother = async () => {
    setCreatingAnother(true);
    try {
      const res = await axios.post<RoastResult>('/api/roast', { regenerate: true });
      if (!isValidRoastResult(res.data)) {
        setState('generation_failed');
        return;
      }
      saveStoredRoast(res.data);
      setResult(res.data);
      setState('done');
    } catch (err: unknown) {
      const next = resolveErrorState(err);
      if (next === 'redirect_home') {
        window.location.href = '/';
        return;
      }
      setState(next);
    } finally {
      setCreatingAnother(false);
    }
  };

  if (state === 'loading') {
    return (
      <main>
        <RoastLoading />
      </main>
    );
  }

  if (state !== 'done') {
    const canRetry = state === 'token_limit' || state === 'bad_input' || state === 'generation_failed';
    return (
      <OopsView
        reason={state}
        onRetry={canRetry ? () => void loadRoast() : undefined}
        onBackToRoast={result ? () => setState('done') : undefined}
      />
    );
  }

  if (!result) {
    return <OopsView reason="generation_failed" onRetry={() => void loadRoast()} />;
  }

  return (
    <main className={styles.page}>
      <div className={styles.result}>
        <a href="/" className={styles.brand}>
          Roastify
        </a>
        <header className={styles.header}>
          <h1 className={styles.title}>{result.data.profile?.display_name || 'Your Spotify'}</h1>
          <p className={styles.sub}>Here is your roast. Last six months. Nothing was stored.</p>
        </header>

        <ul className={styles.artistRow}>
          {(result.data.topArtists ?? []).slice(0, 5).map((artist) => (
            <li key={artist.id} className={styles.artistCard}>
              {artist.images?.[0]?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={artist.images[0].url} alt={artist.name} className={styles.artistImg} />
              ) : (
                <div className={styles.artistImgFallback} />
              )}
              <span className={styles.artistName}>{artist.name}</span>
            </li>
          ))}
        </ul>

        <RoastCard
          roast={result.roast}
          data={result.data}
          onCreateAnother={handleCreateAnother}
          creatingAnother={creatingAnother}
        />
      </div>
    </main>
  );
}
