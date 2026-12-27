import type { Indice } from '../../core/horario.ts';
import { usarTextos } from '../i18n/index.ts';

/** Idioma, tema, instalación y acerca de. PROVISIONAL. */
export function Mas({ indice }: { indice: Indice }) {
  const t = usarTextos();
  return (
    <main className="pantalla">
      <h1>{t('mas.titulo')}</h1>
      <p>{indice.horario.version}</p>
    </main>
  );
}
