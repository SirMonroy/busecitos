// Crea la clave de las notificaciones y la escribe por la salida: "node worker/clave.ts". Se guarda como secreto de
// Cloudflare y no se cambia: con otra, los móviles suscritos dejarían de recibir avisos.
const { publicKey, privateKey } = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
const publica = Buffer.from((await crypto.subtle.exportKey('raw', publicKey)) as ArrayBuffer).toString('base64url');
const { d } = (await crypto.subtle.exportKey('jwk', privateKey)) as JsonWebKey;
process.stdout.write(`${publica}.${d}`);

export {};
