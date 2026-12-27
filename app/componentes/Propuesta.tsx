import { Fragment, useState, type ReactNode } from 'react';
import { horaCorta } from '../../core/fechas.ts';
import type { Indice } from '../../core/horario.ts';
import { horaEnDirecto, transbordoPeligra, type Opcion, type Peticion, type TramoBus } from '../../core/planificador.ts';
import { coloresDe } from '../dibujo/colores.ts';
import { viajeDe } from '../../core/seguimiento.ts';
import { usarDirecto } from '../estado/directo.ts';
import { abrirParada, avanzar, ENLACE_VIAJE, enlaceParada } from '../estado/ruta.ts';
import { seguido, seguir } from '../estado/seguimiento.ts';
import { usarTextos, type Traductor } from '../i18n/index.ts';
import type { Parada } from '../../core/tipos.ts';
import { Cifras } from './Cifras.tsx';
import { Placa } from './Placa.tsx';
import { diaDe } from './vista.ts';
import './propuesta.css';

const CON_DIRECTO = 3600; // la fuente solo trae los buses de la próxima hora
const VIAJE_LARGO = 5400; // después de salir, se sigue mirando este rato

const minutos = (s: number) => Math.max(1, Math.round(s / 60));

/** De lo que se lee en pantalla: 12:05 a 12:31 son 26 min, aunque por los segundos salgan 25 y medio. */
function duracion({ sale, llega }: Opcion, t: Traductor): string {
  return enPalabras(Math.floor(llega / 60) - Math.floor(sale / 60), t);
}

function enPalabras(total: number, t: Traductor): string {
  if (total && total % 60 === 0) return t('ir.duracion_horas', { h: total / 60 });
  return total < 60 ? t('ir.duracion_min', { m: total }) : t('ir.duracion_h', { h: Math.floor(total / 60), m: total % 60 });
}

/** "Sal en 5 min", con la hora del horario. Nada si falta mucho o si ya se ha salido. */
function cuentaAtras(sale: number, ahora: number, t: Traductor): string {
  const falta = Math.floor(sale / 60) - Math.floor(ahora / 60);
  if (falta < 0 || falta > 60) return '';
  return falta === 0 ? t('ir.sal_ya') : t('ir.sal_en', { n: falta });
}

interface PropiedadesPropuesta {
  indice: Indice;
  opcion: Opcion;
  modo: Peticion['modo'];
  abierta: boolean;
  destino: string;
  ahora: number;
  alAbrir: () => void;
}

/** Una forma de llegar. Abierta enseña los pasos y sigue sus buses en directo. */
export function Propuesta({ indice, opcion, modo, abierta, destino, ahora, alAbrir }: PropiedadesPropuesta) {
  const t = usarTextos();
  const sale = horaCorta(opcion.sale);
  const llega = horaCorta(opcion.llega);
  const dura = duracion(opcion, t);
  const dia = diaDe(opcion.sale, ahora, t);
  const enBus = opcion.tramos.some((x) => x.tipo === 'bus');
  const motivos = enBus ? opcion.motivos.map((m) => t(m === 'antes' && modo === 'llegar' ? 'ir.sale_despues' : `ir.${m}`)) : [t('ir.a_pie')];
  const falta = cuentaAtras(opcion.sale, ahora, t);
  const como = opcion.tramos.map((x) => (x.tipo === 'bus' ? t('comun.linea', { linea: x.linea.nombre }) : t('ir.leer_andar', { n: minutos(x.llega - x.sale) }))).join(', ');
  return (
    <li className="propuesta">
      <button type="button" className="propuesta-titulo" aria-expanded={abierta} onClick={alAbrir}>
        <span className="oculto">
          {dia && `${dia}. `}
          {t('ir.leer', { sale, llega, duracion: dura, como })}. {[falta, ...motivos].filter(Boolean).join(', ')}
        </span>
        <span className="propuesta-horas" aria-hidden="true">
          <Cifras texto={sale} alto={34} />
          <svg viewBox="0 0 24 24" width="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12 H20 M14 6 L20 12 L14 18" />
          </svg>
          <Cifras texto={llega} alto={34} />
          <span className="propuesta-duracion">{dura}</span>
        </span>
        {/* Cada parte ocupa lo que dura; los huecos son esperas */}
        <span className="propuesta-tira" aria-hidden="true">
          {opcion.tramos.map((x, i) => {
            const dura = x.llega - x.sale;
            const espera = x.sale - (opcion.tramos[i - 1]?.llega ?? x.sale);
            return (
              <Fragment key={i}>
                {espera > 0 && <span style={{ flexGrow: espera }} />}
                <span className={x.tipo === 'bus' ? 'propuesta-bus' : 'propuesta-pie'} style={{ flexGrow: dura }}>
                  {x.tipo === 'bus' ? <Placa linea={x.linea} /> : <>{Andante}{minutos(dura)}</>}
                </span>
              </Fragment>
            );
          })}
        </span>
        <span className="propuesta-resumen" aria-hidden="true">
          {falta && <strong>{falta}</strong>}
          <span className="propuesta-motivos">{[dia, ...motivos].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      {abierta && enBus && <Seguir indice={indice} opcion={opcion} destino={destino} ahora={ahora} />}
      {abierta && (
        <ol className="pasos">
          {opcion.tramos.map((x, i) => {
            const siguiente = opcion.tramos[i + 1];
            if (x.tipo === 'andar') {
              return (
                <li key={i} className="paso">
                  {i === 0 && <span className="paso-hora">{horaCorta(x.sale)}</span>}
                  <p>{t('ir.anda_hasta', { n: minutos(x.llega - x.sale), lugar: siguiente?.tipo === 'bus' ? siguiente.sube[1] : destino })}</p>
                  <p className="paso-nota">{distancia(x.metros, t)}</p>
                </li>
              );
            }
            const anterior = opcion.tramos.slice(0, i).filter((y) => y.tipo === 'bus').at(-1);
            const previo = opcion.tramos[i - 1];
            return <PasoBus key={i} tramo={x} anterior={anterior} andar={previo?.tipo === 'andar' ? previo.llega - previo.sale : 0} ahora={ahora} />;
          })}
          <Final opcion={opcion} destino={destino} ahora={ahora} />
        </ol>
      )}
      {abierta && enBus && (
        <div className="propuesta-botones">
          <Compartir opcion={opcion} destino={destino} />
        </div>
      )}
    </li>
  );
}

const Andante = (
  <svg viewBox="0 0 24 24" width="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="13" cy="4" r="1.6" fill="currentColor" />
    <path d="M12.5 9 L11 14.5 L14.5 17 L15.5 21.5 M11 14.5 L8 21.5 M12.5 9 L8.5 11 L7.5 14 M12.5 9 L15 12 L18 12.5" />
  </svg>
);

/** Solo si el viaje empieza pronto: más de 3 h antes no tiene sentido seguirlo. */
function Seguir({ indice, opcion, destino, ahora }: { indice: Indice; opcion: Opcion; destino: string; ahora: number }) {
  const t = usarTextos();
  const siguiendo = seguido.usar()?.clave === opcion.clave;
  if (!siguiendo && !viajeDe(indice, opcion, ahora)) return null;
  return (
    <button type="button" className="propuesta-seguir pildora pildora-llena pulsa" onClick={() => (siguiendo ? avanzar(ENLACE_VIAJE) : seguir(indice, opcion, destino))}>
      {t(siguiendo ? 'viaje.ver' : 'viaje.seguir')}
    </button>
  );
}

function Compartir({ opcion, destino }: { opcion: Opcion; destino: string }) {
  const t = usarTextos();
  const [copiado, ponerCopiado] = useState(false);
  const compartir = async () => {
    const text = [
      t('ir.comparto', { lugar: destino, sale: horaCorta(opcion.sale), llega: horaCorta(opcion.llega) }),
      ...opcion.tramos.flatMap((x) =>
        x.tipo === 'bus' ? [t('ir.comparto_bus', { sale: horaCorta(x.sale), linea: x.linea.nombre, sube: x.sube[1], baja: x.baja[1], llega: horaCorta(x.llega) })] : [],
      ),
    ].join('\n');
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      ponerCopiado(true);
    } catch {
      // Se ha cerrado el menú de compartir, o el navegador no deja copiar.
    }
  };
  return (
    <>
      <button type="button" className="pildora pulsa" onClick={() => void compartir()}>
        {t(copiado ? 'ir.copiado' : 'ir.compartir')}
      </button>
      <span role="status" className="oculto">{copiado && t('ir.copiado')}</span>
    </>
  );
}

const distancia = (m: number, t: Traductor) =>
  m < 1000 ? t('ir.metros', { n: Math.max(10, Math.round(m / 10) * 10) }) : t('ir.km', { n: (m / 1000).toFixed(1).replace('.', ',') });

const conDirecto = (tramo: TramoBus, ahora: number) => tramo.sale - ahora < CON_DIRECTO && ahora - tramo.sale < VIAJE_LARGO;

/** La llegada, movida lo que se retrase o adelante el último bus. */
function Final({ opcion, destino, ahora }: { opcion: Opcion; destino: string; ahora: number }) {
  const t = usarTextos();
  const ultimo = opcion.tramos.filter((x) => x.tipo === 'bus').at(-1);
  const directo = usarDirecto(ultimo && conDirecto(ultimo, ahora) ? ultimo.baja[0] : null);
  const baja = ultimo && horaEnDirecto(directo.llegadas, ultimo, ultimo.llega);
  return (
    <li className="paso paso-fin">
      <span className="paso-hora">{horaCorta(ultimo && baja != null ? opcion.llega + baja - ultimo.llega : opcion.llega)}</span>
      <p>{t('ir.llegas', { lugar: destino })}</p>
    </li>
  );
}

function PasoBus({ tramo, anterior, andar, ahora }: { tramo: TramoBus; anterior: TramoBus | undefined; andar: number; ahora: number }) {
  const t = usarTextos();
  const cerca = conDirecto(tramo, ahora);
  const enSube = usarDirecto(cerca ? tramo.sube[0] : null);
  const enBaja = usarDirecto(cerca ? tramo.baja[0] : null);
  const enCambio = usarDirecto(cerca && anterior ? anterior.baja[0] : null);
  const sube = horaEnDirecto(enSube.llegadas, tramo, tramo.sale);
  const baja = horaEnDirecto(enBaja.llegadas, tramo, tramo.llega);
  const llegaAntes = anterior && horaEnDirecto(enCambio.llegadas, anterior, anterior.llega);
  // Si no se sabe nada nuevo de ninguno de los dos, vale lo calculado con el horario.
  const peligra = anterior && (llegaAntes != null || sube !== null) && transbordoPeligra(llegaAntes ?? anterior.llega, andar, sube ?? tramo.sale);
  const espera = anterior ? (sube ?? tramo.sale) - (llegaAntes ?? anterior.llega) - andar : 0;
  const directo = sube !== null || baja !== null;
  const estado =
    directo ? t('comun.directo')
    : cerca && enSube.estado === 'sin-conexion' ? t('comun.sin_conexion')
    : cerca && enSube.estado === 'caido' ? t('comun.sin_directo')
    : t('comun.previsto');
  const { fondo, letra } = coloresDe(tramo.linea);
  return (
    <li className="paso">
      <span className="paso-hora">{horaCorta(sube ?? tramo.sale)}</span>
      <p>{conParada((parada) => t('ir.sube', { parada }), tramo.sube)}</p>
      {espera >= 60 && <p className="paso-nota">{t('ir.espera', { tiempo: enPalabras(Math.round(espera / 60), t) })}</p>}
      {sube !== null && horaCorta(sube) !== horaCorta(tramo.sale) && <p className="paso-nota">{t('ir.segun_horario', { hora: horaCorta(tramo.sale) })}</p>}
      {peligra && <p className="paso-aviso">{t('ir.peligra')}</p>}
      <div className="paso-bloque" style={directo ? { background: fondo, borderColor: fondo, borderStyle: 'solid', color: letra } : undefined}>
        <Placa linea={tramo.linea} hueca={directo} grande />
        <span className="paso-textos">
          <span className="paso-destino">{tramo.destino}</span>
          <span className="paso-estado">
            {estado} · {tramo.paradas === 1 ? t('ir.una_parada') : t('ir.paradas', { n: tramo.paradas })}
          </span>
        </span>
      </div>
      <span className="paso-hora">{horaCorta(baja ?? tramo.llega)}</span>
      <p>{conParada((parada) => t('ir.baja', { parada }), tramo.baja)}</p>
      {baja !== null && horaCorta(baja) !== horaCorta(tramo.llega) && <p className="paso-nota">{t('ir.segun_horario', { hora: horaCorta(tramo.llega) })}</p>}
    </li>
  );
}

/** "Sube en ___", con la parada como enlace a sus próximos buses. */
function conParada(escribir: (hueco: string) => string, [id, nombre]: Parada): ReactNode {
  const [antes, despues] = escribir('|').split('|');
  return (
    <>
      {antes}
      <a
        className="paso-parada"
        href={enlaceParada(id)}
        onClick={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          abrirParada(id);
        }}
      >
        {nombre}
      </a>
      {despues}
    </>
  );
}
