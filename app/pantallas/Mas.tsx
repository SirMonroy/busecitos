import type { ReactNode } from 'react';
import { ENLACES } from '../../config.ts';
import type { Indice } from '../../core/horario.ts';
import { Leyenda, lineaDeMuestra } from '../componentes/Leyenda.tsx';
import { Opciones } from '../componentes/Opciones.tsx';
import { Placa } from '../componentes/Placa.tsx';
import { idioma, tema, type Idioma, type Tema } from '../estado/ajustes.ts';
import { actualizarAhora, usarHayNueva } from '../estado/actualizar.ts';
import { instalar, usarInstalacion } from '../estado/instalar.ts';
import { avanzar, enlaceLinea } from '../estado/ruta.ts';
import licenciaFamiljen from '../fuentes/OFL-familjen-grotesk.txt?no-inline';
import licenciaSofia from '../fuentes/OFL-sofia-sans.txt?no-inline';
import { fechaLarga, usarTextos, type Clave } from '../i18n/index.ts';
import './mas.css';

const NOMBRES = {
  'buses-compostela': ENLACES.datos,
  'CC BY-SA 4.0': ENLACES.licencia,
  CartoCiudad: ENLACES.direcciones,
  GitHub: ENLACES.codigo,
  OpenFreeMap: ENLACES.mapa,
  OpenStreetMap: ENLACES.calles,
  'Familjen Grotesk': licenciaFamiljen,
  'Sofia Sans': licenciaSofia,
};

const IDIOMAS: [Idioma, Clave][] = [['es', 'mas.castellano'], ['gl', 'mas.gallego']];
const TEMAS: [Tema, Clave][] = [['auto', 'mas.automatico'], ['claro', 'mas.claro'], ['oscuro', 'mas.oscuro']];

/** Instalación, idioma, tema y acerca de. */
export function Mas({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const lengua = idioma.usar();
  const aspecto = tema.usar();
  const hayNueva = usarHayNueva();
  const { version, desde, hasta } = indice.horario;
  const dia = (fecha: string) => fechaLarga(fecha, lengua);

  return (
    <main className="pantalla mas">
      <h1>
        {t('mas.titulo')} <span className="mas-beta">{t('mas.beta')}</span>
      </h1>
      <p>{t('mas.beta_nota')}</p>
      {hayNueva && (
        <section>
          <h2>{t('mas.version_nueva')}</h2>
          <button type="button" className="pildora pildora-llena pulsa" onClick={actualizarAhora}>
            {t('mas.actualizar')}
          </button>
        </section>
      )}
      <Instalar />
      <section>
        <h2>{t('mas.leer')}</h2>
        <Leyenda linea={lineaDeMuestra(indice.horario)} />
      </section>
      <section>
        <h2>{t('mas.lineas')}</h2>
        <ul className="mas-lineas">
          {indice.horario.lineas.map((l) => (
            <li key={l.id}>
              <a
                className="pulsa"
                href={enlaceLinea(l.id)}
                aria-label={`${t('comun.linea', { linea: l.nombre })}: ${l.recorrido}`}
                onClick={(e) => {
                  e.preventDefault();
                  avanzar(enlaceLinea(l.id));
                }}
              >
                <Placa linea={l} grande />
              </a>
            </li>
          ))}
        </ul>
      </section>
      <Opciones nombre="idioma" titulo={t('mas.idioma')} opciones={IDIOMAS.map(([id, texto]) => [id, t(texto), id])} valor={lengua} elegir={idioma.poner} />
      <Opciones nombre="tema" titulo={t('mas.tema')} opciones={TEMAS.map(([id, texto]) => [id, t(texto)])} valor={aspecto} elegir={tema.poner} />
      <section>
        <h2>{t('mas.ayuda')}</h2>
        <p>
          <a href="/ayuda.html">{t('mas.ver_ayuda')}</a>
        </p>
      </section>
      <section>
        <h2>{t('mas.acerca')}</h2>
        <p>{t('mas.horario', { version: dia(version), desde: dia(desde), hasta: dia(hasta) })}</p>
        <p>{conEnlaces(t('mas.atribucion'))}</p>
        <p>{conEnlaces(t('mas.mapa'))}</p>
        <p>{conEnlaces(t('mas.direcciones'))}</p>
        <p>{t('mas.privacidad')}</p>
        <p>
          <a href="/privacidad.html">{t('mas.ver_privacidad')}</a>
        </p>
        <p>{conEnlaces(t('mas.codigo'))}</p>
        <p>{conEnlaces(t('mas.letras'))}</p>
      </section>
    </main>
  );
}

function Instalar() {
  const t = usarTextos();
  const modo = usarInstalacion();
  if (modo === 'instalada') return null;
  return (
    <section>
      <h2>{t('mas.instalar')}</h2>
      <p>{t('mas.instalar_para')}</p>
      {modo === 'boton' && (
        <button type="button" className="pildora pildora-llena pulsa" onClick={instalar}>
          {t('mas.instalar_boton')}
        </button>
      )}
      {modo === 'menu' && <p>{t('mas.instalar_menu')}</p>}
      {modo === 'iphone' && (
        <>
          <p>{t('mas.iphone_antes')}</p>
          <ol className="mas-pasos">
            <Paso dibujo="M12 15 V3 M7.5 7.5 L12 3 L16.5 7.5 M8 10.5 H5.5 V21 H18.5 V10.5 H16">{t('mas.iphone_compartir')}</Paso>
            <Paso dibujo="M4 4 H20 V20 H4 Z M12 8 V16 M8 12 H16">{t('mas.iphone_anadir')}</Paso>
            <Paso dibujo="M5 12.5 L10 17.5 L19.5 7">{t('mas.iphone_confirmar')}</Paso>
          </ol>
        </>
      )}
    </section>
  );
}

function Paso({ dibujo, children }: { dibujo: string; children: ReactNode }) {
  return (
    <li>
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={dibujo} />
      </svg>
      <span>{children}</span>
    </li>
  );
}

/** Convierte en enlaces los nombres de NOMBRES que aparecen en un texto. */
function conEnlaces(texto: string): ReactNode[] {
  return texto.split(new RegExp(`(${Object.keys(NOMBRES).join('|')})`)).map((trozo, i) =>
    trozo in NOMBRES ? (
      <a key={i} href={NOMBRES[trozo as keyof typeof NOMBRES]} target="_blank">
        {trozo}
      </a>
    ) : (
      trozo
    ),
  );
}
