/**
 * Service Worker for Guru App PWA
 */
const CACHE_NAME = 'guru-app-v10';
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

// Background Web Push handler (uses device default notification sound via silent: false)
self.addEventListener('push', (event) => {
    let data = {};
    if (event.data) {
        try {
            data = event.data.json();
        } catch (e) {
            data = { body: event.data.text() };
        }
    }

    const title = data.title || 'Pengingat Absen Guru';
    const icon = data.icon || '../assets/icons/icon-192.png';
    const badge = data.badge || icon;
    const tag = data.tag || ('guru-push-' + Date.now());
    const targetUrl = (data.data && data.data.url) ? data.data.url : (data.url || './');

    const hasCustomUrl = Boolean(data.hasCustomUrl || (data.data && data.data.hasCustomUrl));

    const options = {
        body: data.body || 'Jangan lupa melakukan presensi hari ini.',
        icon: icon,
        badge: badge,
        tag: tag,
        renotify: data.renotify !== undefined ? Boolean(data.renotify) : true,
        silent: false,
        vibrate: Array.isArray(data.vibrate) ? data.vibrate : [150, 80, 150],
        requireInteraction: Boolean(data.requireInteraction),
        data: Object.assign({}, data.data || {}, { url: targetUrl, hasCustomUrl: hasCustomUrl })
    };

    event.waitUntil(self.registration.showNotification(title, options));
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
                const appKey = event.oldSubscription && event.oldSubscription.options
                    ? event.oldSubscription.options.applicationServerKey
                    : null;
                if (!appKey) return;
                const newSub = await self.registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: appKey
                });
                await fetch('../api/push.php?action=subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ portal: 'guru', subscription: newSub.toJSON() })
                });
            } catch (e) {}
        })()
    );
});
