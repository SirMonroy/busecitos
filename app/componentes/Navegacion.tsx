import { quieto } from '../dibujo/anima.ts';
import type { Ruta } from '../estado/ruta.ts';
import { usarTextos } from '../i18n/index.ts';
import { Icono } from './Icono.tsx';
import './navegacion.css';

const PESTANAS = [
  { pantalla: 'paradas', texto: 'menu.paradas', enlace: '#/', dibujo: 'M12 21 V12.5 M12 12.5 A4.75 4.75 0 1 1 12 3 A4.75 4.75 0 1 1 12 12.5 M8.5 21 H15.5' },
  { pantalla: 'favoritas', texto: 'menu.favoritas', enlace: '#/favoritas', dibujo: 'M12 3.5 L14.6 8.9 L20.5 9.7 L16.2 13.8 L17.3 19.7 L12 16.8 L6.7 19.7 L7.8 13.8 L3.5 9.7 L9.4 8.9 Z' },
  { pantalla: 'mapa', texto: 'menu.mapa', enlace: '#/mapa', dibujo: 'M3.5 6.5 L9 4 L15 6.5 L20.5 4 V17.5 L15 20 L9 17.5 L3.5 20 Z M9 4 V17.5 M15 6.5 V20' },
  { pantalla: 'ir', texto: 'menu.ir', enlace: '#/ir', dibujo: 'M5 20 V13 A4 4 0 0 1 9 9 H19 M14.5 4.5 L19 9 L14.5 13.5' },
  { pantalla: 'mas', texto: 'menu.mas', enlace: '#/mas', dibujo: 'M4 7 H20 M4 12 H20 M4 17 H20' },
] as const;

/** Tocar la pestaña en la que ya se está sube al principio, como en las demás apps del móvil. */
const subir = () => scrollTo({ top: 0, behavior: quieto() ? 'auto' : 'smooth' });

export function Navegacion({ actual }: { actual: Ruta['pantalla'] }) {
  const t = usarTextos();
  return (
    <nav className="menu" aria-label={t('menu.nombre')}>
      {PESTANAS.map((p) => (
        <a
          key={p.pantalla}
          className="menu-pestana pulsa"
          href={p.enlace}
          aria-current={p.pantalla === actual ? 'page' : undefined}
          onClick={p.pantalla === actual ? subir : undefined}
        >
          <Icono d={p.dibujo} />
          <span>{t(p.texto)}</span>
        </a>
      ))}
    </nav>
  );
}
