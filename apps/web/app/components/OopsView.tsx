import Disc from './Disc';
import styles from './OopsView.module.css';

export default function OopsView() {
  return (
    <main className={styles.page}>
      <div className={styles.disc} aria-hidden="true">
        <Disc />
      </div>
      <p className={styles.kicker}>OOPS · 403</p>
      <h1 className={styles.title}>
        The creator
        <br />
        is too broke.
      </h1>
      <p className={styles.copy}>
        Spotify blocked this roast because the app creator does not have an active Spotify Premium
        subscription right now. Honestly, their bank account is the real roast.
      </p>
      <p className={styles.note}>Check back once they renew Premium (or skip an iced coffee).</p>
      <a href="/" className={styles.homeLink}>
        <span className={styles.homeLinkInner}>Back home</span>
      </a>
    </main>
  );
}
