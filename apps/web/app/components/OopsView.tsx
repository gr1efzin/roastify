import Disc from './Disc';
import styles from './OopsView.module.css';

export type OopsReason =
  | 'no_premium'
  | 'no_llm'
  | 'token_limit'
  | 'bad_input'
  | 'generation_failed';

const COPY: Record<
  OopsReason,
  { kicker: string; title: [string, string]; copy: string; note: string }
> = {
  no_premium: {
    kicker: 'OOPS · 403',
    title: ['The creator', 'is too broke.'],
    copy: 'Spotify blocked this roast because the app creator does not have an active Spotify Premium subscription right now. Honestly, their bank account is the real roast.',
    note: 'Check back once they renew Premium (or skip an iced coffee).',
  },
  no_llm: {
    kicker: 'OOPS · ONE PER PERSON',
    title: ['Sorry, the owner', 'is too broke.'],
    copy: 'Sorry, the owner is too broke to afford an LLM subscription for unlimited cards. You get one free roast per browser — cherish the emotional damage.',
    note: 'Save the card you already got, or come back after they find venture funding.',
  },
  token_limit: {
    kicker: 'OOPS · BRAIN MELTED',
    title: ['The AI ran out', 'of tokens on you.'],
    copy: 'Your music taste hit the token limit and left the LLM completely speechless. Not even a language model could survive that queue.',
    note: 'No roast was wasted — give it another shot.',
  },
  bad_input: {
    kicker: 'OOPS · NOTHING TO ROAST',
    title: ['Did you even', 'press play?'],
    copy: 'Spotify handed us bad or empty listening data, and we cannot roast dead air. Stream a few questionable tracks first or try again.',
    note: 'Your one free roast was not spent.',
  },
  generation_failed: {
    kicker: 'OOPS · MID-ROAST CRASH',
    title: ['The card caught', 'fire mid-roast.'],
    copy: 'Something blew up right in the middle of cooking your roast card. The needle skipped, the server panicked, and your playlist got off easy.',
    note: 'Nothing was saved or counted against you — hit try again.',
  },
};

export default function OopsView({
  reason = 'no_premium',
  onRetry,
  onBackToRoast,
}: {
  reason?: OopsReason;
  onRetry?: () => void;
  onBackToRoast?: () => void;
}) {
  const { kicker, title, copy, note } = COPY[reason];

  return (
    <main className={styles.page}>
      <div className={styles.disc} aria-hidden="true">
        <Disc />
      </div>
      <p className={styles.kicker}>{kicker}</p>
      <h1 className={styles.title}>
        {title[0]}
        <br />
        {title[1]}
      </h1>
      <p className={styles.copy}>{copy}</p>
      <p className={styles.note}>{note}</p>
      <div className={styles.actions}>
        {onRetry ? (
          <>
            <button type="button" onClick={onRetry} className={styles.homeLink}>
              <span className={styles.homeLinkInner}>Try again</span>
            </button>
            {onBackToRoast && (
              <button type="button" onClick={onBackToRoast} className={styles.secondaryLink}>
                Back to my roast
              </button>
            )}
            <a href="/" className={styles.secondaryLink}>
              Back home
            </a>
          </>
        ) : onBackToRoast ? (
          <>
            <button type="button" onClick={onBackToRoast} className={styles.homeLink}>
              <span className={styles.homeLinkInner}>Back to my roast</span>
            </button>
            <a href="/" className={styles.secondaryLink}>
              Back home
            </a>
          </>
        ) : (
          <a href="/" className={styles.homeLink}>
            <span className={styles.homeLinkInner}>Back home</span>
          </a>
        )}
      </div>
    </main>
  );
}
