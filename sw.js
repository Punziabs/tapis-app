// ── Service Worker TapisPro ────────────────────────────────────
// Stratégie : Cache First — l'app fonctionne 100% offline après
// la première visite. Met à jour le cache en arrière-plan.

const CACHE_NAME = 'tapispro-v1';

// Fichiers à mettre en cache au moment de l'installation
const FICHIERS_A_CACHER = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  'https://cdn.tailwindcss.com'
];

// ── Installation : mise en cache initiale ──────────────────────
self.addEventListener('install', function(event) {
  console.log('[SW] Installation du service worker');
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      console.log('[SW] Mise en cache des fichiers statiques');
      // On essaie chaque fichier individuellement pour éviter
      // qu'un échec (ex: icône manquante) bloque toute l'installation
      return Promise.allSettled(
        FICHIERS_A_CACHER.map(url => cache.add(url).catch(() => {
          console.warn('[SW] Impossible de cacher :', url);
        }))
      );
    })
  );
  // Prend le contrôle immédiatement sans attendre le rechargement
  self.skipWaiting();
});

// ── Activation : suppression des anciens caches ────────────────
self.addEventListener('activate', function(event) {
  console.log('[SW] Activation, nettoyage des anciens caches');
  event.waitUntil(
    caches.keys().then(function(noms) {
      return Promise.all(
        noms
          .filter(nom => nom !== CACHE_NAME)
          .map(nom => {
            console.log('[SW] Suppression ancien cache :', nom);
            return caches.delete(nom);
          })
      );
    })
  );
  self.clients.claim();
});

// ── Fetch : Cache First avec fallback réseau ───────────────────
self.addEventListener('fetch', function(event) {
  // On ne gère que les requêtes GET
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(function(reponseCache) {
      if (reponseCache) {
        // Trouvé dans le cache — on le sert et on rafraîchit en arrière-plan
        rafraichirCache(event.request);
        return reponseCache;
      }
      // Pas en cache — on va chercher sur le réseau et on met en cache
      return fetch(event.request).then(function(reponseReseau) {
        if (!reponseReseau || reponseReseau.status !== 200) {
          return reponseReseau;
        }
        const reponseAMettreCote = reponseReseau.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(event.request, reponseAMettreCote);
        });
        return reponseReseau;
      }).catch(function() {
        // Hors ligne et pas en cache : page de secours minimaliste
        if (event.request.destination === 'document') {
          return caches.match('/index.html');
        }
      });
    })
  );
});

// Rafraîchit silencieusement le cache en arrière-plan
function rafraichirCache(requete) {
  fetch(requete).then(function(reponse) {
    if (reponse && reponse.status === 200) {
      caches.open(CACHE_NAME).then(function(cache) {
        cache.put(requete, reponse);
      });
    }
  }).catch(() => {}); // silencieux si hors ligne
}
