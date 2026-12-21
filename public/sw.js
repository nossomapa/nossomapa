// Service worker mínimo: permite instalar o app e não guarda nada em cache (evita mostrar versões antigas).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
