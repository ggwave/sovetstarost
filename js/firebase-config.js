/* Firebase web configuration for project sovet-701c5.
 * The web apiKey is public client configuration, not an admin credential.
 * Secure access with Firebase Authentication and Firestore Security Rules.
 */
window.SOVET_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAKRxizCyVr634sdmB7mxRZudJpxD_EBsw",
  authDomain: "sovet-701c5.firebaseapp.com",
  projectId: "sovet-701c5",
  storageBucket: "sovet-701c5.firebasestorage.app",
  messagingSenderId: "770061016694",
  appId: "1:770061016694:web:280d5caa6db66bea2d0957"
};
// Public Web Push key from Firebase Console → Project settings → Cloud Messaging → Web Push certificates.
// Keep the VAPID public key here; never put service-account private keys in frontend files.
window.SOVET_FIREBASE_VAPID_KEY = "BGhdarShkEXO2j7bWsOR3FOTWWWS0VJdw5EMoJ_gtEce7WnLWpCN8GCQNsxC5wVS8IZ2FlmxF6tvC6hBLCR1604";

// Set this after deploying cloudflare-worker. Example: https://sovetstarost-push.<subdomain>.workers.dev
window.SOVET_PUSH_WORKER_URL = "https://sovetstarost-push.grishalevin2012.workers.dev";
