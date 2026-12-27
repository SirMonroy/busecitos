import { expect, test } from '@playwright/test';
import { abrir } from './preparar.ts';

test.use({ serviceWorkers: 'allow', permissions: ['notifications'] });

// El navegador entrega el mensaje al service worker como si viniera del servidor de notificaciones.
test('una notificación sustituye a la anterior, y la última ya no lleva botón', async ({ page, context }) => {
  await abrir(page);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
  const cdp = await context.newCDPSession(page);
  const registrationId = await new Promise<string>((bien) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: [r] }) => r && bien(r.registrationId));
    void cdp.send('ServiceWorker.enable');
  });
  const mandar = (aviso: object) => cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(page.url()).origin, registrationId, data: JSON.stringify(aviso) });
  const hay = () =>
    page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title} | ${n.body} | ${n.silent} | ${(n as unknown as { actions: { title: string }[] }).actions.map((a) => a.title).join()}`));
  const aviso = { id: 'f'.repeat(64), titulo: 'Quedan 5 paradas', texto: 'Baja en Hórreo', suena: false, parar: 'Dejar de seguir' };
  await mandar(aviso);
  await expect.poll(hay).toEqual(['Quedan 5 paradas | Baja en Hórreo | true | Dejar de seguir']);
  await mandar({ ...aviso, titulo: 'Prepárate para bajar', suena: true });
  await expect.poll(hay).toEqual(['Prepárate para bajar | Baja en Hórreo | false | Dejar de seguir']);
  await mandar({ ...aviso, titulo: 'Has llegado', parar: '' });
  await expect.poll(hay).toEqual(['Has llegado | Baja en Hórreo | true | ']);
});
