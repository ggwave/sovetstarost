/* Firebase Cloud Messaging service worker for GitHub Pages. */
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');
const firebaseConfig = {
  apiKey: "AIzaSyAKRxizCyVr634sdmB7mxRZudJpxD_EBsw",
  authDomain: "sovet-701c5.firebaseapp.com",
  projectId: "sovet-701c5",
  storageBucket: "sovet-701c5.firebasestorage.app",
  messagingSenderId: "770061016694",
  appId: "1:770061016694:web:280d5caa6db66bea2d0957"
};
firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage(payload => {
  // Notification payloads are displayed automatically by FCM in the background.
  // Data-only payloads are rendered here.
  if (payload.notification) return;
  const data = payload.data || {};
  const title = data.title || 'Совет обучающихся';
  const options = {
    body: data.body || 'В CRM появилось новое событие.',
    icon: './assets/emblem.png',
    badge: './assets/emblem.png',
    tag: data.tag || 'sovet-push',
    renotify: false,
    data: { url: data.url || './index.html?workspace=1' }
  };
  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './index.html?workspace=1', self.location.href).href;
  event.waitUntil((async () => {
    const clientsList = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  })());
});
