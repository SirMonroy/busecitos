import type { ReactNode } from 'react';
import type { Indice } from '../../core/horario.ts';
import { idioma, tema, type Idioma, type Tema } from '../estado/ajustes.ts';
import { actualizarAhora, usarHayNueva } from '../estado/actualizar.ts';
import { instalar, usarInstalacion } from '../estado/instalar.ts';
import licenciaFamiljen from '../fuentes/OFL-familjen-grotesk.txt?no-inline';
import licenciaSofia from '../fuentes/OFL-sofia-sans.txt?no-inline';
import { usarTextos, type Clave } from '../i18n/index.ts';
import './mas.css';

const ENLACES = {
  'buses-compostela': 'https://github.com/buses-compostela/buses-compostela.github.io',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/deed.es',
  GitHub: 'https://github.com/SirMonroy/busecitos',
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
  const dia = (fecha: string) =>
    new Date(fecha.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')).toLocaleDateString([lengua, 'es'], { dateStyle: 'long', timeZone: 'UTC' });

  return (
    <main className="pantalla mas">
      <h1>{t('mas.titulo')}</h1>
      {hayNueva && (
        <section>
          <h2>{t('mas.version_nueva')}</h2>
          <button type="button" className="pildora pildora-llena pulsa" onClick={actualizarAhora}>
            {t('mas.actualizar')}
          </button>
        </section>
      )}
      <Instalar />
      <Opciones nombre="idioma" titulo={t('mas.idioma')} opciones={IDIOMAS} valor={lengua} elegir={idioma.poner} />
      <Opciones nombre="tema" titulo={t('mas.tema')} opciones={TEMAS} valor={aspecto} elegir={tema.poner} />
      <section>
        <h2>{t('mas.acerca')}</h2>
        <p>{t('mas.horario', { version: dia(version), desde: dia(desde), hasta: dia(hasta) })}</p>
        <p>{conEnlaces(t('mas.atribucion'))}</p>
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
        <ol className="mas-pasos">
          <Paso dibujo="M12 15 V3 M7.5 7.5 L12 3 L16.5 7.5 M8 10.5 H5.5 V21 H18.5 V10.5 H16">{t('mas.iphone_compartir')}</Paso>
          <Paso dibujo="M4 4 H20 V20 H4 Z M12 8 V16 M8 12 H16">{t('mas.iphone_anadir')}</Paso>
          <Paso dibujo="M5 12.5 L10 17.5 L19.5 7">{t('mas.iphone_confirmar')}</Paso>
        </ol>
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

interface PropiedadesOpciones<T extends string> {
  nombre: string;
  titulo: string;
  opciones: [T, Clave][];
  valor: T;
  elegir: (valor: T) => void;
}

function Opciones<T extends string>({ nombre, titulo, opciones, valor, elegir }: PropiedadesOpciones<T>) {
  const t = usarTextos();
  return (
    <fieldset>
      <legend>{titulo}</legend>
      <div className="mas-opciones">
        {opciones.map(([id, texto]) => (
          <label key={id} className="pulsa" lang={nombre === 'idioma' ? id : undefined}>
            <input type="radio" name={nombre} className="oculto" checked={id === valor} onChange={() => elegir(id)} />
            {t(texto)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Convierte en enlaces los nombres de ENLACES que aparecen en un texto. */
function conEnlaces(texto: string): ReactNode[] {
  return texto.split(new RegExp(`(${Object.keys(ENLACES).join('|')})`)).map((trozo, i) =>
    trozo in ENLACES ? (
      <a key={i} href={ENLACES[trozo as keyof typeof ENLACES]} target="_blank">
        {trozo}
      </a>
    ) : (
      trozo
    ),
  );
}
