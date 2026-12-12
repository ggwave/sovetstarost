# Сервер Push-уведомлений Совета

Worker отправляет настоящие удалённые Web Push через Firebase Cloud Messaging HTTP v1. Firebase Functions и тариф Blaze для этого Worker не используются.

## Что делает сервер

- Проверяет Firebase ID token отправителя через Firebase Authentication.
- Получает роль и статус участника из Firestore.
- Не принимает произвольные тексты и списки получателей от браузера: Worker сам читает запись из Firestore и проверяет автора, публикацию и права.
- Отправляет сообщения через FCM HTTP v1.
- Тестовый маршрут `/test` отправляет уведомление только на устройства текущего пользователя.
- Маршрут `/notify` поддерживает опубликованные собрания, опубликованные голосования, опубликованные объявления и поручения с назначенным исполнителем.
- Использует существующие токены из `users/{uid}/pushTokens/{tokenId}`.

## Настройка Firebase / Google Cloud

1. Открой https://console.cloud.google.com/ → выбери проект `sovet-701c5` → **IAM & Admin → Service Accounts**.
2. Создай отдельный service account, например `sovet-push-sender`.
3. Назначь ему две роли на проект:
   - **Firebase Cloud Messaging API Admin** (`roles/firebasecloudmessaging.admin`) — право отправлять FCM-сообщения.
   - **Cloud Datastore Viewer** (`roles/datastore.viewer`) — только чтение профилей и FCM-токенов из Firestore.
4. На странице этого service account открой **Keys → Add key → Create new key → JSON**. Сохрани загруженный файл в надёжном месте. Не отправляй его в чат и не загружай в GitHub.
5. Убедись, что включён Firebase Cloud Messaging API (HTTP v1) и доступен Firestore API.

## Развёртывание через Cloudflare Dashboard

1. Открой https://dash.cloudflare.com/ → **Workers & Pages** → **Create** → **Create Worker**.
2. Назови Worker `sovetstarost-push` и создай его.
3. Открой **Edit code** и замени шаблон содержимым файла `cloudflare-worker/src/index.js` из этого репозитория. Нажми **Deploy**.
4. В Worker открой **Settings → Variables and Secrets** и добавь обычные переменные:
   - `FIREBASE_PROJECT_ID` = `sovet-701c5`
   - `FIREBASE_API_KEY` = публичный API key из `js/firebase-config.js`
   - `SITE_ORIGIN` = `https://ggwave.github.io`
   - `SITE_BASE_URL` = `https://ggwave.github.io/sovetstarost`
5. Там же добавь переменную типа **Secret**:
   - имя: `FIREBASE_SERVICE_ACCOUNT_JSON`
   - значение: всё содержимое JSON-ключа service account целиком.
6. Сохрани изменения и выполни Deploy. Cloudflare выдаст URL вида `https://sovetstarost-push.<твой-субдомен>.workers.dev`.

## Подключить Worker к сайту

В файле `js/firebase-config.js` найди:

```js
window.SOVET_PUSH_WORKER_URL = "";
```

Вставь URL своего Worker без завершающего слэша, например:

```js
window.SOVET_PUSH_WORKER_URL = "https://sovetstarost-push.example.workers.dev";
```

Сохрани файл в GitHub. После публикации Pages обнови CRM.

## Проверка

1. Открой в браузере URL Worker с `/health`. Должен вернуться JSON с `ok: true`.
2. Войди в CRM на устройстве, включи Push-уведомления и проверь тестовую доставку.
3. Уведомление должно прийти именно через FCM, а не через локальный вызов `showNotification`.
4. Создай опубликованное собрание или голосование. Пользователи с активным профилем и зарегистрированными устройствами должны получить Push.

## Безопасность

- Никогда не помещай JSON-ключ service account в `js/firebase-config.js`, HTML, GitHub или сообщения.
- Firebase API key является публичной настройкой Web SDK; service account JSON — секрет.
- Worker разрешает запросы только с origin `https://ggwave.github.io`, требует Firebase ID token и проверяет права пользователя и запись Firestore.
- Список получателей вычисляется сервером. Клиент не может указать произвольные UID.
- Worker использует read-only роль для Firestore; он не изменяет коллекции базы данных.


**Важно при обновлении кода:** GitHub сам по себе не обновляет уже развёрнутый Worker. После изменений в `cloudflare-worker/src/index.js` снова открой Worker → Edit code, вставь полный актуальный файл из GitHub и нажми Deploy. Последняя версия дополнительно возвращает диагностический текст FCM при отклонении отправки.
