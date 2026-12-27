import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { horaCorta } from '../../core/fechas.ts';
import type { Proximo } from '../../core/llegadas.ts';
import { proximaParada, type Recorrido as DatosRecorrido } from '../../core/recorrido.ts';
import { coloresDe } from '../dibujo/colores.ts';
import { abrirParada, enlaceParada, volver } from '../estado/ruta.ts';
import { usarTextos } from '../i18n/index.ts';
import { Cifras } from './Cifras.tsx';
import { Icono } from './Icono.tsx';
import { Placa } from './Placa.tsx';
import { vistaDe } from './vista.ts';
import './recorrido.css';

interface PropiedadesRecorrido {
  datos: DatosRecorrido | null; // null: el viaje no está en el horario
  bus: Proximo | undefined; // undefined: ya no está entre los próximos de la parada
  ahora: number;
  abierto: boolean; // false mientras se cierra
  alCerrarse: () => void;
}

/** Todas las paradas de un bus, por encima del detalle de parada. */
export function Recorrido({ datos, bus, ahora, abierto, alCerrarse }: PropiedadesRecorrido) {
  const t = usarTextos();
  const panel = useRef<HTMLElement>(null);
  const aqui = useRef<HTMLLIElement>(null);
  const cerrado = useRef(alCerrarse);
  cerrado.current = alCerrarse;

  // Cuando el bus pasa por la parada desaparece de los próximos: se sigue con lo último que se supo de él.
  const [ultimo, setUltimo] = useState(bus);
  if (bus && bus !== ultimo) setUltimo(bus);
  const haPasado = !bus && !!ultimo?.directo && ultimo.hora <= ahora + 60;
  const conRetraso = bus?.directo || haPasado ? ultimo : undefined;
  const retraso = datos && conRetraso ? conRetraso.hora - datos.paradas[datos.aqui]!.hora : 0;
  const vivo = !!bus?.directo;
  const siguiente = datos && conRetraso ? proximaParada(datos, retraso, ahora) : null;

  // Las que ya ha pasado salen plegadas, menos la última. Se decide una vez, para que la lista no salte al avanzar el bus.
  const [plegadas, setPlegadas] = useState<number | null>(null);
  if (datos && plegadas === null && siguiente !== null) {
    const n = Math.min(siguiente, datos.aqui) - 1;
    setPlegadas(n > 1 ? n : 0);
  }

  // Se abre con la parada desde la que se mira a la vista, un poco por debajo de la cabecera.
  useLayoutEffect(() => {
    if (!aqui.current) return;
    const bajar = aqui.current.offsetTop - panel.current!.clientHeight * 0.35;
    // Si casi no hay que bajar, se queda arriba: la nota de las horas no debe asomar a medias.
    panel.current!.scrollTop = bajar < 140 ? 0 : bajar;
  }, [plegadas === null]);
  // useEffect, y no useLayoutEffect, para ir después de la parada: al entrar por un enlace también pide el foco.
  useEffect(() => {
    if (abierto) return panel.current!.focus({ preventScroll: true });
    // Se quita al acabar el fundido. Si se cierra antes de que llegue a verse no hay fundido, y se quita ya.
    let vigente = true;
    void Promise.allSettled(panel.current!.getAnimations().map((a) => a.finished)).then(() => vigente && cerrado.current());
    return () => void (vigente = false);
  }, [abierto]);

  const v = bus && vistaDe(bus, ahora, t);
  const estado = haPasado ? t('recorrido.pasado') : vivo ? t('comun.directo') : v?.dia ? t('parada.dia_previsto', { dia: v.dia }) : t('comun.previsto');
  const colores = datos && coloresDe(datos.linea);
  return (
    <section
      ref={panel}
      className={vivo ? 'recorrido' : 'recorrido recorrido-previsto'}
      style={vivo ? ({ '--campo': colores?.fondo, '--letra': colores?.letra } as CSSProperties) : undefined}
      aria-label={datos ? t('recorrido.titulo', { linea: datos.linea.nombre, destino: datos.destino }) : t('recorrido.sin_datos')}
      tabIndex={-1}
      inert={!abierto}
      data-abierto={abierto}
    >
      <div className="recorrido-columna">
        <header className="recorrido-cabecera">
          <button type="button" className="recorrido-volver" aria-label={t('parada.volver')} onClick={volver}>
            <Icono d="M20 12 H4.5 M11 5 L4 12 L11 19" />
          </button>
          {datos && (
            <>
              <Placa linea={datos.linea} hueca={vivo} grande />
              <div className="recorrido-textos">
                <h2>{datos.destino}</h2>
                <p>{estado}</p>
              </div>
            </>
          )}
        </header>
        <p className="recorrido-nota">{t(!datos ? 'recorrido.sin_datos' : conRetraso ? 'recorrido.aproximadas' : 'recorrido.horario')}</p>
        {!!plegadas && (
          <button
            type="button"
            className="recorrido-plegadas"
            onClick={() => {
              setPlegadas(0);
              panel.current!.focus({ preventScroll: true }); // el botón desaparece
            }}
          >
            {t('recorrido.anteriores', { n: plegadas })}
          </button>
        )}
        {datos && (
          <ol className={plegadas ? 'recorrido-cortado' : undefined}>
            {datos.paradas.map(({ parada: [id, nombre], hora }, i) => {
              if (i < (plegadas ?? 0)) return null;
              const esta = i === datos.aqui;
              const cuando = hora + retraso;
              const enVivo = esta && vivo ? v : undefined;
              const contenido = (
                <>
                  <span className="recorrido-nombre">
                    {nombre}
                    {esta && <span className="recorrido-aqui">{t('recorrido.tu_parada')}</span>}
                  </span>
                  <span className="oculto">{enVivo?.leer ?? horaCorta(cuando)}</span>
                  <Cifras texto={enVivo?.cifras ?? horaCorta(cuando)} alto={esta ? 34 : 24} fuerza={enVivo ? 2.6 : 0} />
                  {enVivo?.unidad && (
                    <span className="recorrido-unidad" aria-hidden="true">
                      {enVivo.unidad}
                    </span>
                  )}
                </>
              );
              return (
                <li key={i} ref={esta ? aqui : undefined} className={conRetraso && cuando < ahora ? 'recorrido-pasada' : undefined} aria-current={esta ? 'location' : undefined}>
                  {vivo && i === siguiente && (
                    <span className="recorrido-bus">
                      <span className="oculto">{t('recorrido.bus_aqui')}</span>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path fillRule="evenodd" d="M7 4 H17 A3 3 0 0 1 20 7 V18 H18 V20 H15 V18 H9 V20 H6 V18 H4 V7 A3 3 0 0 1 7 4 Z M6.5 7 V12 H17.5 V7 Z M6.5 14 V16 H9 V14 Z M15 14 V16 H17.5 V14 Z" />
                      </svg>
                    </span>
                  )}
                  {esta ? (
                    <div className="recorrido-fila">{contenido}</div>
                  ) : (
                    <a className="recorrido-fila" href={enlaceParada(id)} onClick={(e) => alAbrir(e, id)}>
                      {contenido}
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

function alAbrir(e: MouseEvent, id: string) {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // abrir en otra pestaña
  e.preventDefault();
  abrirParada(id);
}
