// Mira la app publicada como lo haría un móvil. Si algo no responde, falla y GitHub avisa por correo.
// Uso: node data/vigilar.ts [--sin-directo]
import { setTimeout as esperar } from 'node:timers/promises';
import { APP, USER_AGENT } from '../config.ts';
import { enMadrid, sumarDias } from '../core/fechas.ts';
import type { Meta } from '../core/tipos.ts';

const INTENTOS = 3;
const ENTRE_INTENTOS = 60_000; // justo después de publicar, Cloudflare tarda un poco en cambiarlo todo
const PARADA = '000641';
const DIAS_DE_MARGEN = 14;
const DIRECTO_VIEJO = 300; // segundos

type Pedir = (ruta: string) => Promise<Response>;

async function pedirALaApp(ruta: string): Promise<Response> {
  const r = await fetch(APP + ruta, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`responde ${r.status}`);
  return r;
}

async function portada(pedir: Pedir): Promise<void> {
  const html = await (await pedir('/')).text();
  const archivos = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]!);
  if (!archivos.length) throw new Error('no es la portada de Busecitos');
  for (const a of archivos) await (await pedir(a)).body?.cancel();
}

async function horario(pedir: Pedir, hoy: string): Promise<void> {
  const { hasta } = (await (await pedir('/datos/meta.json')).json()) as Meta;
  if (hasta < sumarDias(hoy, DIAS_DE_MARGEN)) throw new Error(`se acaba el ${hasta}`);
}

async function llegadas(pedir: Pedir): Promise<void> {
  const { edad, llegadas: lista } = (await (await pedir(`/api/llegadas/${PARADA}`)).json()) as { edad: number; llegadas: unknown };
  if (!Array.isArray(lista)) throw new Error('la respuesta no es una lista');
  if (!(edad <= DIRECTO_VIEJO)) throw new Error(`los datos en directo son de hace ${edad} s`);
}

async function buses(pedir: Pedir): Promise<void> {
  const { buses: lista } = (await (await pedir('/api/buses')).json()) as { buses: unknown };
  if (!Array.isArray(lista)) throw new Error('la respuesta no es una lista');
}

async function avisos(pedir: Pedir): Promise<void> {
  const { clave } = (await (await pedir('/api/viajes/clave')).json()) as { clave: unknown };
  if (typeof clave !== 'string' || !clave) throw new Error('falta la clave');
}

/** Lo que no funciona. Lista vacía: todo bien. */
export async function revisar(pedir: Pedir, hoy: string, conDirecto: boolean): Promise<string[]> {
  const pruebas: [string, Promise<void>][] = [
    ['Portada', portada(pedir)],
    ['Horario', horario(pedir, hoy)],
    ['Avisos', avisos(pedir)],
    ...(conDirecto ? ([['Llegadas', llegadas(pedir)], ['Buses', buses(pedir)]] as [string, Promise<void>][]) : []),
  ];
  const resultados = await Promise.allSettled(pruebas.map(([, p]) => p));
  return resultados.flatMap((r, i) => (r.status === 'rejected' ? [`${pruebas[i]![0]}: ${(r.reason as Error).message}`] : []));
}

if (import.meta.main) {
  const conDirecto = !process.argv.includes('--sin-directo');
  for (let intento = 1; ; intento++) {
    const fallos = await revisar(pedirALaApp, enMadrid(Date.now() / 1000).fecha, conDirecto);
    if (!fallos.length) {
      console.log('Todo responde.');
      break;
    }
    console.log(`Intento ${intento}: ${fallos.join('; ')}`);
    if (intento === INTENTOS) {
      for (const f of fallos) console.error(`::error::${f}`);
      process.exitCode = 1;
      break;
    }
    await esperar(ENTRE_INTENTOS);
  }
}
