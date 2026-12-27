import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { lineasDeParada, type Indice } from '../../core/horario.ts';
import { proximos, type Proximo } from '../../core/llegadas.ts';
import { proximaParada, recorridoDe } from '../../core/recorrido.ts';
import { Cartel, enDosLineas, tintaDe } from '../componentes/Cartel.tsx';
import { FilaBus } from '../componentes/FilaBus.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { Placa } from '../componentes/Placa.tsx';
import { Recorrido } from '../componentes/Recorrido.tsx';
import { vistaDe } from '../componentes/vista.ts';
import { quieto } from '../dibujo/anima.ts';
import { coloresDe } from '../dibujo/colores.ts';
import { idioma } from '../estado/ajustes.ts';
import { usarDirecto } from '../estado/directo.ts';
import { cambiarFavorita, favoritas, usarNombres } from '../estado/favoritas.ts';
import { usarAhora } from '../estado/reloj.ts';
import { abrirRecorrido, enlaceParada, medir, origenDeParada, volver, type Origen } from '../estado/ruta.ts';
import { fechaLarga, usarTextos } from '../i18n/index.ts';
import './parada.css';

/**
 * Detalle de una parada, por encima del inicio. Está siempre montado para poder animar la salida: con
 * stopId = null no hay ninguna abierta. "recorrido" es la clave del bus del que se ven todas las paradas.
 */
export function Parada({ stopId, recorrido, indice }: { stopId: string | null; recorrido: string | null; indice: Indice }) {
  // La última abierta se queda hasta que termina de cerrarse.
  const [vista, setVista] = useState(stopId);
  if (stopId !== null && stopId !== vista) setVista(stopId);
  if (vista === null) return null;
  return <Detalle key={vista} stopId={vista} recorrido={recorrido} indice={indice} abierta={stopId !== null} alCerrarse={() => setVista(null)} />;
}

interface PropiedadesDetalle {
  stopId: string;
  recorrido: string | null;
  indice: Indice;
  abierta: boolean; // false mientras se cierra
  alCerrarse: () => void;
}

function Detalle({ stopId, recorrido, indice, abierta, alCerrarse }: PropiedadesDetalle) {
  const t = usarTextos();
  const lengua = idioma.usar();
  const ahora = usarAhora();
  const parada = indice.horario.paradas.find((p) => p[0] === stopId);
  const { estado, llegadas } = usarDirecto(parada ? stopId : null);
  const esFavorita = favoritas.usar().includes(stopId);
  const lineas = useMemo(() => lineasDeParada(indice, stopId), [indice, stopId]);
  const [filtro, setFiltro] = useState<string | null>(null); // id de la única línea que se quiere ver
  const lista = useMemo(
    () => (filtro === null ? proximos(indice, stopId, ahora, llegadas) : proximos(indice, stopId, ahora, llegadas, 200).filter((b) => b.linea.id === filtro).slice(0, 12)),
    [indice, stopId, ahora, llegadas, filtro],
  );
  const propio = usarNombres()[stopId]?.trim();

  const [elegido, setElegido] = useState<string | null>(null);
  const [vez, setVez] = useState(0);
  if (!abierta && (elegido !== null || filtro !== null)) {
    // El cartel del inicio enseña el primer bus de cualquier línea: para encajar con él se cambia de golpe, sin ola.
    setElegido(null);
    setFiltro(null);
    setVez(vez + 1);
  }
  // El bus del recorrido abierto es también el del cartel: al volver sigue ahí.
  if (abierta && recorrido !== null && recorrido !== elegido) setElegido(recorrido);
  const bus = lista.find((b) => b.clave === elegido) ?? lista[0];
  const claveBus = bus?.clave;
  const datosBus = useMemo(() => (claveBus === undefined ? null : recorridoDe(indice, claveBus, stopId)), [indice, claveBus, stopId]);
  const tieneRecorrido = datosBus !== null;
  const siguiente = datosBus && bus?.directo ? proximaParada(datosBus, bus.hora - datosBus.paradas[datosBus.aqui]!.hora, ahora) : null;
  const faltan = datosBus && siguiente !== null ? datosBus.aqui - siguiente + 1 : 0;

  // El último recorrido abierto se queda hasta que termina de cerrarse.
  const [visto, setVisto] = useState(recorrido);
  if (recorrido !== null && recorrido !== visto) setVisto(recorrido);
  const datosVisto = useMemo(() => (visto === null ? null : recorridoDe(indice, visto, stopId)), [indice, visto, stopId]);
  const busVisto = lista.find((b) => b.clave === visto);

  const pantalla = useRef<HTMLElement>(null);
  const rollo = useRef<HTMLDivElement>(null);
  const cartel = useRef<HTMLDivElement>(null);
  usarApertura(pantalla, rollo, cartel, stopId, abierta, alCerrarse);
  usarFondoQuieto(abierta);
  const enCabecera = recorrido === null ? bus : busVisto;
  usarColorDelSistema(abierta && enCabecera?.directo ? coloresDe(enCabecera.linea).fondo : null);

  const elegir = (b: Proximo) => {
    setElegido(b.clave);
    cartel.current?.focus({ preventScroll: true }); // la fila tocada desaparece de la lista
    rollo.current?.scrollTo({ top: 0, behavior: quieto() ? 'auto' : 'smooth' });
  };

  const botonRecorrido = useRef<HTMLButtonElement>(null);
  const alCerrarRecorrido = () => {
    setVisto(null);
    botonRecorrido.current?.focus({ preventScroll: true });
  };

  const oficial = parada?.[1] ?? t('parada.no_existe', { codigo: stopId });
  const nombre = (parada && esFavorita && propio) || oficial;
  // Con nombre propio, el oficial (el que pone en el poste) se sigue viendo junto al código.
  const codigo = t('parada.codigo', { codigo: stopId }) + (nombre === oficial ? '' : ` · ${oficial}`);
  return (
    <main ref={pantalla} className="parada" tabIndex={-1} aria-label={nombre} inert={!abierta}>
      <div className="parada-fondo" />
      <div ref={rollo} className="parada-rollo" inert={recorrido !== null}>
        <div className="parada-columna">
          <div className="parada-heroe" style={{ color: bus && tintaDe(bus) }}>
            {bus ? (
              <div
                ref={cartel}
                className={tieneRecorrido ? 'parada-tocable' : undefined}
                onClick={tieneRecorrido ? () => abrirRecorrido(stopId, bus.clave) : undefined} // con teclado, el botón de debajo
                tabIndex={-1}
                role="group"
                aria-label={t('parada.bus', { linea: bus.linea.nombre, destino: bus.destino, cuando: vistaDe(bus, ahora, t).leer })}
              >
                <Cartel key={vez} nombre={nombre} bus={bus} ahora={ahora} directo={estado} modo="parada" />
              </div>
            ) : (
              <div className="parada-sin-cartel">
                <h1>{nombre}</h1>
                {parada && <p className="parada-codigo-suelto">{codigo}</p>}
                {parada ? (
                  <p>{t('comun.sin_buses')}</p>
                ) : (
                  <button type="button" className="pildora pulsa" onClick={volver}>
                    {t('parada.ver_paradas')}
                  </button>
                )}
              </div>
            )}
            {bus && (
              <p className={enDosLineas(nombre) ? 'parada-codigo parada-codigo-largo parada-mando cartel-tinte' : 'parada-codigo parada-mando cartel-tinte'}>
                {codigo}
              </p>
            )}
            <button type="button" className="parada-volver parada-mando cartel-tinte" aria-label={t('parada.volver')} onClick={volver}>
              <Icono d="M20 12 H4.5 M11 5 L4 12 L11 19" />
            </button>
            {parada && (
              <button
                type="button"
                className="parada-favorita parada-mando cartel-tinte"
                aria-label={t('parada.favorita')}
                aria-pressed={esFavorita}
                onClick={() => cambiarFavorita(stopId)}
              >
                <Icono relleno={esFavorita} d="M12 3.5 L14.6 9 L20.6 9.7 L16.2 13.8 L17.4 19.8 L12 16.8 L6.6 19.8 L7.8 13.8 L3.4 9.7 L9.4 9 Z" />
              </button>
            )}
          </div>
          <div className="parada-lista">
            {bus && tieneRecorrido && (
              <button
                ref={botonRecorrido}
                type="button"
                className="parada-recorrido"
                style={bus.directo ? { background: coloresDe(bus.linea).fondo, color: coloresDe(bus.linea).letra } : undefined}
                onClick={() => abrirRecorrido(stopId, bus.clave)}
              >
                <span>
                  {t('recorrido.ver')}
                  {faltan > 0 && <span className="parada-faltan">{t(faltan === 1 ? 'recorrido.falta_una' : 'recorrido.faltan', { n: faltan })}</span>}
                </span>
                <Icono d="M4 12 H19.5 M13 5 L20 12 L13 19" />
              </button>
            )}
            {lineas.length > 1 && (
              <div className="parada-filtro" role="group" aria-label={t('parada.filtro')}>
                <button type="button" className="parada-todas" aria-pressed={filtro === null} onClick={() => setFiltro(null)}>
                  {t('parada.todas')}
                </button>
                {lineas.map((l) => (
                  <button key={l.id} type="button" aria-label={t('comun.linea', { linea: l.nombre })} aria-pressed={filtro === l.id} onClick={() => setFiltro(filtro === l.id ? null : l.id)}>
                    <Placa linea={l} grande />
                  </button>
                ))}
              </div>
            )}
            {lista.length > 1 && (
              <ul aria-label={t('parada.siguientes')}>
                {lista.map((b) =>
                  b === bus ? null : (
                    <li key={b.clave}>
                      <FilaBus bus={b} ahora={ahora} alElegir={() => elegir(b)} />
                    </li>
                  ),
                )}
              </ul>
            )}
            {parada && estado === 'sin-conexion' && (
              <p className="parada-horario">{t('comun.horario_guardado', { fecha: fechaLarga(indice.horario.version, lengua) })}</p>
            )}
          </div>
        </div>
      </div>
      {visto !== null && (
        <Recorrido key={visto} datos={datosVisto} bus={busVisto} ahora={ahora} abierto={recorrido !== null} alCerrarse={alCerrarRecorrido} />
      )}
    </main>
  );
}

/** El enlace del inicio que abre esta parada: el que se ha tocado, si sale en varios sitios. */
function enlaceDe(stopId: string, origen: Origen | null): HTMLElement | undefined {
  const enlaces = [...document.querySelectorAll<HTMLElement>(`a[href="${enlaceParada(stopId)}"]`)];
  if (!origen) return enlaces[0];
  return enlaces.find((e) => {
    const { top, bottom } = e.getBoundingClientRect();
    return top < origen.arriba + origen.alto && bottom > origen.arriba;
  });
}

/**
 * Abre creciendo desde lo que se ha tocado y cierra al revés. Las posturas ("data-pose") y sus transiciones están
 * en parada.css: al ser transiciones, si se cambia de idea a medias siguen desde donde estén.
 */
function usarApertura(
  pantalla: RefObject<HTMLElement | null>,
  rollo: RefObject<HTMLElement | null>,
  cartel: RefObject<HTMLElement | null>,
  stopId: string,
  abierta: boolean,
  alCerrarse: () => void,
) {
  const salida = useRef<{ origen: Origen | null; enlace?: HTMLElement; caja?: DOMRect }>(null);

  useLayoutEffect(() => {
    const el = pantalla.current!;
    const poner = (pose: string, arriba = 0, alto = 0) => {
      el.style.setProperty('--desde', `${arriba}px`);
      el.style.setProperty('--alto', `${alto}px`);
      el.dataset.pose = pose;
    };

    if (abierta) {
      if (!salida.current) {
        const desdeLaApp = (history.state as { desdeLaApp?: boolean } | null)?.desdeLaApp;
        const origen = desdeLaApp ? origenDeParada() : null;
        const enlace = enlaceDe(stopId, origen);
        salida.current = { origen, enlace, caja: enlace && medir(enlace) };
        if (origen) {
          // Se coloca de golpe en la postura de partida, y el navegador la apunta al medir.
          el.classList.add('parada-de-golpe');
          poner(origen.tipo, origen.arriba, origen.alto);
          cartel.current?.getBoundingClientRect();
          el.classList.remove('parada-de-golpe');
        }
      }
      el.dataset.pose = 'abierta';
      el.focus({ preventScroll: true });
      return;
    }

    const { origen, enlace, caja } = salida.current!;
    const ahora = enlace?.isConnected ? medir(enlace) : null;
    // El inicio puede haber cambiado (otra favorita, por ejemplo): se vuelve a donde esté ahora, y si ya no está
    // o tiene otra forma, solo se funde.
    if (origen && caja && ahora && Math.abs(ahora.height - caja.height) < 1) {
      poner(origen.tipo, origen.arriba + ahora.top - caja.top + rollo.current!.scrollTop, origen.alto);
    } else poner('fundida');
    if (ahora) enlace!.focus({ preventScroll: true });

    let vigente = true;
    void Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => vigente && alCerrarse());
    return () => void (vigente = false);
  }, [abierta]);
}

/** Con la parada abierta, el inicio de debajo no se desplaza. */
function usarFondoQuieto(abierta: boolean) {
  useLayoutEffect(() => {
    if (!abierta) return;
    const { style, clientWidth } = document.documentElement;
    if (innerWidth > clientWidth) style.scrollbarGutter = 'stable'; // en el ordenador, que no dé un salto
    style.overflow = 'hidden';
    return () => {
      style.overflow = '';
      style.scrollbarGutter = '';
    };
  }, [abierta]);
}

/** Tiñe la barra del sistema. El navegador usa la primera etiqueta que vale, así que basta con ponerse delante. */
function usarColorDelSistema(color: string | null) {
  useEffect(() => {
    if (!color) return;
    const meta = Object.assign(document.createElement('meta'), { name: 'theme-color', content: color });
    document.head.prepend(meta);
    return () => meta.remove();
  }, [color]);
}
