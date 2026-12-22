/* App shell first from cache, videos only when the user downloads them. Personal data never goes through here. */
const FILES = ["apple-touch-icon.png","assets/index-Bck-SvIa.css","assets/index-D5jU5amj.js","assets/manrope-latin-ext-wght-normal-C-cYlMBm.woff2","assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2","icon-192.png","icon-512.png","icon-maskable.png","index.html","manifest.webmanifest","sfondi/montagna-mac.jpg","sfondi/montagna-phone.jpg","videos.json"]
const SHELL = 'athlete-os-shell-cbc5d10868'
const VIDEOS = 'athlete-os-videos'
const WALLS = 'athlete-os-walls' // photos: a changed photo needs a new file name

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('athlete-os-shell-') && key !== SHELL) await caches.delete(key)
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting()
})

/** Safari asks for videos in pieces and refuses a plain 200 answer. */
async function slice(request, response) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
  if (!range) return response
  const blob = await response.blob()
  const start = range[1] ? Number(range[1]) : Math.max(0, blob.size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1
  if (start >= blob.size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } })
  return new Response(blob.slice(start, end + 1, 'video/mp4'), {
    status: 206,
    headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${blob.size}`, 'Accept-Ranges': 'bytes' },
  })
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.includes('/videos/')) {
    if (request.cache === 'no-store') return // explicit download
    event.respondWith(caches.open(VIDEOS).then((c) => c.match(url.href)).then((hit) => (hit ? slice(request, hit) : fetch(request))))
    return
  }
  if (url.pathname.includes('/sfondi/')) {
    event.respondWith((async () => {
      const hit = await caches.match(request)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) {
        const copy = response.clone()
        event.waitUntil(caches.open(WALLS).then((c) => c.put(request, copy)).catch(() => {}))
      }
      return response
    })())
    return
  }
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(SHELL).then((c) => c.match('index.html')).then((hit) => hit ?? fetch(request)))
    return
  }
  event.respondWith(caches.open(SHELL).then((c) => c.match(request, { ignoreSearch: true })).then((hit) => hit ?? fetch(request)))
})
