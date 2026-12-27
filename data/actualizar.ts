// Descarga el GTFS, lo convierte y, si es válido y ha cambiado, reemplaza los JSON publicados.
// Uso: node data/actualizar.ts [archivo.zip]
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import { FUENTES, USER_AGENT } from '../config.ts';
import { enMadrid } from '../core/fechas.ts';
import type { Horario, Meta } from '../core/tipos.ts';
import { convertir, type Overrides } from './convertir.ts';
import { validar } from './validar.ts';
import { convertirTrazados } from './trazados.ts';
import { abrirGtfs, abrirShapes } from './zip.ts';

const DESTINO = new URL('../app/public/datos/', import.meta.url);
const INTENTOS = 3;

async function descargar(): Promise<Uint8Array> {
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(FUENTES.gtfs, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`el servidor respondió ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      if (intento === INTENTOS) throw new Error(`No se pudo descargar el GTFS: ${(e as Error).message}`);
      await esperar(10_000);
    }
  }
}

async function main() {
  const local = process.argv[2];
  const zip = local ? new Uint8Array(readFileSync(local)) : await descargar();
  const overrides = JSON.parse(readFileSync(new URL('overrides.json', import.meta.url), 'utf8')) as Overrides;
  const { horario, meta, avisos } = convertir(abrirGtfs(zip), overrides);

  const rutaMeta = new URL('meta.json', DESTINO);
  const rutaHorario = new URL('horario.json', DESTINO);
  const leer = (ruta: URL): unknown => JSON.parse(readFileSync(ruta, 'utf8'));
  const anterior = existsSync(rutaMeta) && existsSync(rutaHorario) ? { meta: leer(rutaMeta) as Meta, horario: leer(rutaHorario) as Horario } : null;
  // ACEPTAR_CAMBIO=true: se marca al lanzar la tarea a mano, cuando el Concello quita líneas de verdad.
  const errores = validar(horario, meta, anterior, enMadrid(Date.now() / 1000).fecha, process.env.ACEPTAR_CAMBIO === 'true');
  if (errores.length) throw new Error(`No se publica, se conserva el horario anterior.\n- ${errores.join('\n- ')}`);

  // Los trazados son solo para el mapa: si faltan, se avisa y se quedan los que hubiera, sin parar el horario.
  const shapes = abrirShapes(zip);
  const { trazados, avisos: avisosTrazados } = shapes ? convertirTrazados(shapes, horario) : { trazados: {}, avisos: ['El GTFS no trae shapes.txt'] };
  avisos.push(...avisosTrazados);

  // "::warning::" y "::error::" hacen que GitHub destaque el mensaje en la ejecución.
  for (const a of avisos) console.log(`::warning::${a}`);
  const texto = JSON.stringify(horario);
  const rutaTrazados = new URL('trazados.json', DESTINO);
  const textoTrazados = JSON.stringify(trazados);
  const distinto = (ruta: URL, nuevo: string) => !existsSync(ruta) || readFileSync(ruta, 'utf8') !== nuevo;
  const otrosTrazados = Object.keys(trazados).length > 0 && distinto(rutaTrazados, textoTrazados);
  const cambiado = distinto(rutaHorario, texto) || otrosTrazados;
  if (cambiado) {
    writeFileSync(rutaHorario, texto);
    writeFileSync(rutaMeta, JSON.stringify(meta));
  }
  if (otrosTrazados) writeFileSync(rutaTrazados, textoTrazados);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `cambiado=${cambiado}\n`);

  const kb = (n: number) => `${Math.round(n / 1024)} KB`;
  console.log(`${meta.lineas} líneas, ${meta.paradas} paradas y ${meta.viajes} viajes, del ${meta.desde} al ${meta.hasta}.`);
  console.log(`${horario.trayectos.length} trayectos, ${horario.perfiles.length} perfiles; ${kb(texto.length)}, ${kb(gzipSync(texto).length)} comprimido.`);
  console.log(`Trazados de ${Object.keys(trazados).length} líneas; ${kb(gzipSync(textoTrazados).length)} comprimidos.`);
  console.log(cambiado ? 'Horario actualizado.' : 'Sin cambios.');
}

main().catch((e: unknown) => {
  console.error(`::error::${(e as Error).message.replaceAll('\n', '%0A')}`);
  process.exitCode = 1;
});
