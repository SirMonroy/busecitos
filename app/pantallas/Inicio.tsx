import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Indice } from '../../core/horario.ts';
import { paradasCercanas } from '../../core/paradas.ts';
import type { Parada } from '../../core/tipos.ts';
import { Buscador, Resultados } from '../componentes/Buscador.tsx';
import { FilaParada } from '../componentes/FilaParada.tsx';
import { idioma } from '../estado/ajustes.ts';
import { usarDirecto, type Directo } from '../estado/directo.ts';
import { favoritas } from '../estado/favoritas.ts';
import { usarRuta } from '../estado/ruta.ts';
import { pedirUbicacion, usarUbicacion } from '../estado/ubicacion.ts';
import { usarTextos } from '../i18n/index.ts';
import './Inicio.css';

const CERCANAS = 5;

/** Buscador, favoritas y paradas cercanas. */
export function Inicio({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const [texto, ponerTexto] = useState('');
  return (
    <main className="pantalla">
      <h1 className="oculto">{t('inicio.titulo')}</h1>
      <header className="inicio-cabecera">
        <img src="/icono.svg" alt="" width="48" height="48" />
        <Buscador texto={texto} alCambiar={ponerTexto} />
      </header>
      {texto.trim() ? <Resultados texto={texto} indice={indice} /> : <MisParadas indice={indice} />}
    </main>
  );
}

function MisParadas({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const tapada = usarTapada();
  const guardadas = favoritas.usar();
  const ubicacion = usarUbicacion();
  const { horario } = indice;

  const porId = useMemo(() => new Map(horario.paradas.map((p) => [p[0], p])), [horario]);
  const cerca = useMemo(
    () => (ubicacion.estado === 'lista' ? paradasCercanas(horario, ubicacion.lat, ubicacion.lon, Infinity) : []),
    [horario, ubicacion],
  );
  const lista: { parada: Parada; nota: string }[] = [
    ...guardadas.flatMap((id) => {
      const parada = porId.get(id);
      return parada ? [{ parada, nota: t('inicio.favorita') }] : [];
    }),
    ...cerca
      .filter((c) => !guardadas.includes(c.parada[0]))
      .slice(0, CERCANAS)
      .map((c) => ({ parada: c.parada, nota: t('inicio.a_metros', { n: Math.round(c.distancia) }) })),
  ];

  const [estados, ponerEstados] = useState<Record<string, Directo['estado'] | null>>({});
  const alSaber = useCallback((id: string, estado: Directo['estado'] | null) => ponerEstados((e) => (e[id] === estado ? e : { ...e, [id]: estado })), []);

  const lugar =
    ubicacion.estado === 'denegada' ? t('inicio.denegada')
    : ubicacion.estado === 'sin-senal' ? t('inicio.sin_senal')
    : ubicacion.estado === 'buscando' ? t('inicio.buscando')
    : ubicacion.estado === 'lista' && !cerca.length ? t('inicio.lejos')
    : '';

  return (
    <>
      <Aviso estados={lista.map(({ parada }) => estados[parada[0]])} version={horario.version} />
      <ul>
        {lista.map(({ parada, nota }, i) => (
          <FilaParada key={parada[0]} parada={parada} nota={nota} grande={i === 0} tapada={tapada} indice={indice} alSaber={alSaber} />
        ))}
      </ul>
      {!lista.length && ubicacion.estado !== 'buscando' && (
        <div className="inicio-vacio">
          <h2>{t('inicio.vacio_titulo')}</h2>
          <p>{t('inicio.vacio')}</p>
        </div>
      )}
      <p role="status" className={lugar ? 'inicio-linea' : 'oculto'}>{lugar}</p>
      <div className="inicio-pie">
        {ubicacion.estado !== 'lista' && ubicacion.estado !== 'buscando' && (
          <button type="button" className={lista.length ? 'pildora pulsa' : 'pildora pildora-llena pulsa'} onClick={pedirUbicacion}>
            {t('inicio.cercanas')}
          </button>
        )}
        {!matchMedia('(display-mode: standalone)').matches && (
          <a className="inicio-instalar" href="#/mas">
            {t('inicio.instalar')}
          </a>
        )}
      </div>
    </>
  );
}

/** Dice arriba que no hay directo. Si alguna parada sí lo tiene, el problema no es general y no se dice nada. */
function Aviso({ estados, version }: { estados: (Directo['estado'] | null | undefined)[]; version: string }) {
  const t = usarTextos();
  const lengua = idioma.usar();
  const sinConexion = usarDirecto(null).estado === 'sin-conexion';
  let aviso = '';
  if (!estados.includes('bien')) {
    if (sinConexion) {
      const fecha = new Intl.DateTimeFormat(lengua, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(version));
      aviso = `${t('comun.sin_conexion')}. ${t('inicio.guardado', { fecha })}`;
    } else if (estados.includes('caido')) aviso = `${t('comun.sin_directo')}. ${t('inicio.segun_horario')}`;
  }
  return <p role="status" className={aviso ? 'inicio-linea inicio-aviso' : 'oculto'}>{aviso}</p>;
}

/**
 * Si hay una parada abierta encima del inicio. Tarda un poco en decir que sí, para que los colores no se apaguen
 * mientras el cartel todavía está creciendo.
 */
function usarTapada(): boolean {
  const ruta = usarRuta();
  const abierta = ruta.pantalla === 'paradas' && ruta.parada !== null;
  const [tapada, ponerTapada] = useState(abierta);
  useEffect(() => {
    if (!abierta) return ponerTapada(false);
    const espera = setTimeout(() => ponerTapada(true), 600);
    return () => clearTimeout(espera);
  }, [abierta]);
  return abierta && tapada;
}
