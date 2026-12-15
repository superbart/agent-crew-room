/* 에이전트 크루 톡방 — Service Worker
 * 모든 경로는 self.registration.scope 기준 상대 경로라서
 * GitHub Pages 하위 경로(/agent-crew-room/)에서도 그대로 동작합니다.
 */
'use strict';

var CACHE_PREFIX = 'agent-crew-room-';
var CACHE_NAME = CACHE_PREFIX + 'v1.0.3';
var CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon.png'
];

function scopedUrl(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // 하나가 없어도 나머지는 캐시되도록 개별 처리
      return Promise.all(CORE_ASSETS.map(function (path) {
        var url = scopedUrl(path);
        return cache.add(new Request(url, { cache: 'reload' })).catch(function (err) {
          console.warn('[SW] 캐시 실패:', url, err && err.message);
        });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME) {
          return caches.delete(key);
        }
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', function (event) {
  var req = event.request;

  if (req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // 외부 API(OpenAI·Gemini·Anthropic·웹훅)는 캐시하지 않고 그대로 통과
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;

  // 화면 이동: 네트워크 우선, 실패하면 캐시된 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(scopedUrl('./index.html'), copy).catch(function () {});
          });
        }
        return res;
      }).catch(function () {
        return caches.match(scopedUrl('./index.html')).then(function (cached) {
          return cached || caches.match(scopedUrl('./')) || Response.error();
        });
      })
    );
    return;
  }

  // 스크립트·스타일은 네트워크 우선(새 버전이 바로 반영), 오프라인이면 캐시
  if (req.destination === 'script' || req.destination === 'style') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var fresh = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, fresh); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (cached) {
          return cached || Response.error();
        });
      })
    );
    return;
  }

  // 정적 자원: 캐시 우선, 뒤에서 갱신
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      if (cached) {
        fetch(req).then(function (res) {
          if (res && res.ok) {
            caches.open(CACHE_NAME).then(function (cache) { cache.put(req, res.clone()); }).catch(function () {});
          }
        }).catch(function () {});
        return cached;
      }
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return Response.error();
      });
    })
  );
});
