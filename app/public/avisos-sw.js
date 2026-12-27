// Notificaciones del viaje que se sigue. Lo ejecuta el service worker (sw.js lo carga), así que funciona con la app
// cerrada y el móvil bloqueado. Los textos vienen ya escritos del servidor (worker/seguimiento.ts).
const ETIQUETA = 'viaje';

self.addEventListener('push', (e) => {
  if (e.data) e.waitUntil(ensenar(e.data.json()));
});

async function ensenar({ id, titulo, texto, suena, parar }) {
  const anteriores = await self.registration.getNotifications();
  await self.registration.showNotification(titulo, {
    body: texto,
    tag: ETIQUETA, // en Android sustituye a la anterior en vez de amontonarse
    renotify: suena,
    silent: !suena,
    icon: '/icono-192.png',
    badge: '/insignia-96.png',
    data: { id, viva: parar !== '' },
    actions: parar ? [{ action: 'parar', title: parar }] : [],
  });
  // Safari no hace caso de la etiqueta: se quitan a mano, después, para no quedarse nunca sin ninguna.
  if ((await self.registration.getNotifications()).length > 1) anteriores.forEach((n) => n.close());
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(e.action === 'parar' ? parar(e.notification.data.id) : abrir());
});

// Si se descarta, no vuelve a salir por cada parada: solo suenan los momentos importantes.
self.addEventListener('notificationclose', (e) => {
  const { id, viva } = e.notification.data ?? {};
  if (viva) e.waitUntil(fetch(`/api/viajes/${id}/silencio`, { method: 'POST' }).catch(() => {}));
});

const ventanas = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

async function parar(id) {
  await fetch(`/api/viajes/${id}`, { method: 'DELETE' }).catch(() => {});
  for (const v of await ventanas()) v.postMessage({ tipo: 'viaje-parado', id });
}

async function abrir() {
  const [abierta] = await ventanas();
  if (!abierta) return self.clients.openWindow('/#/viaje');
  abierta.postMessage({ tipo: 'ver-viaje' });
  return abierta.focus();
}
