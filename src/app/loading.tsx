import styles from "./loading.module.css";

/**
 * Instant visual feedback during client-side route transitions.
 * Having a root `loading.tsx` also enables Next.js partial prefetching for
 * dynamic routes, so clicking any link transitions immediately instead of
 * waiting on the previous page until the server responds.
 */
export default function Loading() {
  return (
    <div className={styles.wrap} role="status" aria-live="polite" aria-label="Loading">
      <div className={styles.bar} aria-hidden="true" />
      <div className={styles.card} aria-hidden="true">
        <span className={styles.lineShort} />
        <span className={styles.lineLong} />
        <span className={styles.lineMed} />
      </div>
    </div>
  );
}
