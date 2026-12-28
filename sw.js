// 앱 파일을 폰에 저장해 헬스장에서 인터넷이 끊겨도 실행되게 한다.
// 앱 파일을 수정해 다시 올릴 때는 VERSION을 바꿔야 폰에 반영된다.
const VERSION = 'sak-5';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'css/app.css', 'js/app.js', 'js/data.js', 'js/plans.js', 'js/logic.js', 'js/store.js', 'js/native.js',
  'js/ui/common.js', 'js/ui/home.js', 'js/ui/workout.js', 'js/ui/program.js', 'js/ui/records.js', 'js/ui/body.js', 'js/ui/phase.js', 'js/ui/settings.js'];

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('sak-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
