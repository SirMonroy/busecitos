import { diaSemana, enMadrid, horaCorta, sumarDias } from '../../core/fechas.ts';
import { minutosHasta, type Proximo } from '../../core/llegadas.ts';
import type { Traductor } from '../i18n/index.ts';

/** Lo que se escribe de un bus. */
export interface Vista {
  cifras: string; // "4", "Ya" o "18:32"
  unidad: string; // "min" o nada
  dia: string; // "Mañana" o el día de la semana, si no es de hoy
  leer: string; // para lectores de pantalla
}

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'] as const;
const PRONTO = 4 * 3600; // un bus de las 00:10 visto a las 23:30 no necesita que le digan "mañana"

/** "Mañana" o el día de la semana; nada si es hoy o falta poco. */
export function diaDe(hora: number, ahora: number, t: Traductor): string {
  const hoy = enMadrid(ahora).fecha;
  const { fecha } = enMadrid(hora);
  if (fecha === hoy || hora - ahora <= PRONTO) return '';
  return fecha === sumarDias(hoy, 1) ? t('comun.manana') : t(`dias.${DIAS[diaSemana(fecha)]!}`);
}

export function vistaDe(p: Proximo, ahora: number, t: Traductor): Vista {
  if (p.directo) {
    const n = minutosHasta(p.hora, ahora);
    if (n === 0) return { cifras: t('comun.ya'), unidad: '', dia: '', leer: t('comun.leer_ya') };
    return { cifras: String(n), unidad: t('comun.min'), dia: '', leer: t(n === 1 ? 'comun.leer_minuto' : 'comun.leer_minutos', { n }) };
  }
  const hora = horaCorta(p.hora);
  const dia = diaDe(p.hora, ahora, t);
  return { cifras: hora, unidad: '', dia, leer: t('comun.leer_previsto', { hora: dia ? `${dia}, ${hora}` : hora }) };
}
