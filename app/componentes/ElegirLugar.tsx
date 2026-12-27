import { useState, type ReactNode } from 'react';
import type { Indice } from '../../core/horario.ts';
import { buscarSitios, puntoDeSitio, type Direccion, type Sitio } from '../../core/lugares.ts';
import { buscarParadas } from '../../core/paradas.ts';
import type { Punto } from '../../core/planificador.ts';
import type { Parada } from '../../core/tipos.ts';
import datosSitios from '../../data/sitios.json';
import { idioma } from '../estado/ajustes.ts';
import { favoritas, usarNombres } from '../estado/favoritas.ts';
import { recientes, recordar } from '../estado/sitiosRecientes.ts';
import { volverA, type Extremo } from '../estado/ruta.ts';
import { pedirUbicacion, usarUbicacion } from '../estado/ubicacion.ts';
import { dondeEstoy, ponerLugar } from '../estado/viaje.ts';
import { usarTextos } from '../i18n/index.ts';
import { Buscador } from './Buscador.tsx';

const SITIOS = datosSitios as Sitio[];
const ESPERA = 8_000;
const MAXIMO = 12;

type Busqueda = { estado: 'nada' | 'buscando' | 'error' } | { estado: 'lista'; lista: Direccion[] };

async function pedirDirecciones<T>(datos: Record<string, string>): Promise<T> {
  const r = await fetch(`/api/direcciones?${new URLSearchParams(datos)}`, { signal: AbortSignal.timeout(ESPERA) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

/** Elegir el origen o el destino. Lo que se escribe solo sale del móvil al pulsar "Buscar la calle". */
export function ElegirLugar({ extremo, indice }: { extremo: Extremo; indice: Indice }) {
  const t = usarTextos();
  const lengua = idioma.usar();
  const guardadas = favoritas.usar();
  const nombres = usarNombres();
  const ubicacion = usarUbicacion();
  const ultimos = recientes.usar();
  const [texto, ponerTexto] = useState('');
  const [busqueda, ponerBusqueda] = useState<Busqueda>({ estado: 'nada' });
  const { horario } = indice;
  const escrito = texto.trim();

  const elegir = (nombre: string, punto: Punto) => {
    ponerLugar(extremo, { tipo: 'sitio', nombre, punto });
    recordar({ nombre, punto });
    volverA('#/ir');
  };
  const elegirParada = (p: Parada) => elegir(p[1], { lat: p[2], lon: p[3] });

  const buscarCalle = async () => {
    if (escrito.length < 3) return;
    ponerBusqueda({ estado: 'buscando' });
    try {
      const lista = await pedirDirecciones<Direccion[]>({ q: escrito });
      ponerBusqueda({ estado: 'lista', lista });
    } catch {
      ponerBusqueda({ estado: 'error' });
    }
  };
  const elegirDireccion = async (d: Direccion) => {
    if (d.punto) return elegir(d.nombre, d.punto);
    ponerBusqueda({ estado: 'buscando' });
    try {
      elegir(d.nombre, await pedirDirecciones<Punto>({ id: d.id, tipo: d.tipo, portal: String(d.portal) }));
    } catch {
      ponerBusqueda({ estado: 'error' });
    }
  };

  const sitios = buscarSitios(SITIOS, texto).flatMap((s) => {
    const punto = puntoDeSitio(s, horario);
    // Sin nada escrito, los recientes ya están arriba.
    return punto && (escrito || !ultimos.some((r) => r.nombre === s[lengua])) ? [{ nombre: s[lengua], punto }] : [];
  });
  const paradas = escrito
    ? buscarParadas(horario, texto, MAXIMO)
    : guardadas.map((id) => horario.paradas.find((p) => p[0] === id)).filter((p) => p !== undefined);
  const aviso =
    busqueda.estado === 'buscando' ? t('ir.buscando')
    : busqueda.estado === 'error' ? t('ir.error_direcciones')
    : busqueda.estado === 'lista' && !busqueda.lista.length ? t('ir.sin_direcciones')
    : '';

  return (
    <main className="pantalla">
      <h1 className="oculto">{t(`ir.buscar_${extremo}`)}</h1>
      <header className="ir-cabecera">
        <button type="button" className="ir-volver" aria-label={t('parada.volver')} onClick={() => volverA('#/ir')}>
          <svg viewBox="0 0 24 24" width="26" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 12 H4.5 M11 5 L4 12 L11 19" />
          </svg>
        </button>
        <Buscador
          texto={texto}
          alCambiar={(nuevo) => {
            ponerTexto(nuevo);
            ponerBusqueda({ estado: 'nada' });
          }}
          etiqueta={t(`ir.buscar_${extremo}`)}
          ejemplo={t('ir.ejemplo')}
          enfocar
          alEnviar={() => void buscarCalle()}
        />
      </header>
      <p role="status" className={aviso ? 'inicio-linea' : 'oculto'}>{aviso}</p>
      <ul>
        {busqueda.estado === 'lista' &&
          busqueda.lista.map((d) => (
            <Fila key={`${d.tipo} ${d.id} ${d.portal}`} nota={t('ir.direccion')} alElegir={() => void elegirDireccion(d)}>
              {d.nombre}
            </Fila>
          ))}
        {!escrito && (
          <Fila
            nota=""
            alElegir={() => {
              ponerLugar(extremo, dondeEstoy(ubicacion));
              pedirUbicacion();
              volverA('#/ir');
            }}
          >
            {t('ir.ubicacion')}
          </Fila>
        )}
        {!escrito && ultimos.map((r) => <Fila key={`reciente ${r.nombre}`} nota={t('ir.reciente')} alElegir={() => elegir(r.nombre, r.punto)}>{r.nombre}</Fila>)}
        {!escrito &&
          paradas.map((p) => {
            const propio = nombres[p[0]]?.trim();
            if (ultimos.some((r) => r.nombre === (propio || p[1]))) return null;
            return (
              <Fila key={p[0]} nota={propio ? p[1] : t('ir.favorita')} alElegir={() => elegir(propio || p[1], { lat: p[2], lon: p[3] })}>
                {propio || p[1]}
              </Fila>
            );
          })}
        {sitios.map((s) => <Fila key={s.nombre} nota="" alElegir={() => elegir(s.nombre, s.punto)}>{s.nombre}</Fila>)}
        {escrito && paradas.map((p) => <Fila key={p[0]} nota={t('ir.parada', { codigo: p[0] })} alElegir={() => elegirParada(p)}>{p[1]}</Fila>)}
      </ul>
      {!escrito && ultimos.length > 0 && (
        <div className="ir-pie">
          <button type="button" className="pildora pulsa" onClick={() => recientes.poner([])}>
            {t('ir.borrar_recientes')}
          </button>
        </div>
      )}
      {escrito.length >= 3 && busqueda.estado === 'nada' && (
        <div className="ir-pie">
          <button type="button" className="pildora pulsa" onClick={() => void buscarCalle()}>
            {t('ir.buscar_direccion', { texto: escrito })}
          </button>
        </div>
      )}
    </main>
  );
}

function Fila({ nota, alElegir, children }: { nota: string; alElegir: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" className="resultado ir-lugar" onClick={alElegir}>
        <span className="resultado-nombre">{children}</span>
        <span className="resultado-codigo">{nota}</span>
      </button>
    </li>
  );
}
