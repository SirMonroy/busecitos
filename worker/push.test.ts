import { afterEach, expect, it, vi } from 'vitest';
import { aBase64, cifrar, claveBuena, clavePublica, deBase64, enviar, firmar } from './push.ts';

const EC = { name: 'ECDH', namedCurve: 'P-256' };

it('cifra igual que el ejemplo de la norma (RFC 8291, apéndice A)', async () => {
  const publica = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
  const punto = deBase64(publica);
  const jwk = { kty: 'EC', crv: 'P-256', x: aBase64(punto.slice(1, 33)), y: aBase64(punto.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
  const claves = {
    publicKey: await crypto.subtle.importKey('raw', punto, EC, true, []),
    privateKey: await crypto.subtle.importKey('jwk', jwk, EC, true, ['deriveBits']),
  };
  const suscripcion = { endpoint: '', p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
  expect(aBase64(await cifrar('When I grow up, I want to be a watermelon', suscripcion, { claves, salt: deBase64('DGv6ra1nlYgDCS1FRnbzlw') }))).toBe(
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  );
});

it('la clave que crea la publicación sirve para firmar, y la firma se puede comprobar', async () => {
  const escrito = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  await import('./clave.ts');
  const vapid = String(escrito.mock.calls[0]![0]);
  escrito.mockRestore();
  const { cabecera, caduca } = await firmar(vapid, 'https://web.push.apple.com/abc', 1000.5);
  const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(cabecera)!;
  expect(k).toBe(clavePublica(vapid));
  const [cabeza, cuerpo, firma] = t!.split('.') as [string, string, string];
  expect(JSON.parse(Buffer.from(cuerpo, 'base64url').toString())).toEqual({ aud: 'https://web.push.apple.com', exp: caduca, sub: expect.stringMatching(/^https:/) });
  const clave = await crypto.subtle.importKey('raw', deBase64(k!), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, clave, deBase64(firma), new TextEncoder().encode(`${cabeza}.${cuerpo}`))).toBe(true);
});

afterEach(() => vi.unstubAllGlobals());

it.each([[201, 'bien'], [404, 'caducada'], [410, 'caducada'], [400, 'rechazada'], [403, 'rechazada'], [413, 'rechazada'], [408, 'fallo'], [429, 'fallo'], [500, 'fallo']] as const)('si el servidor responde %i: %s', async (status, resultado) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status })));
  const { publicKey } = (await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
  const p256dh = aBase64(new Uint8Array((await crypto.subtle.exportKey('raw', publicKey)) as ArrayBuffer));
  expect(await enviar({ endpoint: 'https://fcm.googleapis.com/x', p256dh, auth: aBase64(new Uint8Array(16)) }, { cabecera: '', caduca: 0 }, {}, 60)).toBe(resultado);
});

it('con una clave que no es un punto de la curva, ni se envía ni se vuelve a intentar', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const falsa = { endpoint: 'https://fcm.googleapis.com/x', p256dh: aBase64(new Uint8Array(65).fill(4)), auth: aBase64(new Uint8Array(16)) };
  expect(await claveBuena(falsa)).toBe(false);
  expect(await enviar(falsa, { cabecera: '', caduca: 0 }, {}, 60)).toBe('caducada');
  expect(fetch).not.toHaveBeenCalled();
});
