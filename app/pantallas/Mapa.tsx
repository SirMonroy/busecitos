import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Indice } from '../../core/horario.ts';
import type { Emblema } from '../../core/lugares.ts';
import datosEmblemas from '../../data/emblemas.json';
import { Placa } from '../componentes/Placa.tsx';
import { coloresDe } from '../dibujo/colores.ts';
import { ALTO, ANCHO, CATEDRAL, COLORES_CATEDRAL } from '../dibujo/catedral.ts';
import { EMBLEMAS, ES_CATEDRAL, type IdEmblema } from '../dibujo/emblemas.ts';
import { usarBuses } from '../estado/buses.ts';
import { FilaParada } from '../componentes/FilaParada.tsx';
import { idioma, tema } from '../estado/ajustes.ts';
import { favoritas, usarIconos, usarNombres } from '../estado/favoritas.ts';
import { usarTrazados } from '../estado/trazados.ts';
import { pedirUbicacion, usarUbicacion } from '../estado/ubicacion.ts';
import { avanzar } from '../estado/ruta.ts';
import { ponerLugar } from '../estado/viaje.ts';
import { usarTextos } from '../i18n/index.ts';
import type { Ficha, Lienzo } from '../mapa/lienzo.ts';
import './mapa.css';

const SITIOS: Emblema[] = datosEmblemas;
const MARGEN = 0.03; // grados alrededor de las paradas que cuentan como dentro de la zona
const HOLGURA = 0.1; // y otros más hasta donde se mueve el mapa: así cabe entera en la pantalla la línea más larga

const modoOscuro = matchMedia('(prefers-color-scheme: dark)');
const alCambiarModo = (f: () => void) => {
  modoOscuro.addEventListener('change', f);
  return () => modoOscuro.removeEventListener('change', f);
};

/** Paradas, buses en directo y sitios conocidos en un mapa, con filtro por línea. Al tocar una parada salen sus próximos buses. */
export function Mapa({ indice, tapado }: { indice: Indice; tapado: boolean }) {
  const t = usarTextos();
  const lengua = idioma.usar();
  const iconos = usarIconos();
  const aspecto = tema.usar();
  const delSistema = useSyncExternalStore(alCambiarModo, () => modoOscuro.matches);
  const oscuro = aspecto === 'auto' ? delSistema : aspecto === 'oscuro';
  const ubicacion = usarUbicacion();
  const { horario } = indice;
  const { lineas, trayectos } = horario;
  const [filtro, ponerFiltro] = useState<string | null>(null); // id de la única línea que se enseña
  const paradas = useMemo(() => {
    if (!filtro) return horario.paradas;
    const suyas = new Set(trayectos.filter((tr) => lineas[tr.linea]!.id === filtro).flatMap((tr) => tr.paradas));
    return horario.paradas.filter((_, i) => suyas.has(i));
  }, [horario, lineas, trayectos, filtro]);

  const trazados = usarTrazados();
  const recorridos = useMemo(
    () => lineas.filter((l) => !filtro || l.id === filtro).map((l) => ({ color: coloresDe(l).fondo, puntos: trazados.get(l.id) ?? [] })),
    [lineas, trazados, filtro],
  );

  const [estado, ponerEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [intento, ponerIntento] = useState(0);
  const [hayCalles, ponerHayCalles] = useState(true);
  const [elegida, ponerElegida] = useState<string | null>(null);
  const [buscandome, ponerBuscandome] = useState(false); // se ha pulsado "Dónde estoy"
  const [busElegido, ponerBusElegido] = useState<string | null>(null);
  const [sitioElegido, ponerSitioElegido] = useState<string | null>(null); // su nombre en castellano
  const contenedor = useRef<HTMLDivElement>(null);
  const lienzo = useRef<Lienzo | null>(null);

  const propio = usarNombres()[elegida ?? '']?.trim();
  const suNombre = favoritas.usar().includes(elegida ?? '') && propio ? propio : undefined;
  const sitio = SITIOS.find((s) => s.es === sitioElegido);
  const parada = useMemo(() => paradas.find(([id]) => id === elegida), [paradas, elegida]);
  const limites = useMemo(() => {
    const lat = horario.paradas.map((p) => p[2]);
    const lon = horario.paradas.map((p) => p[3]);
    return { sur: Math.min(...lat) - MARGEN, norte: Math.max(...lat) + MARGEN, oeste: Math.min(...lon) - MARGEN, este: Math.max(...lon) + MARGEN };
  }, [horario]);
  const yo = useMemo(() => (ubicacion.estado === 'lista' ? { lat: ubicacion.lat, lon: ubicacion.lon } : null), [ubicacion]);
  const dentro = yo !== null && yo.lat > limites.sur && yo.lat < limites.norte && yo.lon > limites.oeste && yo.lon < limites.este;

  const { buses, fallo } = usarBuses(estado === 'listo' && !tapado);
  // La fuente deduce el viaje de cada bus: el destino sale de ese viaje, si está en el horario.
  const fichas: (Ficha & { linea: (typeof lineas)[number]; destino: string; edad: number })[] = buses.flatMap((b) => {
    const linea = lineas.find((l) => l.id === b.linea);
    if (!linea || (filtro && b.linea !== filtro)) return [];
    const destino = trayectos.find((tr) => lineas[tr.linea] === linea && tr.id === b.viaje.split('_')[1])?.destino ?? '';
    const { fondo, letra } = coloresDe(linea);
    const leer = [t('comun.linea', { linea: linea.nombre }), destino].filter(Boolean).join(', ');
    return [{ id: b.id, texto: linea.nombre, leer, lat: b.lat, lon: b.lon, rumbo: b.rumbo, viejo: b.viejo, elegido: b.id === busElegido, fondo, letra, linea, destino, edad: b.edad }];
  });
  const bus = fichas.find((f) => f.id === busElegido);

  /** Solo hay una tarjeta a la vez: elegir algo quita lo demás. */
  const elegir = useCallback((que: { parada?: string | null; bus?: string; sitio?: string }) => {
    ponerElegida(que.parada ?? null);
    ponerBusElegido(que.bus ?? null);
    ponerSitioElegido(que.sitio ?? null);
  }, []);
  const elegirLinea = (id: string | null) => {
    ponerFiltro(id);
    elegir({});
    if (!id) return;
    const suyas = trayectos.filter((tr) => lineas[tr.linea]!.id === id).flatMap((tr) => tr.paradas);
    lienzo.current?.encuadrar(suyas.map((i) => ({ lat: horario.paradas[i]![2], lon: horario.paradas[i]![3] })));
  };

  const vista = { oscuro, datos: { recorridos, unaLinea: filtro !== null, paradas, sitios: SITIOS, iconos, idioma: lengua, elegida, yo }, textos: { mapa: t('mapa.titulo'), atribucion: t('mas.acerca') } };
  const ultima = useRef(vista);
  ultima.current = vista;

  // Crea el mapa. MapLibre llega aparte, así que puede tardar o fallar.
  useEffect(() => {
    let vivo = true;
    ponerEstado('cargando');
    import('../mapa/lienzo.ts')
      .then(({ crearLienzo }) => {
        if (!vivo) return;
        const { oscuro: modo, datos, textos } = ultima.current;
        lienzo.current = crearLienzo(contenedor.current!, modo, datos, {
          limites: [limites.oeste - HOLGURA, limites.sur - HOLGURA, limites.este + HOLGURA, limites.norte + HOLGURA],
          textos,
          alTocar: (id) => elegir({ parada: id }),
          alTocarSitio: (id) => elegir({ sitio: id }),
          alTocarBus: (id) => elegir({ bus: id }),
          alCambiarCalles: ponerHayCalles,
        });
        ponerEstado('listo');
      })
      .catch(() => vivo && ponerEstado('error'));
    return () => {
      vivo = false;
      lienzo.current?.quitar();
      lienzo.current = null;
    };
  }, [limites, intento, elegir]);

  useEffect(() => {
    lienzo.current?.pintar(ultima.current.oscuro, ultima.current.datos);
  }, [estado, oscuro, recorridos, paradas, iconos, lengua, elegida, yo]);

  const firma = JSON.stringify(fichas.map(({ edad: _, linea: __, ...f }) => f)); // solo se tocan cuando algo se ve distinto
  const ultimas = useRef(fichas);
  ultimas.current = fichas;
  useEffect(() => {
    lienzo.current?.ponerBuses(ultimas.current);
  }, [estado, firma]);

  const claveBus = bus?.id;
  useEffect(() => {
    const elegido = ultimas.current.find((f) => f.id === claveBus);
    if (elegido) lienzo.current?.destapar(elegido.lat, elegido.lon);
  }, [claveBus]);

  useEffect(() => {
    if (parada) lienzo.current?.destapar(parada[2], parada[3]);
  }, [parada]);

  useEffect(() => {
    if (sitio) lienzo.current?.destapar(sitio.lat, sitio.lon);
  }, [sitio]);

  useEffect(() => {
    if (!buscandome || !yo || !dentro) return;
    lienzo.current?.irA(yo.lat, yo.lon);
    ponerBuscandome(false);
  }, [buscandome, yo, dentro]);

  useEffect(() => {
    const alVolver = () => lienzo.current?.reintentar();
    addEventListener('online', alVolver);
    return () => removeEventListener('online', alVolver);
  }, []);

  const aviso =
    estado === 'cargando' ? t('mapa.cargando')
    : estado === 'error' ? t('mapa.sin_mapa')
    : buscandome && ubicacion.estado === 'buscando' ? t('inicio.buscando')
    : buscandome && ubicacion.estado === 'denegada' ? t('inicio.denegada')
    : buscandome && ubicacion.estado === 'sin-senal' ? t('inicio.sin_senal')
    : buscandome && yo && !dentro ? t('mapa.fuera')
    : !hayCalles ? t('mapa.sin_calles')
    : fallo && !buses.length ? t('mapa.sin_buses')
    : '';
  const reintentar = estado === 'error' ? () => ponerIntento((n) => n + 1) : aviso && aviso === t('mapa.sin_calles') ? () => lienzo.current?.reintentar() : null;

  return (
    <main className="mapa">
      <h1 className="oculto">{t('mapa.titulo')}</h1>
      <p className="oculto">{t('mapa.ayuda')}</p>
      <div ref={contenedor} className="mapa-lienzo" />
      {estado === 'listo' && (
        <ul className="mapa-lineas" aria-label={t('mapa.filtro')}>
          {lineas.map((l) => {
            const { fondo, letra } = coloresDe(l);
            const apagada = filtro !== null && filtro !== l.id;
            return (
              <li key={l.id} ref={filtro === l.id ? aLaVista : undefined}>
                <button
                  type="button"
                  className="mapa-linea pulsa"
                  aria-label={t('comun.linea', { linea: l.nombre })}
                  aria-pressed={filtro === l.id}
                  style={apagada ? undefined : { background: fondo, borderColor: fondo, color: letra }}
                  onClick={() => elegirLinea(filtro === l.id ? null : l.id)}
                >
                  {l.nombre}
                  {filtro === l.id && <Dibujo trazo="M7 7 L17 17 M17 7 L7 17" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mapa-encima">
        <div className={aviso ? 'mapa-aviso' : undefined}>
          <p role="status">{aviso}</p>
          {reintentar && (
            <button type="button" className="pildora pulsa" onClick={reintentar}>
              {t('comun.reintentar')}
            </button>
          )}
        </div>
        {estado === 'listo' && (
          <div className="mapa-botones">
            <Boton nombre={t('mapa.acercar')} dibujo="M12 5 V19 M5 12 H19" alPulsar={() => lienzo.current?.zoom(1)} />
            <Boton nombre={t('mapa.alejar')} dibujo="M5 12 H19" alPulsar={() => lienzo.current?.zoom(-1)} />
            <Boton
              nombre={t('mapa.donde')}
              dibujo="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22 M18 12 A6 6 0 1 1 6 12 A6 6 0 1 1 18 12"
              alPulsar={() => {
                ponerBuscandome(true);
                pedirUbicacion();
              }}
            />
          </div>
        )}
        {bus && (
          <div className="mapa-tarjeta mapa-tarjeta-bus">
            <button type="button" className="mapa-cerrar" aria-label={t('mapa.cerrar')} onClick={() => elegir({})}>
              <Dibujo trazo="M6 6 L18 18 M18 6 L6 18" />
            </button>
            <div className="mapa-bus-titulo">
              <Placa linea={bus.linea} grande />
              <h2>{bus.destino}</h2>
            </div>
            <p>{t('mapa.posicion', { cuando: bus.edad < 60 ? `${bus.edad} s` : `${Math.floor(bus.edad / 60)} min` })}</p>
            {filtro !== bus.linea.id && (
              <button type="button" className="pildora pulsa" onClick={() => elegirLinea(bus.linea.id)}>
                {t('mapa.solo', { linea: bus.linea.nombre })}
              </button>
            )}
          </div>
        )}
        {sitio && (
          <div className="mapa-tarjeta mapa-tarjeta-bus">
            <button type="button" className="mapa-cerrar" aria-label={t('mapa.cerrar')} onClick={() => elegir({})}>
              <Dibujo trazo="M6 6 L18 18 M18 6 L6 18" />
            </button>
            <div className="mapa-bus-titulo">
              {sitio.icono === ES_CATEDRAL ? <Catedral /> : <Silueta icono={sitio.icono as IdEmblema} />}
              <h2>{sitio[lengua]}</h2>
            </div>
            <button
              type="button"
              className="pildora pulsa"
              onClick={() => {
                ponerLugar('hasta', { tipo: 'sitio', nombre: sitio[lengua], punto: { lat: sitio.lat, lon: sitio.lon } });
                avanzar('#/ir');
              }}
            >
              {t('mapa.llegar')}
            </button>
          </div>
        )}
        {parada && (
          <div className="mapa-tarjeta">
            <button type="button" className="mapa-cerrar" aria-label={t('mapa.cerrar')} onClick={() => elegir({})}>
              <Dibujo trazo="M6 6 L18 18 M18 6 L6 18" />
            </button>
            <ul>
              <FilaParada key={parada[0]} parada={parada} propio={suNombre} nota={suNombre ? parada[1] : ''} grande={false} tapada={tapado} indice={indice} alSaber={nada} />
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}

const nada = () => {};
/** La línea elegida desde un bus puede estar fuera de la fila: la trae a la vista. */
const aLaVista = (li: HTMLLIElement | null) => li?.scrollIntoView({ block: 'nearest', inline: 'center' });

function Boton({ nombre, dibujo, alPulsar }: { nombre: string; dibujo: string; alPulsar: () => void }) {
  return (
    <button type="button" className="mapa-boton pulsa" aria-label={nombre} onClick={alPulsar}>
      <Dibujo trazo={dibujo} />
    </button>
  );
}

function Catedral() {
  return (
    <svg className="mapa-silueta" viewBox={`0 0 ${ANCHO} ${ALTO}`} height="96" stroke={COLORES_CATEDRAL.linea} strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {CATEDRAL.map(({ d, color, espejo }) => (
        <g key={d} fill={color ? COLORES_CATEDRAL[color] : 'none'}>
          <path d={d} />
          {espejo && <path d={d} transform={`matrix(-1 0 0 1 ${ANCHO} 0)`} />}
        </g>
      ))}
    </svg>
  );
}

/** El mismo dibujo que en el mapa. */
function Silueta({ icono }: { icono: IdEmblema }) {
  const { forma, trazo }: { forma: string; trazo?: string } = EMBLEMAS[icono];
  return (
    <svg className="mapa-silueta" viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
      <path d={forma} fill="currentColor" fillRule="evenodd" />
      {trazo && <path d={trazo} fill="none" stroke="var(--papel)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

const Dibujo = ({ trazo }: { trazo: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
    <path d={trazo} />
  </svg>
);
