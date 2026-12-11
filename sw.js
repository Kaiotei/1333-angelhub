/* Hub - offline shell for the installed app (Android, desktop).
   Same-folder files are served from the cache and refreshed in the background.
   Weather, prices and other outside requests always go to the network, never the cache.
   Bump CACHE whenever a file below changes. */
var CACHE = 'hub-v2';
var SHELL = [
  './', 'index.html', 'hub.css?v=1', 'config.defaults.js?v=1', 'setup.js?v=2', 'moon-calc.js?v=1',
  'hub.js?v=1', 'widgets.js?v=1', 'vendor/gridstack-all.js', 'vendor/gridstack.min.css',
  'manifest.json', 'icon-192.png', 'icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('hub-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res.ok) c.put(req, res.clone());
        return res;
      });
      return hit ? (net.catch(function () {}), hit) : net;
    });
  }));
});
