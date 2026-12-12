const ADMIN_ROLES = ["chair", "deputy_chair", "secretary", "administrative"];
const API_SCOPE = "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore";
let cachedGoogleToken = "";
let cachedGoogleTokenUntil = 0;

function json(data, status, origin) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "GET, POST, OPTIONS";
    headers["access-control-allow-headers"] = "Authorization, Content-Type";
    headers["access-control-max-age"] = "86400";
    headers["vary"] = "Origin";
  }
  return new Response(JSON.stringify(data), { status: status || 200, headers });
}

function field(doc, name) {
  const value = doc && doc.fields && doc.fields[name];
  if (!value) return undefined;
  if (Object.prototype.hasOwnProperty.call(value, "stringValue")) return value.stringValue;
  if (Object.prototype.hasOwnProperty.call(value, "booleanValue")) return value.booleanValue;
  if (Object.prototype.hasOwnProperty.call(value, "integerValue")) return Number(value.integerValue);
  if (Object.prototype.hasOwnProperty.call(value, "doubleValue")) return Number(value.doubleValue);
  return undefined;
}

function safeText(value, maxLength) {
  return String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function encodeJson(value) {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function pemToArrayBuffer(pem) {
  const clean = pem.replace(/-----BEGIN PRIVATE KEY-----/g, "").replace(/-----END PRIVATE KEY-----/g, "").replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function googleAccessToken(env) {
  if (cachedGoogleToken && Date.now() < cachedGoogleTokenUntil) return cachedGoogleToken;
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) throw new Error("В Cloudflare не задан секрет FIREBASE_SERVICE_ACCOUNT_JSON.");
  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (account.project_id !== env.FIREBASE_PROJECT_ID) throw new Error("Service account относится к другому Firebase-проекту.");
  if (!account.client_email || !account.private_key) throw new Error("В service account JSON отсутствуют client_email или private_key.");
  const now = Math.floor(Date.now() / 1000);
  const assertionHeader = encodeJson({ alg: "RS256", typ: "JWT" });
  const assertionClaims = encodeJson({
    iss: account.client_email,
    scope: API_SCOPE,
    aud: account.token_uri || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  });
  const unsigned = assertionHeader + "." + assertionClaims;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + toBase64Url(signature);
  const tokenResponse = await fetch(account.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: assertion
    })
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Google OAuth не выдал access token: " + JSON.stringify(tokenData).slice(0, 500));
  cachedGoogleToken = tokenData.access_token;
  cachedGoogleTokenUntil = Date.now() + Math.max(60, Number(tokenData.expires_in || 3600) - 120) * 1000;
  return cachedGoogleToken;
}

function docsBase(env) {
  return "https://firestore.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID + "/databases/(default)/documents";
}

function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

async function firestoreGet(env, accessToken, path) {
  const response = await fetch(docsBase(env) + "/" + encodePath(path), {
    headers: { authorization: "Bearer " + accessToken }
  });
  if (response.status === 404) return null;
  const data = await response.json();
  if (!response.ok) throw new Error("Firestore GET: " + JSON.stringify(data).slice(0, 500));
  return data;
}

async function firestoreList(env, accessToken, collectionPath, pageSize) {
  const docs = [];
  let pageToken = "";
  do {
    let url = docsBase(env) + "/" + encodePath(collectionPath) + "?pageSize=" + (pageSize || 100);
    if (pageToken) url += "&pageToken=" + encodeURIComponent(pageToken);
    const response = await fetch(url, { headers: { authorization: "Bearer " + accessToken } });
    const data = await response.json();
    if (!response.ok) throw new Error("Firestore LIST " + collectionPath + ": " + JSON.stringify(data).slice(0, 500));
    docs.push(...(data.documents || []));
    pageToken = data.nextPageToken || "";
    if (docs.length > 1000) throw new Error("Слишком много документов для одной рассылки; разделите аудиторию.");
  } while (pageToken);
  return docs;
}

async function identifyCaller(env, idToken) {
  const url = "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(env.FIREBASE_API_KEY);
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: idToken })
  });
  const data = await response.json();
  const user = data.users && data.users[0];
  if (!response.ok || !user || user.localId === undefined || user.disabled === true) {
    throw new Error("Не удалось подтвердить вход Firebase. Войдите в CRM повторно.");
  }
  return user.localId;
}

async function sendToDevice(env, accessToken, deviceToken, notification) {
  const message = {
    message: {
      token: deviceToken,
      data: {
        title: notification.title,
        body: notification.body,
        url: notification.url,
        tag: notification.tag
      },
      webpush: { headers: { Urgency: "high" } }
    }
  };
  const response = await fetch("https://fcm.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID + "/messages:send", {
    method: "POST",
    headers: {
      authorization: "Bearer " + accessToken,
      "content-type": "application/json; charset=utf-8"
    },
    body: JSON.stringify(message)
  });
  const data = await response.json();
  return { ok: response.ok, error: data.error && data.error.message ? data.error.message : "", status: response.status };
}

function nativeAppPageUrl(env, fullUrl) {
  try {
    const target = new URL(fullUrl);
    const base = new URL(String(env.SITE_BASE_URL || "https://ggwave.github.io/sovetstarost").replace(/\/+$/, "") + "/");
    if (target.origin === base.origin && target.pathname.startsWith(base.pathname)) {
      return target.pathname.slice(base.pathname.length) + target.search + target.hash;
    }
  } catch (_) {}
  return fullUrl;
}

async function sendToTopic(env, accessToken, userId, notification) {
  const message = {
    message: {
      topic: "user_" + userId,
      notification: { title: notification.title, body: notification.body },
      data: { title: notification.title, body: notification.body, url: nativeAppPageUrl(env, notification.url), tag: notification.tag },
      android: { priority: "HIGH" },
      webpush: { headers: { Urgency: "high" }, fcm_options: { link: notification.url } }
    }
  };
  const response = await fetch("https://fcm.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID + "/messages:send", {
    method: "POST",
    headers: { authorization: "Bearer " + accessToken, "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(message)
  });
  const data = await response.json();
  return { ok: response.ok, error: data.error && data.error.message ? data.error.message : "", status: response.status };
}

async function collectTokens(env, accessToken, userIds) {
  const result = [];
  for (let offset = 0; offset < userIds.length; offset += 12) {
    const group = userIds.slice(offset, offset + 12);
    const batches = await Promise.all(group.map(async uid => {
      const docs = await firestoreList(env, accessToken, "users/" + uid + "/pushTokens", 100);
      return docs.map(doc => ({
        uid: uid,
        tokenId: doc.name.split("/").pop(),
        token: field(doc, "token")
      })).filter(item => typeof item.token === "string" && item.token.length >= 20);
    }));
    for (const batch of batches) result.push(...batch);
    if (result.length > 500) throw new Error("Защита от массовой рассылки: найдено более 500 устройств.");
  }
  return result;
}

async function activeProfiles(env, accessToken) {
  const docs = await firestoreList(env, accessToken, "users", 1000);
  return docs.map(doc => ({
    uid: doc.name.split("/").pop(),
    active: field(doc, "active") === true,
    role: field(doc, "role") || "",
    sectorId: field(doc, "sectorId") || ""
  })).filter(item => item.active && item.uid);
}

async function buildNotification(env, accessToken, kind, recordId, actorUid, actorProfile) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(recordId)) throw new Error("Некорректный ID записи.");
  const allUsers = await activeProfiles(env, accessToken);
  let recipientIds = [];
  let title = "";
  let body = "";
  let page = "overview";
  let document = null;

  if (kind === "meeting_created") {
    if (!ADMIN_ROLES.includes(actorProfile.role)) throw new Error("Создавать рассылку о собрании может только административный состав.");
    document = await firestoreGet(env, accessToken, "meetings/" + recordId);
    if (!document || field(document, "createdBy") !== actorUid) throw new Error("Собрание не найдено или создано другим пользователем.");
    if (field(document, "published") !== true) return { skipped: "Собрание не опубликовано." };
    title = "Новое собрание Совета";
    body = safeText(field(document, "title"), 120);
    const dateTime = [field(document, "date"), field(document, "time")].filter(Boolean).join(" в ");
    if (dateTime) body += " · " + safeText(dateTime, 70);
    recipientIds = allUsers.map(user => user.uid);
    page = "meetings";
  } else if (kind === "poll_created") {
    if (!ADMIN_ROLES.includes(actorProfile.role)) throw new Error("Создавать рассылку о голосовании может только административный состав.");
    document = await firestoreGet(env, accessToken, "polls/" + recordId);
    if (!document || field(document, "createdBy") !== actorUid) throw new Error("Голосование не найдено или создано другим пользователем.");
    if (field(document, "published") !== true) return { skipped: "Голосование не опубликовано." };
    title = "Новое голосование";
    body = safeText(field(document, "title"), 160);
    recipientIds = allUsers.map(user => user.uid);
    page = "voting";
  } else if (kind === "task_assigned") {
    if (!ADMIN_ROLES.includes(actorProfile.role) && actorProfile.role !== "sector_lead") throw new Error("Нет права отправлять уведомления о поручениях.");
    document = await firestoreGet(env, accessToken, "tasks/" + recordId);
    if (!document || field(document, "createdBy") !== actorUid) throw new Error("Поручение не найдено или создано другим пользователем.");
    if (actorProfile.role === "sector_lead" && field(document, "sectorId") !== actorProfile.sectorId) throw new Error("Руководитель может назначать поручения только своему сектору.");
    const assigneeUid = field(document, "assigneeUid");
    if (!assigneeUid) return { skipped: "У поручения нет конкретного исполнителя." };
    title = "У вас новое поручение!";
    body = safeText(field(document, "title"), 160);
    const dueDate = field(document, "dueDate");
    if (dueDate) body += " · срок " + safeText(dueDate, 30);
    recipientIds = allUsers.filter(user => user.uid === assigneeUid && user.active).map(user => user.uid);
    page = "tasks";
  } else if (kind === "announcement_published") {
    const isInformationMember = actorProfile.sectorId === "information";
    if (!ADMIN_ROLES.includes(actorProfile.role) && !isInformationMember) throw new Error("Нет права публиковать объявления.");
    document = await firestoreGet(env, accessToken, "announcements/" + recordId);
    if (!document || field(document, "createdBy") !== actorUid) throw new Error("Объявление не найдено или создано другим пользователем.");
    if (field(document, "published") !== true) return { skipped: "Объявление не опубликовано." };
    const sectorId = field(document, "sectorId") || "information";
    if (!ADMIN_ROLES.includes(actorProfile.role) && sectorId !== actorProfile.sectorId) throw new Error("Нельзя отправить объявление для другого сектора.");
    title = "Новое объявление Совета";
    body = safeText(field(document, "title"), 160);
    recipientIds = allUsers.filter(user => sectorId === "information" || user.sectorId === sectorId).map(user => user.uid);
    page = "announcements";
  } else {
    throw new Error("Неизвестный тип уведомления.");
  }

  return {
    recipientIds: [...new Set(recipientIds)],
    notification: {
      title: title,
      body: body || "В CRM появилось новое событие.",
      url: env.SITE_BASE_URL + "/index.html?workspace=1",
      tag: "sovet-" + kind + "-" + recordId
    },
    page: page
  };
}

async function handleRequest(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowedOrigin = env.SITE_ORIGIN || "https://ggwave.github.io";
  if (origin && origin !== allowedOrigin) return json({ error: "Origin is not allowed." }, 403);
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": origin || allowedOrigin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-max-age": "86400",
        "vary": "Origin"
      }
    });
  }
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname.endsWith("/health")) {
    return json({ ok: true, service: "sovetstarost-push", project: env.FIREBASE_PROJECT_ID || "" }, 200, origin || allowedOrigin);
  }
  if (request.method !== "POST" || (!url.pathname.endsWith("/test") && !url.pathname.endsWith("/notify"))) {
    return json({ error: "Not found." }, 404, origin || allowedOrigin);
  }

  try {
    const authorization = request.headers.get("Authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return json({ error: "Нужна авторизация Firebase." }, 401, origin || allowedOrigin);
    if (!env.FIREBASE_API_KEY || !env.FIREBASE_PROJECT_ID || !env.SITE_BASE_URL) {
      return json({ error: "В Cloudflare не заданы обязательные переменные проекта." }, 500, origin || allowedOrigin);
    }
    const actorUid = await identifyCaller(env, match[1]);
    const accessToken = await googleAccessToken(env);
    const profileDoc = await firestoreGet(env, accessToken, "users/" + actorUid);
    if (!profileDoc || field(profileDoc, "active") !== true) return json({ error: "Профиль Совета не найден или отключён." }, 403, origin || allowedOrigin);
    const actorProfile = {
      role: field(profileDoc, "role") || "",
      sectorId: field(profileDoc, "sectorId") || ""
    };

    let notification;
    let recipientIds;
    if (url.pathname.endsWith("/test")) {
      notification = {
        title: "Проверка Push-уведомлений",
        body: "Нажмите, чтобы открыть отдельную страницу проверки уведомлений.",
        url: String(env.SITE_BASE_URL || "https://ggwave.github.io/sovetstarost").replace(/\/+$/, "") + "/notification.html?type=test&id=push",
        tag: "sovet-push-test-" + actorUid
      };
      recipientIds = [actorUid];
    } else {
      const body = await request.json();
      const result = await buildNotification(env, accessToken, safeText(body.kind, 40), safeText(body.recordId, 128), actorUid, actorProfile);
      if (result.skipped) return json({ ok: true, skipped: result.skipped, sent: 0 }, 200, origin || allowedOrigin);
      recipientIds = result.recipientIds;
      notification = result.notification;
    }

    const uniqueRecipients = [...new Set(recipientIds || [])].filter(Boolean);
    if (uniqueRecipients.length > 500) throw new Error("Защита от массовой рассылки: более 500 получателей.");
    const devices = await collectTokens(env, accessToken, uniqueRecipients);
    let webSent = 0;
    let nativeSent = 0;
    let failed = 0;
    const failureDetails = [];

    for (let offset = 0; offset < devices.length; offset += 10) {
      const group = devices.slice(offset, offset + 10);
      const results = await Promise.all(group.map(device => sendToDevice(env, accessToken, device.token, notification)));
      results.forEach(result => {
        if (result.ok) webSent++;
        else {
          failed++;
          if (failureDetails.length < 3) failureDetails.push({
            channel: "web",
            httpStatus: result.status,
            message: safeText(result.error || "FCM отклонил web push без описания ошибки.", 500)
          });
        }
      });
    }

    // Free HTML to APK subscribes its native installs to the FCM topic user_<Firebase UID>.
    for (let offset = 0; offset < uniqueRecipients.length; offset += 10) {
      const group = uniqueRecipients.slice(offset, offset + 10);
      const results = await Promise.all(group.map(uid => sendToTopic(env, accessToken, uid, notification)));
      results.forEach(result => {
        if (result.ok) nativeSent++;
        else {
          failed++;
          if (failureDetails.length < 3) failureDetails.push({
            channel: "android",
            httpStatus: result.status,
            message: safeText(result.error || "FCM отклонил нативный push без описания ошибки.", 500)
          });
        }
      });
    }

    return json({
      ok: failed === 0,
      sent: webSent + nativeSent,
      webSent: webSent,
      nativeSent: nativeSent,
      failed: failed,
      recipients: uniqueRecipients.length,
      devices: devices.length,
      message: "Web Push и нативные Android Push отправлены всем зарегистрированным получателям.",
      error: failed ? "Firebase Cloud Messaging отклонил " + failed + " отправок." + (failureDetails[0] ? " HTTP " + failureDetails[0].httpStatus + ": " + failureDetails[0].message : "") : undefined,
      failureDetails: failureDetails.length ? failureDetails : undefined
    }, failed ? 502 : 200, origin || allowedOrigin);
  } catch (error) {
    return json({ error: error && error.message ? error.message : "Ошибка отправки уведомления." }, 400, origin || "https://ggwave.github.io");
  }
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  }
};
