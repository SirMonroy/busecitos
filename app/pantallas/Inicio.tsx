import type { Indice } from '../../core/horario.ts';
import { favoritas } from '../estado/favoritas.ts';
import { enlaceParada } from '../estado/ruta.ts';
import { usarTextos } from '../i18n/index.ts';

/** Favoritas, cercanas y buscador. PROVISIONAL: solo lista las favoritas. */
export function Inicio({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const lista = favoritas.usar();
  return (
    <main className="pantalla">
      <h1>{t('inicio.titulo')}</h1>
      <ul>
        {lista.map((id) => (
          <li key={id}>
            <a href={enlaceParada(id)}>{indice.horario.paradas.find((p) => p[0] === id)?.[1] ?? id}</a>
          </li>
        ))}
      </ul>
    </main>
  );
}
