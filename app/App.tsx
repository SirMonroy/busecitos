import { useLayoutEffect } from 'react';
import { Burbuja } from './componentes/Burbuja.tsx';
import { Espera, Fallo, Protegida } from './componentes/Estados.tsx';
import { Navegacion } from './componentes/Navegacion.tsx';
import { idioma, tema } from './estado/ajustes.ts';
import { cargarHorario, usarHorario } from './estado/horario.ts';
import { usarRuta } from './estado/ruta.ts';
import { usarTextos } from './i18n/index.ts';
import { Favoritas } from './pantallas/Favoritas.tsx';
import { Inicio } from './pantallas/Inicio.tsx';
import { IrA } from './pantallas/IrA.tsx';
import { Linea } from './pantallas/Linea.tsx';
import { Mapa } from './pantallas/Mapa.tsx';
import { Mas } from './pantallas/Mas.tsx';
import { Parada } from './pantallas/Parada.tsx';
import { Viaje } from './pantallas/Viaje.tsx';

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

  // Cada pestaña empieza por arriba. Al cerrar una parada no cambia de pestaña, y se vuelve al mismo sitio.
  useLayoutEffect(() => void scrollTo(0, 0), [ruta.pantalla, ruta.linea, ruta.viaje]);

  if (!indice) {
    return estado === 'error' ? (
      <Fallo titulo={t('comun.sin_horario')} texto={t('comun.sin_horario_ayuda')} boton={t('comun.reintentar')} alPulsar={() => void cargarHorario()} />
    ) : (
      <>
        <Espera texto={t('comun.cargando')} />
        <Navegacion actual={ruta.pantalla} />
      </>
    );
  }

  const { pantalla, parada, bus, editar, linea, viaje } = ruta;
  return (
    <Protegida
      donde={location.hash}
      siFalla={<Fallo titulo={t('comun.fallo')} texto={t('comun.fallo_ayuda')} boton={t('comun.recargar')} alPulsar={() => location.reload()} />}
      siempre={
        <>
          {(!viaje || parada !== null) && <Burbuja indice={indice} />}
          <Navegacion actual={pantalla} />
        </>
      }
    >
      {/* La pantalla sigue debajo mientras se mira una parada, para volver al mismo sitio. */}
      <div inert={parada !== null}>
        {pantalla === 'favoritas' ? <Favoritas indice={indice} />
        : pantalla === 'mapa' ? <Mapa indice={indice} tapado={parada !== null} />
        : viaje ? <Viaje indice={indice} />
        : pantalla === 'ir' ? <IrA indice={indice} editar={editar} />
        : linea ? <Linea key={linea} id={linea} horario={indice.horario} />
        : pantalla === 'mas' ? <Mas indice={indice} />
        : <Inicio indice={indice} />}
      </div>
      <Parada stopId={parada} recorrido={bus} indice={indice} />
    </Protegida>
  );
}
