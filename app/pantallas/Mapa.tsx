import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Indice } from '../../core/horario.ts';
import { FilaParada } from '../componentes/FilaParada.tsx';
import { tema } from '../estado/ajustes.ts';
import { favoritas, usarNombres } from '../estado/favoritas.ts';
import { pedirUbicacion, usarUbicacion } from '../estado/ubicacion.ts';
import { usarTextos } from '../i18n/index.ts';
import type { Lienzo } from '../mapa/lienzo.ts';
import './mapa.css';

const MARGEN = 0.03; // grados alrededor de las paradas hasta donde se puede mover el mapa

const modoOscuro = matchMedia('(prefers-color-scheme: dark)');
const alCambiarModo = (f: () => void) => {
  modoOscuro.addEventListener('change', f);
  return () => modoOscuro.removeEventListener('change', f);
};

/** Todas las paradas en un mapa. Al tocar una salen sus próximos buses. */
export function Mapa({ indice, tapado }: { indice: Indice; tapado: boolean }) {
  const t = usarTextos();
  const aspecto = tema.usar();
  const delSistema = useSyncExternalStore(alCambiarModo, () => modoOscuro.matches);
  const oscuro = aspecto === 'auto' ? delSistema : aspecto === 'oscuro';
  const ubicacion = usarUbicacion();
  const { paradas } = indice.horario;

  const [estado, ponerEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [intento, ponerIntento] = useState(0);
  const [hayCalles, ponerHayCalles] = useState(true);
  const [elegida, ponerElegida] = useState<string | null>(null);
  const [buscandome, ponerBuscandome] = useState(false); // se ha pulsado "Dónde estoy"
  const contenedor = useRef<HTMLDivElement>(null);
  const lienzo = useRef<Lienzo | null>(null);

  const propio = usarNombres()[elegida ?? '']?.trim();
  const suNombre = favoritas.usar().includes(elegida ?? '') && propio ? propio : undefined;
  const parada = useMemo(() => paradas.find(([id]) => id === elegida), [paradas, elegida]);
  const limites = useMemo(() => {
    const lat = paradas.map((p) => p[2]);
    const lon = paradas.map((p) => p[3]);
    return { sur: Math.min(...lat) - MARGEN, norte: Math.max(...lat) + MARGEN, oeste: Math.min(...lon) - MARGEN, este: Math.max(...lon) + MARGEN };
  }, [paradas]);
  const yo = useMemo(() => (ubicacion.estado === 'lista' ? { lat: ubicacion.lat, lon: ubicacion.lon } : null), [ubicacion]);
  const dentro = yo !== null && yo.lat > limites.sur && yo.lat < limites.norte && yo.lon > limites.oeste && yo.lon < limites.este;

  const vista = { oscuro, datos: { paradas, elegida, yo }, textos: { mapa: t('mapa.titulo'), atribucion: t('mas.acerca') } };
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
          limites: [limites.oeste, limites.sur, limites.este, limites.norte],
          textos,
          alTocar: ponerElegida,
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
  }, [limites, intento]);

  useEffect(() => {
    lienzo.current?.pintar(ultima.current.oscuro, ultima.current.datos);
  }, [estado, oscuro, paradas, elegida, yo]);

  useEffect(() => {
    if (parada) lienzo.current?.destapar(parada[2], parada[3]);
  }, [parada]);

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
    : '';
  const reintentar = estado === 'error' ? () => ponerIntento((n) => n + 1) : aviso && aviso === t('mapa.sin_calles') ? () => lienzo.current?.reintentar() : null;

  return (
    <main className="mapa">
      <h1 className="oculto">{t('mapa.titulo')}</h1>
      <p className="oculto">{t('mapa.ayuda')}</p>
      <div ref={contenedor} className="mapa-lienzo" />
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
        {parada && (
          <div className="mapa-tarjeta">
            <button type="button" className="mapa-cerrar" aria-label={t('mapa.cerrar')} onClick={() => ponerElegida(null)}>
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

function Boton({ nombre, dibujo, alPulsar }: { nombre: string; dibujo: string; alPulsar: () => void }) {
  return (
    <button type="button" className="mapa-boton pulsa" aria-label={nombre} onClick={alPulsar}>
      <Dibujo trazo={dibujo} />
    </button>
  );
}

const Dibujo = ({ trazo }: { trazo: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
    <path d={trazo} />
  </svg>
);
