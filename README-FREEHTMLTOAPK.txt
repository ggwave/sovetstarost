КОМПЛЕКТ САЙТА СОВЕТА ОБУЧАЮЩИХСЯ ДЛЯ FREE HTML TO APK

Архив содержит index.html в корне, HTML-страницы сайта и CRM, папки css,
js и assets, manifest.webmanifest и firebase-messaging-sw.js.

СБОРКА APK
1. Откройте https://freehtmltoapk.com/zip-to-apk
2. Загрузите ZIP sovetstarost-freehtmltoapk.zip.
3. Название: Совет обучающихся.
4. Иконка: assets/emblem.png.
5. Разрешение Notifications включите в разделе Permissions.
6. В разделе Notifications включите Push и загрузите google-services.json
   для Android-пакета, который показывает сам конструктор.
7. Создайте APK и установите его.

КАК РАБОТАЕТ НАТИВНЫЙ PUSH
После входа участника в CRM приложение вызывает FreeApp.push.login(Firebase UID).
Это привязывает APK на телефоне к персональной теме user_<UID> в FCM.
Cloudflare Worker отправляет уведомления по этой теме для Android и отдельно
по сохранённым FCM-токенам для браузерных устройств.

Нажатие на уведомление открывает notification.html с типом и ID записи:
поручение, собрание, голосование или объявление. Страница загружает подробности
из Firestore после авторизации. Если вход не выполнен, сначала предложит войти.

ВАЖНО
Для личного кабинета нужны интернет, Firebase Authentication и Firestore.
Нативные уведомления APK требуют включённого Push в конструкторе, подходящего
google-services.json, разрешения Android на уведомления и входа участника
в CRM на этом устройстве.

После изменения cloudflare-worker/src/index.js скопируйте его целиком в
Cloudflare Worker и нажмите Deploy. GitHub не обновляет уже развёрнутый Worker
автоматически.

В архив не включены секреты Cloudflare или Firebase Service Account.
