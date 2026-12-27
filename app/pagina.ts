// Lo único que hacen las páginas de privacidad y de ayuda: seguir el idioma y el tema elegidos en la app. Sin esto
// se leen igual, con un idioma detrás del otro.
import { idioma, tema } from './estado/ajustes.ts';
import './estilo.css';
import './pagina.css';

const raiz = document.documentElement;
raiz.dataset.tema = tema.leer();

function ensenar(): void {
  raiz.lang = idioma.leer();
  for (const m of document.querySelectorAll('main')) m.hidden = m.lang !== raiz.lang;
  document.title = `${document.querySelector('main:not([hidden]) h1')!.textContent} · Busecitos`;
}
ensenar();

for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-idioma]')) {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    idioma.poner(a.dataset.idioma === 'gl' ? 'gl' : 'es');
    ensenar();
    scrollTo(0, 0);
  });
}
