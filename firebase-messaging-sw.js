/* Firebase Cloud Messaging service worker for GitHub Pages. */
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');
importScripts('./js/firebase-config.js');

firebase.initializeApp(self.SOVET_FIREBASE_CONFIG);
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
