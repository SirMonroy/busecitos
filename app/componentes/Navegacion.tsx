import type { Ruta } from '../estado/ruta.ts';
import { usarTextos } from '../i18n/index.ts';
import './navegacion.css';

// "Ir a" se añade cuando exista (fase 4).
const PESTANAS = [
  { pantalla: 'paradas', texto: 'menu.paradas', enlace: '#/' },
  { pantalla: 'favoritas', texto: 'menu.favoritas', enlace: '#/favoritas' },
  { pantalla: 'mapa', texto: 'menu.mapa', enlace: '#/mapa' },
  { pantalla: 'mas', texto: 'menu.mas', enlace: '#/mas' },
] as const;

export function Navegacion({ actual }: { actual: Ruta['pantalla'] }) {
  const t = usarTextos();
  return (
    <nav className="menu" aria-label={t('menu.nombre')}>
      {PESTANAS.map((p) => (
        <a key={p.pantalla} className="menu-pestana pulsa" href={p.enlace} aria-current={p.pantalla === actual ? 'page' : undefined}>
          {t(p.texto)}
        </a>
      ))}
    </nav>
  );
}
