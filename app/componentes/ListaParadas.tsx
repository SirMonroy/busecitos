import { useCallback, useEffect, useState } from 'react';
import type { Indice } from '../../core/horario.ts';
import { idioma } from '../estado/ajustes.ts';
import { usarDirecto, type Directo } from '../estado/directo.ts';
import { usarRuta } from '../estado/ruta.ts';
import { fechaLarga, usarTextos } from '../i18n/index.ts';
import { FilaParada, type PropiedadesFilaParada } from './FilaParada.tsx';

export type Fila = Pick<PropiedadesFilaParada, 'parada' | 'propio' | 'nota'>;

/** Paradas con sus próximos buses, la primera en grande, y encima el aviso si no hay directo. */
export function ListaParadas({ filas, indice }: { filas: Fila[]; indice: Indice }) {
  const tapada = usarTapada();
  const [estados, ponerEstados] = useState<Record<string, Directo['estado'] | null>>({});
  const alSaber = useCallback((id: string, estado: Directo['estado'] | null) => ponerEstados((e) => (e[id] === estado ? e : { ...e, [id]: estado })), []);
  return (
    <>
      <Aviso estados={filas.map(({ parada }) => estados[parada[0]])} version={indice.horario.version} />
      <ul>
        {filas.map((fila, i) => (
          <FilaParada key={fila.parada[0]} {...fila} grande={i === 0} tapada={tapada} indice={indice} alSaber={alSaber} />
        ))}
      </ul>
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
    if (sinConexion) aviso = `${t('comun.sin_conexion')}. ${t('comun.horario_guardado', { fecha: fechaLarga(version, lengua) })}`;
    else if (estados.includes('caido')) aviso = `${t('comun.sin_directo')}. ${t('inicio.segun_horario')}`;
  }
  return <p role="status" className={aviso ? 'inicio-linea inicio-aviso' : 'oculto'}>{aviso}</p>;
}

/**
 * Si hay una parada abierta encima de la lista. Tarda un poco en decir que sí, para que los colores no se apaguen
 * mientras el cartel todavía está creciendo.
 */
function usarTapada(): boolean {
  const ruta = usarRuta();
  const abierta = ruta.parada !== null;
  const [tapada, ponerTapada] = useState(abierta);
  useEffect(() => {
    if (!abierta) return ponerTapada(false);
    const espera = setTimeout(() => ponerTapada(true), 600);
    return () => clearTimeout(espera);
  }, [abierta]);
  return abierta && tapada;
}
