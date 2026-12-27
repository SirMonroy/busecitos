import { useEffect, useRef, type CSSProperties } from 'react';
import { horaCorta } from '../../core/fechas.ts';
import type { Indice } from '../../core/horario.ts';
import { minutosHasta } from '../../core/llegadas.ts';
import { describir, saleEn, subeEn, type BusSeguido } from '../../core/seguimiento.ts';
import { Cifras } from '../componentes/Cifras.tsx';
import { Icono } from '../componentes/Icono.tsx';
import { Placa } from '../componentes/Placa.tsx';
import { coloresDe } from '../dibujo/colores.ts';
import { usarAhora } from '../estado/reloj.ts';
import { volverA } from '../estado/ruta.ts';
import { activarAvisos, dejar, seActualiza, usarEnMarcha, type Avisos, type EnMarcha } from '../estado/seguimiento.ts';
import { usarTextos } from '../i18n/index.ts';
import './viaje.css';

/** El viaje que se sigue: qué toca ahora, las paradas que quedan y los avisos. */
export function Viaje({ indice }: { indice: Indice }) {
  const viaje = usarEnMarcha();
  return viaje ? <Siguiendo indice={indice} viaje={viaje} /> : <SinViaje />;
}

function SinViaje() {
  const t = usarTextos();
  return (
    <main className="pantalla fallo">
      <h1>{t('viaje.sin_viaje')}</h1>
      <p>{t('viaje.sin_viaje_ayuda')}</p>
      <a className="pildora pildora-llena pulsa" href="#/ir">{t('viaje.ir')}</a>
    </main>
  );
}

function Siguiendo({ indice: { horario }, viaje: { viaje, situacion: s, retrasos, destino, avisos } }: { indice: Indice; viaje: EnMarcha }) {
  const t = usarTextos();
  const ahora = usarAhora();
  const cabecera = useRef<HTMLHeadingElement>(null);
  useEffect(() => cabecera.current?.focus({ preventScroll: true }), []);

  const lineaDe = (id: string) => horario.lineas.find((l) => l.id === id);
  const parada = (id: string) => horario.paradas.find((p) => p[0] === id)?.[1] ?? id;
  const linea = lineaDe(viaje.buses[s.bus]!.linea);
  const acabado = s.fase === 'fin' || s.fase === 'perdido';
  const vivo = s.fuente === 'directo' && !acabado;
  const colores = linea && vivo ? coloresDe(linea) : null;
  const minutos = minutosHasta(s.hora, ahora);
  const grande =
    s.fase === 'abordo' ? String(s.quedan)
    : s.fase !== 'esperar' ? null
    : !vivo ? horaCorta(s.hora)
    : minutos === 0 ? t('comun.ya')
    : String(minutos);
  const dicho = describir(viaje, s, (id) => lineaDe(id)?.nombre ?? '', parada);
  const sal = saleEn(viaje, s, ahora);
  const sube = parada(subeEn(viaje.buses[s.bus]!)[0]);
  // La hora del bus ya va en grande: el título dice lo que hay que hacer.
  const [titulo, texto] =
    sal !== null ? [sal === 0 ? t('ir.sal_ya') : t('ir.sal_en', { n: sal }), t('viaje.sube', { parada: sube })]
    : s.fase === 'esperar' && !vivo ? [t('viaje.sube', { parada: sube }), linea ? t('comun.linea', { linea: linea.nombre }) : '']
    : [t(`viaje.${dicho.titulo[0]}`, dicho.titulo[1]), t(`viaje.${dicho.texto[0]}`, dicho.texto[1])];
  const fuente = { directo: t('comun.directo'), 'sin-directo': t('comun.sin_directo'), horario: t('comun.previsto') }[s.fuente];
  return (
    <main className="pantalla viaje">
      <header className={vivo ? 'viaje-cartel' : 'viaje-cartel viaje-previsto'} style={colores ? { background: colores.fondo, color: colores.letra } : undefined}>
        <div className="viaje-barra">
          <button type="button" className="viaje-volver" aria-label={t('parada.volver')} onClick={() => volverA('#/ir')}>
            <Icono d="M20 12 H4.5 M11 5 L4 12 L11 19" />
          </button>
          <h1 ref={cabecera} tabIndex={-1}>{t('viaje.hacia', { lugar: destino })}</h1>
        </div>
        <div className="viaje-ahora">
          <div>
            {!acabado && linea && <Placa linea={linea} hueca={vivo} grande />}
            <p className="viaje-titulo">{titulo}</p>
            <p>{texto}</p>
            {!acabado && <p className="viaje-fuente">{fuente}</p>}
          </div>
          {grande && (
            <div className="viaje-numero" aria-hidden="true">
              <Cifras texto={grande} alto={grande.length > 2 ? 64 : 112} fuerza={vivo ? 2.6 : 0} />
              {s.fase === 'esperar' && vivo && minutos > 0 && t('comun.min')}
            </div>
          )}
        </div>
      </header>

      {viaje.buses.map((b, i) => (
        <Bus key={i} bus={b} retraso={retrasos[i]?.segundos ?? 0} vivo={vivo && i === s.bus} actual={i === s.bus && s.fase === 'abordo'} pasado={i < s.bus || s.fase === 'fin'} ahora={ahora} indice={horario} />
      ))}
      <p className="viaje-nota">{t('viaje.aproximado')}</p>
      {!acabado && <EstadoAvisos avisos={avisos} />}
      <div className="viaje-pie">
        <button
          type="button"
          className="pildora pulsa"
          onClick={() => {
            dejar();
            volverA('#/ir');
          }}
        >
          {t(acabado ? 'viaje.cerrar' : 'viaje.parar')}
        </button>
      </div>
    </main>
  );
}

interface PropiedadesBus {
  bus: BusSeguido;
  retraso: number;
  vivo: boolean;
  actual: boolean; // se va dentro
  pasado: boolean;
  ahora: number;
  indice: Indice['horario'];
}

function Bus({ bus, retraso, vivo, actual, pasado, ahora, indice }: PropiedadesBus) {
  const t = usarTextos();
  const linea = indice.lineas.find((l) => l.id === bus.linea);
  if (!linea || pasado) return null;
  const nombre = (id: string) => indice.paradas.find((p) => p[0] === id)?.[1] ?? id;
  // Dentro del bus solo interesan las que faltan.
  const paradas = bus.paradas.filter(([, hora]) => !actual || hora + retraso > ahora);
  return (
    <section className="viaje-bus" aria-label={t('viaje.paradas', { linea: linea.nombre })} style={{ '--campo': vivo ? coloresDe(linea).fondo : undefined } as CSSProperties}>
      {!actual && bus.andar > 0 && <p className="viaje-anda">{t('viaje.anda', { n: Math.max(1, Math.round(bus.andar / 60)), parada: nombre(bus.paradas[0]![0]) })}</p>}
      <h2>
        <Placa linea={linea} grande /> {t('comun.linea', { linea: linea.nombre })}
      </h2>
      <ol className={vivo ? 'viaje-vivo' : undefined}>
        {paradas.map(([id, hora], i) => {
          const extremo = i === paradas.length - 1 || (!actual && i === 0);
          return (
            <li key={`${id} ${hora}`} className={extremo ? 'viaje-extremo' : undefined}>
              <span>{nombre(id)}</span>
              <span className="viaje-hora">{horaCorta(hora + retraso)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function EstadoAvisos({ avisos }: { avisos: Avisos }) {
  const t = usarTextos();
  const texto = avisos === 'bien' ? t(seActualiza ? 'viaje.bien_continuo' : 'viaje.bien_momentos') : t(`viaje.${avisos}`);
  return (
    <section className="viaje-avisos">
      <h2>{t('viaje.avisos')}</h2>
      <p role="status">{texto}</p>
      {(avisos === 'fallo' || avisos === 'denegado') && (
        <button type="button" className="pildora pulsa" onClick={() => void activarAvisos()}>
          {t('viaje.reintentar')}
        </button>
      )}
      {avisos === 'instalar' && <a className="pildora pulsa" href="#/mas">{t('viaje.como_instalar')}</a>}
    </section>
  );
}
