// service worker for the app
// always grabs the newest files, only uses the saved copy if you're offline

const CACHE = 'pcmt-talent'
const FILES = ['/', '/index.html', '/style.css', '/app.js', '/facts.js', '/highlights.js', '/teams-data.js', '/assets/pcmt.png', '/assets/icon-192.png']

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', e => {
  let url = new URL(e.request.url)
  // leave other sites (fantasy site, supabase) and version.json alone
  if (e.request.method != 'GET' || url.origin != location.origin || url.pathname == '/version.json') return
  e.respondWith(
    fetch(e.request, { cache: 'no-store' })
      .then(res => {
        if (res.ok) {
          let copy = res.clone()
          caches.open(CACHE).then(c => c.put(e.request, copy))
        }
        return res
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('/index.html')))
  )
})
