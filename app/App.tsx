import { useLayoutEffect, useState } from 'react';
import { Navegacion } from './componentes/Navegacion.tsx';
import { idioma, tema } from './estado/ajustes.ts';
import { cargarHorario, usarHorario } from './estado/horario.ts';
import { usarRuta, type Ruta } from './estado/ruta.ts';
import { usarTextos } from './i18n/index.ts';
import { Inicio } from './pantallas/Inicio.tsx';
import { Mapa } from './pantallas/Mapa.tsx';
import { Mas } from './pantallas/Mas.tsx';
import { Parada } from './pantallas/Parada.tsx';

export function App() {
  const t = usarTextos();
  const ruta = usarRuta();
  const { estado, indice } = usarHorario();
  const [fondo, ponerFondo] = useState<Ruta['pantalla']>('paradas'); // la pantalla que hay debajo de una parada abierta
  const lengua = idioma.usar();
  const aspecto = tema.usar();

  useLayoutEffect(() => {
    document.documentElement.lang = lengua;
    document.documentElement.dataset.tema = aspecto;
    // La barra del sistema: index.html trae un color para cada modo, y al elegir tema manda siempre el suyo.
    for (const modo of ['light', 'dark'] as const) {
      const elegido = aspecto === (modo === 'light' ? 'claro' : 'oscuro');
      document.querySelector<HTMLMetaElement>(`#barra-${modo}`)!.media = aspecto === 'auto' ? `(prefers-color-scheme: ${modo})` : elegido ? 'all' : 'not all';
    }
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
  const debajo = parada === null ? ruta.pantalla : fondo;
  if (debajo !== fondo) ponerFondo(debajo);
  return (
    <>
      {/* El inicio o el mapa siguen debajo mientras se mira una parada, para volver al mismo sitio. */}
      <div inert={parada !== null}>
        {debajo === 'mas' ? <Mas indice={indice} /> : debajo === 'mapa' ? <Mapa indice={indice} tapado={parada !== null} /> : <Inicio indice={indice} />}
      </div>
      <Parada stopId={parada} indice={indice} />
      <Navegacion actual={debajo} />
    </>
  );
}
