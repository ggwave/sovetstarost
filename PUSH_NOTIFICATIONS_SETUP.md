# Web Push для CRM Совета обучающихся

## Что реализовано

- Регистрация устройств через Firebase Cloud Messaging (FCM).
- Токены хранятся в `users/{uid}/pushTokens/{tokenId}`.
- Service Worker показывает фоновые уведомления и открывает CRM при нажатии.
- Cloudflare Worker отправляет настоящие удалённые Push через FCM HTTP v1 без Firebase Cloud Functions и без тарифа Blaze.
- CRM автоматически вызывает отправитель при создании:
  - опубликованного собрания — всем активным участникам Совета с подключёнными устройствами;
  - опубликованного голосования — всем активным участникам Совета с подключёнными устройствами;
  - опубликованного объявления — всем участникам для сектора «Информационный» или соответствующему сектору;
  - поручения с назначенным исполнителем — только назначенному исполнителю.
- В разделе CRM «Уведомления» кнопка теста переключается на удалённую проверку FCM после настройки Worker. До этого она показывает только локальное уведомление.

## 1. Firebase

Публичный VAPID-ключ уже записан в `js/firebase-config.js`.

1. Открой https://console.cloud.google.com/ → выбери проект `sovet-701c5` → **IAM & Admin → Service Accounts**.
2. Создай отдельный service account, например `sovet-push-sender`.
3. Назначь ему роли на проект:
   - **Firebase Cloud Messaging API Admin** (`roles/firebasecloudmessaging.admin`) — отправка FCM-сообщений.
   - **Cloud Datastore Viewer** (`roles/datastore.viewer`) — только чтение профилей и FCM-токенов из Firestore.
4. На странице этого service account открой **Keys → Add key → Create new key → JSON**. Сохрани загруженный файл в надёжном месте. **Не отправляй JSON-ключ в чат и не загружай его в GitHub.**
5. Убедись, что включён Firebase Cloud Messaging API (HTTP v1) и доступен Firestore API.

## 2. Развернуть Cloudflare Worker

Подробная инструкция и исходный код: [cloudflare-worker/README.md](cloudflare-worker/README.md).

1. Открой https://dash.cloudflare.com/ → Workers & Pages → Create → Create Worker.
2. Назови Worker `sovetstarost-push`.
3. В редактор Worker вставь весь код из [cloudflare-worker/src/index.js](cloudflare-worker/src/index.js) и нажми Deploy.
4. В Settings → Variables and Secrets добавь обычные переменные:
   - `FIREBASE_PROJECT_ID` = `sovet-701c5`
   - `FIREBASE_API_KEY` = публичный API key из `js/firebase-config.js`
   - `SITE_ORIGIN` = `https://ggwave.github.io`
   - `SITE_BASE_URL` = `https://ggwave.github.io/sovetstarost`
5. Добавь переменную типа **Secret**:
   - имя `FIREBASE_SERVICE_ACCOUNT_JSON`;
   - значение — всё содержимое JSON-ключа service account целиком.
6. Сохрани изменения и снова выполни Deploy. Cloudflare выдаст URL вида `https://sovetstarost-push.<твой-субдомен>.workers.dev`.

## 3. Подключить URL Worker к сайту

В файле `js/firebase-config.js` найди строку:

```js
window.SOVET_PUSH_WORKER_URL = "";
```

Впиши туда URL своего Worker без завершающего слэша:

```js
window.SOVET_PUSH_WORKER_URL = "https://sovetstarost-push.<твой-субдомен>.workers.dev";
```

Сохрани файл в GitHub и дождись публикации GitHub Pages.

## 4. Проверка

1. Открой `<URL-Worker>/health`. Ответ должен содержать `"ok": true`.
2. Войди в CRM на Xiaomi 14T, открой «Уведомления» и нажми «Проверить удалённую доставку».
3. Тест должен прийти через FCM и в CRM показать количество отправленных устройств.
4. Создай опубликованное собрание или голосование. Push должен прийти на все активные зарегистрированные устройства Совета.
5. Создай поручение с выбранным исполнителем. Push должен прийти только исполнителю.

## Безопасность

- JSON-ключ service account хранится только в Cloudflare Secret и никогда не попадает в браузер или GitHub.
- Worker проверяет Firebase ID token, активный профиль, роль отправителя, автора записи и признак публикации.
- Браузер передаёт только тип события и ID записи. Произвольный текст и список получателей клиент передать не может.
- Worker сам выбирает аудиторию и читает токены Firestore.
- Service account имеет отдельные роли для отправки FCM и read-only доступа к Firestore.
- Firestore Rules менять для этого Worker не требуется: сервер использует отдельную IAM-авторизацию.


**Важно:** когда код `cloudflare-worker/src/index.js` обновлён в GitHub, уже созданный Worker автоматически не меняется. Открой Cloudflare → Worker → Edit code, вставь актуальную полную версию файла из GitHub и нажми Deploy. После этого повтори удалённый тест. В актуальной версии при сбое будет показана конкретная ошибка FCM (HTTP-код и сообщение), а не только общий текст.
