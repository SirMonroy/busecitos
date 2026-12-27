import { strFromU8, unzipSync } from 'fflate';
import { ARCHIVOS, type Gtfs } from './convertir.ts';

export function abrirGtfs(zip: Uint8Array): Gtfs {
  const necesarios: readonly string[] = ARCHIVOS;
  const contenido = unzipSync(zip, { filter: (a) => necesarios.includes(a.name) });
  const faltan = necesarios.filter((n) => !contenido[n]);
  if (faltan.length) throw new Error(`Faltan archivos en el GTFS: ${faltan.join(', ')}`);
  return Object.fromEntries(Object.entries(contenido).map(([n, datos]) => [n, strFromU8(datos)])) as Gtfs;
}
