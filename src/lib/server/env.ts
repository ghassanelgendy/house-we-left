/**
 * Server settings read when a request runs, never baked in at build time,
 * and a fetch that gives up after a few seconds.
 *
 * next.config.ts passes AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY
 * through `env` for the browser client (the skill's recipe), and Next.js
 * replaces every literal `process.env.AMPLIFY_BACKEND_URL` it sees with the
 * build-time value. Reading through a computed key here keeps server code on
 * the value the running server was started with.
 */

const env: Record<string, string | undefined> = process.env;

/** The variable's value now, or undefined when it is unset or empty. */
export function runtimeEnv(name: string): string | undefined {
  const value = env[name];
  return value ? value : undefined;
}

/** Longest a server-side call to the backend may take before the route answers 503. */
export const BACKEND_TIMEOUT_MS = 8000;

/** `fetch` that is aborted after `ms` (on top of any signal the caller passed). */
export function timedFetch(ms: number): typeof fetch {
  return (input, init = {}) => {
    const timeout = AbortSignal.timeout(ms);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return fetch(input, { ...init, signal });
  };
}
