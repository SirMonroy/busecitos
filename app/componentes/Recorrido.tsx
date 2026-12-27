import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { horaCorta } from '../../core/fechas.ts';
import type { Proximo } from '../../core/llegadas.ts';
import type { Recorrido as DatosRecorrido } from '../../core/recorrido.ts';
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

  // Se abre con la parada desde la que se mira a la vista, un poco por debajo de la cabecera.
  useLayoutEffect(() => {
    if (aqui.current) panel.current!.scrollTop = aqui.current.offsetTop - panel.current!.clientHeight * 0.35;
  }, []);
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
        {datos && (
          <ol>
            {datos.paradas.map(({ parada: [id, nombre], hora }, i) => {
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
