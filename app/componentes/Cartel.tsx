import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { minutosHasta, type Proximo } from '../../core/llegadas.ts';
import { anima, quieto, suave } from '../dibujo/anima.ts';
import { CINTA, colocar, giroRueda, ONDA, sitioDe, type Sitio } from '../dibujo/carretera.ts';
import { cifras } from '../dibujo/cifras.ts';
import { coloresDe, contraste } from '../dibujo/colores.ts';
import type { Directo } from '../estado/directo.ts';
import { usarTextos, type Traductor } from '../i18n/index.ts';
import { vistaDe } from './vista.ts';
import './cartel.css';

export interface PropiedadesCartel {
  nombre: string; // de la parada
  nota?: string; // la distancia, en inicio
  bus: Proximo;
  ahora: number;
  directo: Directo['estado'];
  modo: 'inicio' | 'parada'; // en inicio va recortado a 300 de alto; en la parada, entero (490)
}

const FUERZA = 3.7; // cuánto ondulan las cifras en reposo
const FASE = 0.6;

/** Cartel grande de un bus. Al cambiar de bus, el nuevo sube como una ola por encima del anterior. */
export function Cartel({ nombre, nota, bus, ahora, directo, modo }: PropiedadesCartel) {
  // Casi siempre hay una capa. Mientras sube la ola hay dos, o más si se elige otro bus a medias.
  const [capas, setCapas] = useState([{ id: 0, bus }]);
  const ultima = capas.at(-1)!;
  if (ultima.bus !== bus) {
    setCapas(ultima.bus.clave === bus.clave ? [...capas.slice(0, -1), { id: ultima.id, bus }] : [...capas, { id: ultima.id + 1, bus }]);
  }
  const quitarTapadas = useCallback((id: number) => setCapas((c) => c.filter((x) => x.id >= id)), []);

  const Nombre = modo === 'parada' ? 'h1' : 'span';
  return (
    <div className={`cartel cartel-${modo}${nota ? ' cartel-con-nota' : ''}`}>
      <Nombre
        className={`cartel-nombre cartel-tinte ${enDosLineas(nombre) ? 'cartel-nombre-largo' : nombre.length > 25 ? 'cartel-nombre-medio' : ''}`}
        style={{ color: tintaDe(bus) }}
      >
        {nombre}
      </Nombre>
      {nota && (
        <span className="cartel-nota cartel-tinte" style={{ color: tintaDe(bus) }}>
          {nota}
        </span>
      )}
      {capas.map((c) => (
        <Capa key={c.id} id={c.id} bus={c.bus} ahora={ahora} directo={directo} tapada={c.id !== ultima.id} alTapar={quitarTapadas} />
      ))}
    </div>
  );
}

/** Los nombres más largos ocupan dos líneas en el detalle. */
export const enDosLineas = (nombre: string) => nombre.length > 33;

/** Color de lo que se escribe encima del cartel de ese bus. */
export const tintaDe = (bus: Proximo) => (bus.directo ? coloresDe(bus.linea).letra : 'var(--tinta)');

const PACIENCIA = 600; // ms: con buena conexión el directo llega antes, y no hace falta decir nada

/** Si el directo se está haciendo esperar. */
function usarBuscando(directo: Directo['estado']): boolean {
  const [tarda, ponerTarda] = useState(false);
  useEffect(() => {
    if (directo !== 'cargando') return;
    const espera = setTimeout(() => ponerTarda(true), PACIENCIA);
    return () => {
      clearTimeout(espera);
      ponerTarda(false);
    };
  }, [directo]);
  return tarda && directo === 'cargando';
}

function estadoDe(bus: Proximo, dia: string, directo: Directo['estado'], buscando: boolean, t: Traductor): string {
  if (bus.directo) return t('comun.directo');
  if (buscando && !dia) return t('comun.buscando_directo');
  if (directo === 'caido') return dia ? t('parada.dia_sin_directo', { dia }) : t('comun.sin_directo');
  if (directo === 'sin-conexion') return dia ? t('parada.dia_sin_conexion', { dia }) : t('comun.sin_conexion');
  return dia ? t('parada.dia_previsto', { dia }) : t('comun.previsto');
}

function coloresCapa(bus: Proximo): CSSProperties {
  const { fondo, letra, onda } = coloresDe(bus.linea);
  if (!bus.directo) return { '--placa': fondo, '--placa-letra': letra } as CSSProperties;
  const claro = contraste(letra, '#000000') > contraste(letra, '#FFFFFF');
  return {
    '--campo': fondo, '--letra': letra, '--onda': onda, '--placa': letra, '--placa-letra': fondo,
    '--cuerpo': claro ? '#FFFFFF' : letra, '--cristal': claro ? fondo : '#FFFFFF', '--goma': claro ? '#17101A' : letra,
  } as CSSProperties;
}

const talla = (destino: string) => (destino.length > 26 ? 23 : destino.length > 19 ? 30 : 36);
const enU = (n: number) => `calc(${n} * var(--u))`;

interface PropiedadesCapa {
  id: number;
  bus: Proximo;
  ahora: number;
  directo: Directo['estado'];
  tapada: boolean;
  alTapar: (id: number) => void; // ya cubre del todo a las de debajo
}

function Capa({ id, bus, ahora, directo, tapada, alTapar }: PropiedadesCapa) {
  const t = usarTextos();
  const v = vistaDe(bus, ahora, t);
  const buscando = usarBuscando(directo);
  const vivo = bus.directo;
  const alto = vivo ? 140 : 118;
  const dibujo = useMemo(() => cifras(v.cifras, alto, vivo ? FUERZA : 0, FASE), [v.cifras, alto, vivo]);
  // Un bus previsto no se sabe dónde está: se dibuja siempre en el tramo de abajo.
  const minutos = vivo ? minutosHasta(bus.hora, ahora) : Math.min(5, minutosHasta(bus.hora, ahora));

  const capa = useRef<HTMLDivElement>(null);
  const coche = useRef<SVGGElement>(null);
  const numero = useRef<SVGPathElement>(null);
  const actual = { minutos, texto: v.cifras, vivo, alto };
  const pintado = useRef(actual); // lo último que se ha enseñado
  const enOla = useRef(false);
  const cortar = useRef(() => {}); // la animación del minuto en marcha
  const lugar = useRef<Sitio>(sitioDe(minutos)); // dónde está el bus ahora mismo, también a medio camino

  const rodar = (sitio: Sitio, falta: number) => {
    lugar.current = { lejos: sitio.lejos, x: sitio.x + falta };
    coche.current!.setAttribute('transform', colocar(lugar.current));
    coche.current!.querySelectorAll('.bus-llanta').forEach((r) => r.setAttribute('transform', `rotate(${giroRueda(falta).toFixed(1)} ${r.getAttribute('data-eje')})`));
  };

  // Entra otro bus: su color sube como una ola desde la lista y detrás llega él.
  useLayoutEffect(() => {
    if (!id) return;
    const el = capa.current!;
    const fin = () => {
      enOla.current = false;
      el.style.clipPath = '';
      el.style.opacity = '';
      alTapar(id);
    };
    if (quieto()) return anima(220, (p) => void (el.style.opacity = String(p)), fin);
    enOla.current = true;
    const u = el.clientWidth / 390;
    const h = el.clientHeight / u;
    const cortarOla = anima(760, (p) => {
      const y = h + 70 - (h + 140) * suave(p);
      const cresta = 62 * Math.sin(Math.PI * Math.min(1, p * 1.25));
      const a = cresta * Math.sin(p * 5);
      const b = cresta * Math.cos(p * 5);
      const n = (x: number) => (x * u).toFixed(1);
      el.style.clipPath = `path("M0 ${n(y + a)} C${n(110)} ${n(y - a * 1.4 - b)} ${n(250)} ${n(y + a * 1.4 + b)} ${n(390)} ${n(y - a)} V${n(h)} H0 Z")`;
      const { minutos: m, texto, vivo: enDirecto, alto: talle } = pintado.current;
      const sitio = sitioDe(m);
      rodar(sitio, (sitio.lejos ? 150 : Math.max(0, 204 - sitio.x)) * (1 - suave(Math.max(0, (p - 0.12) / 0.88))));
      if (enDirecto) numero.current!.setAttribute('d', cifras(texto, talle, FUERZA + 11 * (1 - p) ** 2, FASE + 7 * (1 - suave(p))).d);
    }, fin);
    return () => {
      cortarOla();
      enOla.current = false;
    };
  }, [id, alTapar]);

  // Cambia el minuto: la cifra ondula y el bus avanza.
  useLayoutEffect(() => {
    const antes = pintado.current;
    pintado.current = actual;
    if (antes.minutos === minutos && antes.texto === v.cifras && antes.vivo === vivo) return;
    cortar.current();
    const sitio = sitioDe(minutos);
    if (enOla.current) return; // la ola ya está dibujando lo nuevo
    if (quieto() || antes.vivo !== vivo) return rodar(sitio, 0);
    const desde = lugar.current;
    const falta = desde.lejos === sitio.lejos ? desde.x - sitio.x : sitio.lejos ? -13 : 27;
    cortar.current = anima(900, (p) => {
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      rodar(sitio, falta * (1 - e));
      if (!vivo) return;
      const golpe = Math.sin(Math.PI * Math.min(1, p / 0.75)) * (1 - p);
      numero.current!.setAttribute('d', cifras(p < 0.28 ? antes.texto : v.cifras, alto, FUERZA + 17 * golpe, FASE + 2 * Math.PI * suave(p)).d);
    });
  }, [minutos, v.cifras, vivo]);
  useLayoutEffect(() => () => cortar.current(), []);

  return (
    <div ref={capa} className={vivo ? 'capa' : 'capa capa-prevista'} style={coloresCapa(bus)} aria-hidden={tapada || undefined}>
      <div className="cartel-escena" aria-hidden="true">
        <svg viewBox="0 0 390 490">
          {vivo && <path d={ONDA} className="onda" />}
          <path d={CINTA.reves} className="cinta cinta-reves" />
          <path d={CINTA.arriba} className="cinta" />
          <path d={CINTA.abajo} className="cinta" />
          <path d="M30 443 V400" className="poste-palo" />
          <circle cx="30" cy="394" r="12" className="poste" />
          <circle cx="30" cy="394" r="4" className="poste-ojo" />
          {/* El sitio lo pone "rodar"; aquí solo el primero, para que React no lo pise a media animación. */}
          <Bus refCoche={coche} inicial={useState(() => colocar(lugar.current))[0]} />
        </svg>
      </div>
      <div className="cartel-etiquetas">
        <span className="cartel-linea">
          <span aria-hidden="true">{bus.linea.nombre}</span>
          <span className="oculto">{t('comun.linea', { linea: bus.linea.nombre })}</span>
        </span>
        <span className="cartel-estado">{estadoDe(bus, v.dia, directo, buscando, t)}</span>
      </div>
      <div className="cartel-destino" style={{ fontSize: enU(talla(bus.destino)) }}>
        {bus.destino}
      </div>
      <div className={vivo && v.cifras.length > 1 ? 'cartel-numero cartel-numero-ancho' : 'cartel-numero'}>
        <svg role="img" aria-label={v.leer} viewBox={`0 0 ${dibujo.ancho} ${alto}`} style={{ width: enU(dibujo.ancho), height: enU(alto) }}>
          <path ref={numero} d={dibujo.d} fill="currentColor" />
        </svg>
        {v.unidad && (
          <span className="cartel-unidad" aria-hidden="true">
            {v.unidad}
          </span>
        )}
      </div>
    </div>
  );
}

const TUERCAS = [[0, -3.9], [3.7, -1.2], [2.3, 3.2], [-2.3, 3.2], [-3.7, -1.2]] as const;

function Bus({ refCoche, inicial }: { refCoche: React.Ref<SVGGElement>; inicial: string }) {
  return (
    <g ref={refCoche} transform={inicial} className="bus">
      <g transform="scale(.6542)">
        <path className="bus-cuerpo" d="M4 55 V31 C4 13 11 4 28 4 H196 A14 14 0 0 1 210 18 V54 A4 4 0 0 1 206 58 H7 A3 3 0 0 1 4 55 Z" />
        <path
          className="bus-cristal"
          d="M10 34 C10 18 15 11 27 11 H38 A3 3 0 0 1 41 14 V34 A3 3 0 0 1 38 37 H13 A3 3 0 0 1 10 34 Z M50 11 H64 A3 3 0 0 1 67 14 V55 H47 V14 A3 3 0 0 1 50 11 Z M76 11 H112 A3 3 0 0 1 115 14 V34 A3 3 0 0 1 112 37 H76 A3 3 0 0 1 73 34 V14 A3 3 0 0 1 76 11 Z M124 11 H138 A3 3 0 0 1 141 14 V55 H121 V14 A3 3 0 0 1 124 11 Z M150 11 H195 A8 8 0 0 1 203 19 V34 A3 3 0 0 1 200 37 H150 A3 3 0 0 1 147 34 V14 A3 3 0 0 1 150 11 Z"
        />
        {[92, 172].map((x) => (
          <g key={x}>
            <circle className="bus-goma" cx={x} cy="58" r="12" />
            <g className="bus-llanta" data-eje={`${x} 58`}>
              <circle cx={x} cy="58" r="6.5" fill="#FFFFFF" />
              {TUERCAS.map(([dx, dy]) => (
                <circle key={`${dx} ${dy}`} cx={x + dx} cy={58 + dy} r="1.1" fill="#17101A" />
              ))}
            </g>
          </g>
        ))}
      </g>
    </g>
  );
}
