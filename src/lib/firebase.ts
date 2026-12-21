import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// The Recipe home works entirely from local starter data. Keep Firebase
// optional so contributors can run and review that flow without production
// credentials; Firebase-backed library features remain unavailable until the
// usual VITE_FIREBASE_* values are supplied.
export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId,
);

const app = firebaseConfigured ? initializeApp(firebaseConfig) : null;
const siteKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
if (app && siteKey && import.meta.env.PROD) {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

export const db = app ? getFirestore(app) : null;
export const auth = app ? getAuth(app) : null;
export const googleProvider = app ? new GoogleAuthProvider() : null;

if (app) {
  void import('firebase/analytics').then(({ getAnalytics }) => getAnalytics(app));
}
