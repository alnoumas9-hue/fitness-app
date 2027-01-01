/* Offline cache: app, 3D model and pictures are stored on first visit. Bump V on every release. */
const V = 'fiveday-4';
const IDS = 'bench incline fly pushdown ohext pulldown row cablerow curl hammer squat legpress legext legcurl calf ohp lateral facepull crunch legraise rdl hipthrust pullup dbpress seatedcalf march armcirc pullapart wallpush hinge bwsquat legswing lunge catcow doorway tristretch crossbody backclasp child quadstretch hamfold calfstretch hipflex cobra glutestretch'.split(' ');
const FILES = ['./', 'index.html', 'app.css', 'manifest.json', 'js/data1.js', 'js/data2.js', 'js/data3.js', 'js/app.js', 'js/engine.js', 'js/motions.js', 'assets/three.min.js', 'assets/body.js', 'assets/icon.png',
  ...IDS.map(i => `assets/thumbs/${i}.jpg`), ...['bench', 'pulldown', 'squat', 'ohp', 'rdl'].map(i => `assets/thumbs/${i}-hero.jpg`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET') return; e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(h => h || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }))); });
