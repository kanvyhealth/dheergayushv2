import { type FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, connectAuthEmulator, getAuth } from 'firebase/auth';

/**
 * Firebase in the browser, and only in the browser.
 *
 * Firebase is the identity provider and nothing else: it proves the patient controls
 * the phone number and hands back an ID token. The API verifies that token and issues
 * our own session. Firebase never sees MongoDB and MongoDB never sees Firebase (spec
 * Section 3), which is why this file has no server-side twin.
 *
 * **Every `process.env` read here uses dot notation deliberately.** Next inlines
 * `NEXT_PUBLIC_*` into the client bundle by *statically* rewriting
 * `process.env.NEXT_PUBLIC_FOO`; the bracket form `process.env['NEXT_PUBLIC_FOO']` is
 * not rewritten and evaluates to `undefined` in the browser. The failure is silent at
 * build time and looks like a missing `.env` at runtime.
 */
let app: FirebaseApp | undefined;
let auth: Auth | undefined;

function requireEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `${name} is not set. Copy .env.example to .env — phone sign-in cannot run without it.`,
    );
  }
  return value;
}

export function firebaseAuth(): Auth {
  if (auth) return auth;

  const projectId = requireEnv(
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  );

  app =
    getApps()[0] ??
    initializeApp({
      apiKey: requireEnv(
        'NEXT_PUBLIC_FIREBASE_API_KEY',
        process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      ),
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? `${projectId}.firebaseapp.com`,
      projectId,
    });

  auth = getAuth(app);
  // The SMS is in English because the rest of the UI is; when a second locale lands
  // this reads from next-intl instead.
  auth.languageCode = 'en';

  const emulatorUrl = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
  if (emulatorUrl) {
    connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
    /*
     * The emulator has no reCAPTCHA to solve and no real SMS to receive. This flag
     * makes `RecaptchaVerifier` resolve to a mock rather than loading Google's script,
     * which is what lets the Playwright spec sign in for real. It must be set before
     * the verifier is constructed — the loader is chosen once, in its constructor.
     *
     * Reachable only when the emulator URL is set, and the API's env schema refuses to
     * boot a production process with `FIREBASE_AUTH_EMULATOR_HOST` set, so there is no
     * configuration in which this is on against real Firebase.
     */
    auth.settings.appVerificationDisabledForTesting = true;
  }

  return auth;
}

/** True when this build talks to the Auth emulator rather than real Firebase. */
export function usingAuthEmulator(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL);
}
