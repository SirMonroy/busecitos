import { useEffect, useMemo, useState } from 'react';
import { aInstante, enMadrid, horaCorta } from '../../core/fechas.ts';
import type { Indice } from '../../core/horario.ts';
import { crearRed, planificar } from '../../core/planificador.ts';
import { ElegirLugar } from '../componentes/ElegirLugar.tsx';
import { Opciones } from '../componentes/Opciones.tsx';
import { Propuesta } from '../componentes/Propuesta.tsx';
import { idioma } from '../estado/ajustes.ts';
import { usarAhora } from '../estado/reloj.ts';
import { avanzar, type Extremo } from '../estado/ruta.ts';
import { pedirUbicacion, usarUbicacion } from '../estado/ubicacion.ts';
import { ahoraMismo, andarMaximo, cambiarViaje, conPosicion, OPCIONES_ANDAR, usarViaje, type Lugar, type Viaje } from '../estado/viaje.ts';
import { fechaLarga, usarTextos } from '../i18n/index.ts';
import './ir.css';

/** Planificador: de un sitio a otro. Con "editar" se está eligiendo uno de los dos. */
export function IrA({ indice, editar }: { indice: Indice; editar: Extremo | null }) {
  usarSitioActual();
  return editar ? <ElegirLugar key={editar} extremo={editar} indice={indice} /> : <Planificador indice={indice} />;
}

/** Completa "Mi ubicación" cuando llega la posición. Después ya no la mueve: el plan no debe cambiar en marcha. */
function usarSitioActual() {
  const ubicacion = usarUbicacion();
  const { desde, hasta } = usarViaje();
  // Tras recargar, "Mi ubicación" se había elegido ya: se busca otra vez sin que haya que volver a tocarla.
  const falta = [desde, hasta].some((l) => l?.tipo === 'ubicacion' && !l.punto);
  useEffect(() => {
    if (falta && ubicacion.estado === 'apagada') pedirUbicacion();
  }, [falta, ubicacion.estado]);
  useEffect(() => {
    if (ubicacion.estado !== 'lista') return;
    const aqui: Lugar = { tipo: 'ubicacion', punto: { lat: ubicacion.lat, lon: ubicacion.lon }, vieja: null };
    // Con el permiso ya dado, lo normal es salir de donde se está.
    const origen = !desde && hasta?.tipo !== 'ubicacion' ? aqui : conPosicion(desde, ubicacion);
    const destino = conPosicion(hasta, ubicacion);
    if (origen !== desde || destino !== hasta) cambiarViaje({ desde: origen, hasta: destino });
  }, [ubicacion, desde, hasta]);
}

function Planificador({ indice }: { indice: Indice }) {
  const t = usarTextos();
  const ubicacion = usarUbicacion();
  const viaje = usarViaje();
  const { desde, hasta } = viaje;
  const nombre = (l: Lugar | null) => (!l ? t('ir.elegir') : l.tipo === 'ubicacion' ? t('ir.ubicacion') : l.nombre);
  const esperando = [desde, hasta].some((l) => l?.tipo === 'ubicacion' && !l.punto);
  const lugar =
    !esperando ? ''
    : ubicacion.estado === 'denegada' ? t('inicio.denegada')
    : ubicacion.estado === 'sin-senal' ? t('inicio.sin_senal')
    : t('inicio.buscando');

  return (
    <main className="pantalla ir">
      <h1>{t('ir.titulo')}</h1>
      <div className="ir-campos">
        {(['desde', 'hasta'] as const).map((extremo) => (
          <button key={extremo} type="button" className="ir-campo" onClick={() => avanzar(`#/ir/${extremo}`)}>
            <span className="ir-etiqueta">{t(`ir.${extremo}`)}</span> <span className={viaje[extremo] ? 'ir-nombre' : 'ir-nombre ir-falta'}>{nombre(viaje[extremo])}</span>
          </button>
        ))}
        <button type="button" className="ir-girar pulsa" aria-label={t('ir.girar')} onClick={() => cambiarViaje({ desde: hasta, hasta: desde })}>
          <svg viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 20 V4 M3.5 8.5 L8 4 L12.5 8.5 M16 4 V20 M11.5 15.5 L16 20 L20.5 15.5" />
          </svg>
        </button>
      </div>
      <Cuando viaje={viaje} hasta={indice.horario.hasta} />
      <p role="status" className={lugar ? 'ir-linea' : 'oculto'}>{lugar}</p>
      {desde?.punto && hasta?.punto ? <Resultados indice={indice} viaje={viaje} destino={nombre(hasta)} /> : !esperando && <p className="ir-linea">{t('ir.ayuda')}</p>}
      <Andar />
    </main>
  );
}

const dos = (n: number) => String(n).padStart(2, '0');

/** Instante <-> texto de <input type="datetime-local">, siempre en hora de Santiago. */
function aTexto(instante: number): string {
  const { fecha, segundos } = enMadrid(instante);
  return `${fecha.slice(0, 4)}-${fecha.slice(4, 6)}-${fecha.slice(6)}T${dos(Math.floor(segundos / 3600))}:${dos(Math.floor(segundos / 60) % 60)}`;
}
function deTexto(texto: string): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(texto);
  return m && aInstante(`${m[1]}${m[2]}${m[3]}`, Number(m[4]) * 3600 + Number(m[5]) * 60);
}

function Cuando({ viaje: { modo, hora }, hasta }: { viaje: Viaje; hasta: string }) {
  const t = usarTextos();
  return (
    <div className="ir-cuando">
      <Opciones
        nombre="cuando"
        titulo={t('ir.cuando')}
        sinTitulo
        opciones={[['ahora', t('ir.ahora')], ['salir', t('ir.salir')], ['llegar', t('ir.llegar')]]}
        valor={modo}
        elegir={(nuevo) => {
          // Al dejar "ahora" se propone una hora redonda; entre salir y llegar se conserva la puesta.
          const propuesta = Math.ceil(ahoraMismo() / 300) * 300 + (nuevo === 'llegar' ? 3600 : 0);
          cambiarViaje({ modo: nuevo, hora: modo === 'ahora' ? propuesta : hora });
        }}
      />
      {modo !== 'ahora' && (
        <input
          type="datetime-local"
          className="ir-hora"
          aria-label={t(`ir.hora_${modo}`)}
          value={aTexto(hora)}
          max={`${hasta.slice(0, 4)}-${hasta.slice(4, 6)}-${hasta.slice(6)}T23:59`}
          required
          onChange={(e) => {
            const nueva = deTexto(e.target.value);
            if (nueva !== null) cambiarViaje({ hora: nueva });
          }}
        />
      )}
    </div>
  );
}

function Resultados({ indice, viaje, destino }: { indice: Indice; viaje: Viaje; destino: string }) {
  const t = usarTextos();
  const lengua = idioma.usar();
  const ahora = usarAhora();
  const andar = andarMaximo.usar();
  const ubicacion = usarUbicacion();
  const { horario } = indice;
  const red = useMemo(() => crearRed(horario), [horario]);
  const { modo, hora } = viaje;
  const origenPunto = viaje.desde!.punto!;
  const destinoPunto = viaje.hasta!.punto!;
  const sentido = modo === 'llegar' ? 'llegar' : 'salir';
  // Tarda unos milisegundos: no hace falta otro hilo.
  const plan = useMemo(
    () => planificar(red, { origen: origenPunto, destino: destinoPunto, hora, modo: sentido, andarMaximo: Number(andar) * 60 }),
    [red, origenPunto, destinoPunto, hora, sentido, andar],
  );
  // Para llegar a una hora cercana puede que hubiera que haber salido ya.
  const opciones = plan.opciones.filter((o) => o.sale >= viaje.pedido - 60);
  const aPie = plan.andando && plan.andando.sale >= viaje.pedido - 60 ? plan.andando : null;
  const mejor = opciones[0];
  const apetece = aPie && aPie.andando <= Number(andar) * 60 && (!mejor || (sentido === 'salir' ? aPie.llega <= mejor.llega : aPie.sale >= mejor.sale));
  const lista = !aPie ? opciones : apetece ? [aPie, ...opciones] : [...opciones, aPie];
  const [abierta, ponerAbierta] = useState<string | null>(null); // '' = ninguna
  const visible = abierta === '' || lista.some((o) => o.clave === abierta) ? abierta : lista[0]?.clave;

  const actualizar = () => {
    const renovar = (l: Lugar | null): Lugar | null => (l?.tipo === 'ubicacion' ? { ...l, vieja: ubicacion } : l);
    cambiarViaje({ desde: renovar(viaje.desde), hasta: renovar(viaje.hasta) });
    if (viaje.desde?.tipo === 'ubicacion' || viaje.hasta?.tipo === 'ubicacion') pedirUbicacion();
  };

  const fuera = enMadrid(hora).fecha > horario.hasta;
  return (
    <section aria-label={t('ir.resultados')}>
      {modo === 'ahora' && (
        <p className="ir-calculado">
          {t('ir.calculado', { hora: horaCorta(hora) })}{' '}
          <button type="button" onClick={actualizar}>
            {t('ir.actualizar')}
          </button>
        </p>
      )}
      {plan.estado === 'mismo-sitio' ? (
        <p role="status" className="ir-linea">{t('ir.mismo_sitio')}</p>
      ) : (
        <>
          {!opciones.length && (
            <p role="status" className="ir-linea">{fuera ? t('ir.fuera_horario', { fecha: fechaLarga(horario.hasta, lengua) }) : t(plan.opciones.length ? 'ir.ya_no_llegas' : apetece ? 'ir.cerca' : 'ir.sin_ruta')}</p>
          )}
          {plan.ampliado && lista[0]?.clave === plan.opciones[0]!.clave && (
            <p role="status" className="ir-linea">{t('ir.ampliado', { pedido: andar, n: Math.round(plan.opciones[0]!.andando / 60) })}</p>
          )}
          <ul className="ir-propuestas">
            {lista.map((o) => (
              <Propuesta
                key={o.clave}
                indice={indice}
                opcion={o}
                modo={sentido}
                abierta={o.clave === visible}
                destino={destino}
                ahora={ahora}
                alAbrir={() => ponerAbierta(o.clave === visible ? '' : o.clave)}
              />
            ))}
          </ul>
          {mejor && (
            <div className="ir-otros">
              {modo !== 'ahora' && (
                <button type="button" className="pildora pulsa" onClick={() => cambiarViaje({ modo: 'llegar', hora: Math.floor((mejor.llega - 1) / 60) * 60 })}>
                  {t('ir.mas_pronto')}
                </button>
              )}
              <button type="button" className="pildora pulsa" onClick={() => cambiarViaje({ modo: 'salir', hora: Math.floor(Math.min(...opciones.map((o) => o.sale)) / 60) * 60 + 60 })}>
                {t('ir.mas_tarde')}
              </button>
            </div>
          )}
          <p className="ir-linea ir-nota">{t('ir.aproximado')}</p>
        </>
      )}
    </section>
  );
}

function Andar() {
  const t = usarTextos();
  return (
    <div className="ir-andar">
      <Opciones nombre="andar" titulo={t('ir.andar_maximo')} opciones={OPCIONES_ANDAR.map((m) => [m, m])} valor={andarMaximo.usar()} elegir={andarMaximo.poner} />
    </div>
  );
}
