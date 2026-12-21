const CACHE_NAME = 'eportal-v1.4.1';
const ASSETS_TO_CACHE = [
    'assets/css/app.css',
    'assets/css/login.css',
    'assets/css/dashboard.css',
    'assets/js/core-utils.js',
    'assets/js/app.js',
    'assets/js/auth.js',
    'assets/js/dashboard.js',
    'assets/js/modal.js',
    'assets/js/pwa.js',
    'assets/vendor/jquery-3.7.1.min.js'
];

// Install
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE)).then(() => self.skipWaiting())
    );
});

// Activate — evict legacy caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => Promise.all(
            cacheNames.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))
        )).then(() => self.clients.claim())
    );
});

// Evict stale cached copies sharing the same pathname when storing a newly versioned static asset
async function putVersionedAsset(request, response) {
    const cache = await caches.open(CACHE_NAME);
    const reqUrl = new URL(request.url);
    const keys = await cache.keys();
    for (const k of keys) {
        const kUrl = new URL(k.url);
        if (kUrl.origin === reqUrl.origin && kUrl.pathname === reqUrl.pathname && k.url !== request.url) {
            await cache.delete(k);
        }
    }
    await cache.put(request, response);
}

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);
    const isSameOrigin = url.origin === self.location.origin;

    // Never cache URLs containing auth tokens
    if (url.searchParams.has('token')) {
        return;
    }

    // Dynamic manifest & uploaded school/module icons: never serve stale cached icon/logo
    if (url.pathname.includes('manifest.php') || url.pathname.includes('/uploads/icons/') || url.pathname.includes('/uploads/modules/')) {
        event.respondWith(
            fetch(event.request, { cache: 'no-store' }).catch(() => caches.match(event.request))
        );
        return;
    }

    // API and PHP documents: always network first (no stale HTML caching for auth/session safety)
    if (url.pathname.includes('/api/') || event.request.mode === 'navigate' || url.pathname.endsWith('.php')) {
        event.respondWith(
            fetch(event.request, { cache: 'no-store' }).catch(() => {
                if (url.pathname.includes('/api/')) {
                    return new Response(JSON.stringify({
                        success: false,
                        message: 'Anda sedang offline.'
                    }), {
                        status: 503,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
                return caches.match(event.request).then((res) => res || caches.match('./'));
            })
        );
        return;
    }

    // Versioned static assets (immutable per filemtime ?v=...): cache first, prune stale versions
    if (isSameOrigin && url.searchParams.has('v')) {
        event.respondWith(
            caches.match(event.request).then((cached) => {
                if (cached) return cached;
                return fetch(event.request).then((fetchRes) => {
                    if (fetchRes && fetchRes.status === 200) {
                        const clone = fetchRes.clone();
                        putVersionedAsset(event.request, clone);
                    }
                    return fetchRes;
                });
            })
        );
        return;
    }

    // Unversioned JS/CSS/module assets: network first so updates apply immediately without Ctrl+Shift+R
    if (isSameOrigin && (url.pathname.includes('/modules/') || url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))) {
        event.respondWith(
            fetch(event.request, { cache: 'no-cache' }).then((response) => {
                if (response && response.status === 200) {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                }
                return response;
            }).catch(() => caches.match(event.request))
        );
        return;
    }

    // Other static assets: cache first
    event.respondWith(
        caches.match(event.request).then((response) => {
            return response || fetch(event.request).then((fetchResponse) => {
                if (fetchResponse && fetchResponse.status === 200 && url.protocol.startsWith('http')) {
                    const clone = fetchResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                }
                return fetchResponse;
            });
        }).catch(() => {
            if (event.request.destination === 'document') {
                return caches.match('./');
            }
        })
    );
});

function resolvePushUrl(raw, fallback) {
    try {
        if (!raw) return fallback ? new URL(fallback, self.registration.scope).href : self.registration.scope;
        if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) {
            return new URL(raw, self.location.origin).href;
        }
        return new URL(raw, self.registration.scope).href;
    } catch (e) {
        return self.registration.scope;
    }
}

function urlBase64ToUint8ArraySw(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const out = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        out[i] = rawData.charCodeAt(i);
    }
    return out;
}

// Background Web Push handler (uses device default notification sound via silent: false)
self.addEventListener('push', (event) => {
    let data = {};
    if (event.data) {
        try {
            data = event.data.json();
        } catch (e) {
            try {
                data = { body: event.data.text() };
            } catch (e2) {
                data = {};
            }
        }
    }

    const title = String(data.title || 'Pengingat Absen - Portal Digital');
    const bodyText = String(data.body || 'Jangan lupa melakukan presensi sesuai jadwal hari ini.');
    const icon = resolvePushUrl(data.icon, './assets/icons/icon-192.png');
    const badge = data.badge ? resolvePushUrl(data.badge, icon) : icon;
    const tag = String(data.tag || ('eportal-push-' + Date.now()));
    const targetUrl = (data.data && data.data.url) ? data.data.url : (data.url || './');
    const hasCustomUrl = Boolean(data.hasCustomUrl || (data.data && data.data.hasCustomUrl));

    const options = {
        body: bodyText,
        icon: icon,
        badge: badge,
        tag: tag,
        renotify: data.renotify !== undefined ? Boolean(data.renotify) : true,
        silent: false,
        vibrate: Array.isArray(data.vibrate) ? data.vibrate : [150, 80, 150],
        requireInteraction: Boolean(data.requireInteraction),
        data: Object.assign({}, data.data || {}, { url: targetUrl, hasCustomUrl: hasCustomUrl })
    };

    const showPromise = self.registration.showNotification(title, options).catch(() => {
        return self.registration.showNotification(title, { body: bodyText, tag: tag });
    });

    const notifyClientsPromise = clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
        list.forEach((client) => {
            try {
                client.postMessage({ type: 'EPORTAL_PUSH_RECEIVED', payload: data });
            } catch (e) {}
        });
    }).catch(() => {});

    event.waitUntil(Promise.all([showPromise, notifyClientsPromise]));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const rawUrl = (event.notification.data && event.notification.data.url) || './';
    const hasCustomUrl = Boolean(event.notification.data && event.notification.data.hasCustomUrl);
    let resolvedUrl = rawUrl;
    try {
        if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('/')) {
            resolvedUrl = new URL(rawUrl, self.location.origin).href;
        } else {
            resolvedUrl = new URL(rawUrl, self.registration.scope).href;
        }
    } catch (e) {}

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            if (!hasCustomUrl) {
                for (const client of clientList) {
                    if ('focus' in client && client.url.indexOf(self.location.origin) === 0) {
                        return client.focus();
                    }
                }
            } else {
                for (const client of clientList) {
                    if ('navigate' in client && resolvedUrl.indexOf(self.location.origin) === 0) {
                        return client.navigate(resolvedUrl).then(() => client.focus()).catch(() => clients.openWindow(resolvedUrl));
                    }
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(resolvedUrl);
            }
        })
    );
});

self.addEventListener('pushsubscriptionchange', (event) => {
    event.waitUntil(
        (async () => {
            try {
                const oldEndpoint = (event.oldSubscription && event.oldSubscription.endpoint)
                    ? event.oldSubscription.endpoint
                    : '';
                let appKey = event.oldSubscription && event.oldSubscription.options
                    ? event.oldSubscription.options.applicationServerKey
                    : null;
                if (!appKey) {
                    const cfgRes = await fetch('./api/push.php?action=config&portal=eportal', { cache: 'no-store' });
                    const cfgJson = await cfgRes.json();
                    if (cfgJson && cfgJson.success && cfgJson.data && cfgJson.data.public_key) {
                        appKey = urlBase64ToUint8ArraySw(cfgJson.data.public_key);
                    }
                }
                if (!appKey) return;
                const newSub = (event.newSubscription && event.newSubscription.endpoint)
                    ? event.newSubscription
                    : await self.registration.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: appKey
                    });
                await fetch('./api/push.php?action=subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        portal: 'eportal',
                        old_endpoint: oldEndpoint,
                        subscription: newSub.toJSON()
                    })
                });
            } catch (e) {}
        })()
    );
});
