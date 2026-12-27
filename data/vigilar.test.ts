import { expect, it } from 'vitest';
import { revisar } from './vigilar.ts';

const HOY = '20261227';
const bien: Record<string, () => Response> = {
  '/': () => new Response('<script type="module" src="/assets/index-abc.js"></script><link rel="stylesheet" href="/assets/index-abc.css">'),
  '/assets/index-abc.js': () => new Response('1'),
  '/assets/index-abc.css': () => new Response('1'),
  '/datos/meta.json': () => Response.json({ hasta: '20271231' }),
  '/api/viajes/clave': () => Response.json({ clave: 'x' }),
  '/api/llegadas/000641': () => Response.json({ edad: 5, llegadas: [] }),
  '/api/buses': () => Response.json({ buses: [] }),
};
const app = (cambios: Record<string, () => Response> = {}) => async (ruta: string) => {
  const r = { ...bien, ...cambios }[ruta]?.();
  if (!r) throw new Error('responde 404');
  return r;
};
const mal = () => {
  throw new Error('responde 502');
};

it('todo bien, también de noche y sin buses', async () => {
  expect(await revisar(app(), HOY, true)).toEqual([]);
});

it('cuenta todo lo que falla, no solo lo primero', async () => {
  expect(await revisar(app({ '/': mal, '/api/buses': mal }), HOY, true)).toEqual(['Portada: responde 502', 'Buses: responde 502']);
});

it('una portada que pide archivos que ya no están', async () => {
  expect(await revisar(app({ '/assets/index-abc.css': mal }), HOY, true)).toEqual(['Portada: responde 502']);
});

it('avisa dos semanas antes de que se acabe el horario, y si el directo se ha quedado parado', async () => {
  expect(await revisar(app(), '20271220', false)).toEqual(['Horario: se acaba el 20271231']);
  expect(await revisar(app({ '/api/llegadas/000641': () => Response.json({ edad: 900, llegadas: [] }) }), HOY, true)).toEqual(['Llegadas: los datos en directo son de hace 900 s']);
});

it('al publicar no mira el directo, que depende de otros', async () => {
  expect(await revisar(app({ '/api/llegadas/000641': mal, '/api/buses': mal }), HOY, false)).toEqual([]);
});
