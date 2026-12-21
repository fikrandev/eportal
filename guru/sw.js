/**
 * Service Worker for Guru App PWA
 */
const CACHE_NAME = 'guru-app-v22';
const SHELL_ASSETS = [
    './',
    './assets/css/guru.css',
    './assets/js/guru.js'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(SHELL_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

async function putDeduped(request, response) {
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

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    if (url.pathname.includes('/api/') || url.searchParams.has('token')) return;

    // Never serve stale manifest or school/portal icons
    if (url.pathname.includes('manifest.php') || url.pathname.includes('/uploads/icons/')) {
        event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => caches.match(event.request)));
        return;
    }

    // Cache-first for immutable filemtime-versioned static assets
    if (url.origin === self.location.origin && url.searchParams.has('v') && !url.pathname.endsWith('.php')) {
        event.respondWith(
            caches.match(event.request).then(cached => {
                if (cached) return cached;
                return fetch(event.request).then(res => {
                    if (res && res.ok) {
                        const clone = res.clone();
                        putDeduped(event.request, clone);
                    }
                    return res;
                });
            })
        );
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then(response => {
                if (response && response.ok && url.origin === self.location.origin && !url.pathname.endsWith('.php')) {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                }
                return response;
            })
            .catch(() => caches.match(event.request).then(res => res || caches.match('./')))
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

    const title = String(data.title || 'Pengingat Absen Guru');
    const bodyText = String(data.body || 'Jangan lupa melakukan presensi hari ini.');
    const icon = resolvePushUrl(data.icon, '../assets/icons/icon-192.png');
    const badge = data.badge ? resolvePushUrl(data.badge, icon) : icon;
    const tag = String(data.tag || ('guru-push-' + Date.now()));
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
        } else if (rawUrl === './' || rawUrl === '.' || rawUrl === '') {
            resolvedUrl = self.registration.scope;
        } else {
            resolvedUrl = new URL('../' + rawUrl.replace(/^\.\//, ''), self.registration.scope).href;
        }
    } catch (e) {}

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            if (!hasCustomUrl) {
                for (const client of clientList) {
                    if ('focus' in client && client.url.indexOf('/guru') !== -1) {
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
                    const cfgRes = await fetch('../api/push.php?action=config&portal=guru', { cache: 'no-store' });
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
                await fetch('../api/push.php?action=subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        portal: 'guru',
                        old_endpoint: oldEndpoint,
                        subscription: newSub.toJSON()
                    })
                });
            } catch (e) {}
        })()
    );
});
