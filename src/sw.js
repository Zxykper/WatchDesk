// Lightweight network-first Service Worker for WatchDesk standalone Web App (PWA).
// Never caches /api/* market data, SSE live streams, or non-GET requests.
const SHELL_CACHE = 'watchdesk-shell-v1'
const SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png'
]

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // Network-first for HTML/JS/CSS/icons: always prefer fresh code, fall back to cache if offline.
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === 'basic' && /\.(?:css|js|png|svg|webmanifest)$/i.test(url.pathname)) {
          const copy = res.clone()
          caches.open(SHELL_CACHE).then(cache => cache.put(req, copy)).catch(() => {})
        }
        return res
      })
      .catch(() => caches.match(req))
  )
})
