import type { Indice } from '../../core/horario.ts';
import { proximos } from '../../core/llegadas.ts';
import { Cartel } from '../componentes/Cartel.tsx';
import { usarDirecto } from '../estado/directo.ts';
import { usarAhora } from '../estado/reloj.ts';
import { usarTextos } from '../i18n/index.ts';

/**
 * Detalle de una parada, por encima del inicio. Está siempre montado para poder animar la salida: con
 * stopId = null no hay ninguna abierta. PROVISIONAL.
 */
export function Parada({ stopId, indice }: { stopId: string | null; indice: Indice }) {
  const t = usarTextos();
  const ahora = usarAhora();
  const directo = usarDirecto(stopId);
  const parada = indice.horario.paradas.find((p) => p[0] === stopId);
  if (!stopId || !parada) return null;
  const buses = proximos(indice, stopId, ahora, directo.llegadas);
  return (
    <main className="pantalla" style={{ position: 'fixed', inset: 0, overflow: 'auto', background: 'var(--papel)' }}>
      {buses[0] ? <Cartel nombre={parada[1]} bus={buses[0]} ahora={ahora} directo={directo.estado} modo="parada" /> : <p>{t('comun.sin_buses')}</p>}
      <p>{t('parada.codigo', { codigo: stopId })}</p>
    </main>
  );
}
