import { useLayoutEffect } from 'react';
import { Navegacion } from './componentes/Navegacion.tsx';
import { idioma, tema } from './estado/ajustes.ts';
import { cargarHorario, usarHorario } from './estado/horario.ts';
import { usarRuta } from './estado/ruta.ts';
import { usarTextos } from './i18n/index.ts';
import { Inicio } from './pantallas/Inicio.tsx';
import { Mas } from './pantallas/Mas.tsx';
import { Parada } from './pantallas/Parada.tsx';

export function App() {
  const t = usarTextos();
  const ruta = usarRuta();
  const { estado, indice } = usarHorario();
  const lengua = idioma.usar();
  const aspecto = tema.usar();

  useLayoutEffect(() => {
    document.documentElement.lang = lengua;
    document.documentElement.dataset.tema = aspecto;
  }, [lengua, aspecto]);

  if (!indice) {
    return (
      <main className="pantalla" style={{ display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 16 }}>
        <p role="status">{t(estado === 'error' ? 'comun.sin_horario' : 'comun.cargando')}</p>
        {estado === 'error' && (
          <button type="button" className="pildora pulsa" onClick={() => void cargarHorario()}>
            {t('comun.reintentar')}
          </button>
        )}
      </main>
    );
  }

  const parada = ruta.pantalla === 'paradas' ? ruta.parada : null;
  return (
    <>
      {/* El inicio sigue debajo mientras se mira una parada, para volver al mismo sitio de la lista. */}
      <div inert={parada !== null}>{ruta.pantalla === 'mas' ? <Mas indice={indice} /> : <Inicio indice={indice} />}</div>
      <Parada stopId={parada} indice={indice} />
      <Navegacion actual={ruta.pantalla} />
    </>
  );
}
