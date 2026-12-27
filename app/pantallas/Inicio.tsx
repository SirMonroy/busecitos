import { useMemo, useState } from 'react';
import type { Indice } from '../../core/horario.ts';
import { paradasCercanas } from '../../core/paradas.ts';
import { Buscador, Recientes, Resultados } from '../componentes/Buscador.tsx';
import { ListaParadas } from '../componentes/ListaParadas.tsx';
import { favoritas, usarNombres } from '../estado/favoritas.ts';
import { usarInstalacion } from '../estado/instalar.ts';
import { recientes } from '../estado/recientes.ts';
import { pedirUbicacion, usarUbicacion } from '../estado/ubicacion.ts';
import { usarTextos } from '../i18n/index.ts';
import './Inicio.css';

const CERCANAS = 5;

/** Buscador y paradas cercanas. */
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
      {texto.trim() ? <Resultados texto={texto} indice={indice} /> : <Cercanas indice={indice} />}
    </main>
  );
}

function Cercanas({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const guardadas = favoritas.usar();
  const nombres = usarNombres();
  const ubicacion = usarUbicacion();
  const hayRecientes = recientes.usar().length > 0;
  const instalada = usarInstalacion() === 'instalada';
  const { horario } = indice;

  const cerca = useMemo(
    () => (ubicacion.estado === 'lista' ? paradasCercanas(horario, ubicacion.lat, ubicacion.lon, Infinity) : []),
    [horario, ubicacion],
  );
  // Las favoritas también salen aquí si están cerca, con su nombre.
  const lista = cerca.slice(0, CERCANAS).map(({ parada, distancia }) => ({
    parada,
    propio: guardadas.includes(parada[0]) ? nombres[parada[0]] : undefined,
    nota: t('inicio.a_metros', { n: Math.round(distancia) }),
  }));

  const lugar =
    ubicacion.estado === 'denegada' ? t('inicio.denegada')
    : ubicacion.estado === 'sin-senal' ? t('inicio.sin_senal')
    : ubicacion.estado === 'buscando' ? t('inicio.buscando')
    : ubicacion.estado === 'lista' && !cerca.length ? t('inicio.lejos')
    : '';

  return (
    <>
      <ListaParadas filas={lista} indice={indice} />
      {!lista.length && !hayRecientes && ubicacion.estado !== 'buscando' && (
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
      </div>
      <Recientes indice={indice} />
      <div className="inicio-pie">
        {!instalada && (
          <a className="inicio-instalar" href="#/mas">
            {t('inicio.instalar')}
          </a>
        )}
      </div>
    </>
  );
}
