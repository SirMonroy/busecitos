import { useLayoutEffect } from 'react';
import { Navegacion } from './componentes/Navegacion.tsx';
import { idioma, tema } from './estado/ajustes.ts';
import { cargarHorario, usarHorario } from './estado/horario.ts';
import { usarRuta } from './estado/ruta.ts';
import { usarTextos } from './i18n/index.ts';
import { Favoritas } from './pantallas/Favoritas.tsx';
import { Inicio } from './pantallas/Inicio.tsx';
import { IrA } from './pantallas/IrA.tsx';
import { Mapa } from './pantallas/Mapa.tsx';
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

  const { pantalla, parada, bus, editar } = ruta;
  return (
    <>
      {/* La pantalla sigue debajo mientras se mira una parada, para volver al mismo sitio. */}
      <div inert={parada !== null}>
        {pantalla === 'favoritas' ? <Favoritas indice={indice} />
        : pantalla === 'mapa' ? <Mapa indice={indice} tapado={parada !== null} />
        : pantalla === 'ir' ? <IrA indice={indice} editar={editar} />
        : pantalla === 'mas' ? <Mas indice={indice} />
        : <Inicio indice={indice} />}
      </div>
      <Parada stopId={parada} recorrido={bus} indice={indice} />
      <Navegacion actual={pantalla} />
    </>
  );
}
