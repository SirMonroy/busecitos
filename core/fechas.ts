// Fechas de servicio ("AAAAMMDD") e instantes (segundos Unix), siempre en hora de Santiago.
const ZONA = 'Europe/Madrid';
const VERANO = 7200;
const INVIERNO = 3600;

const partes = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONA, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

const medianocheUtc = (fecha: string) =>
  Date.UTC(Number(fecha.slice(0, 4)), Number(fecha.slice(4, 6)) - 1, Number(fecha.slice(6, 8))) / 1000;

/** Fecha y segundos desde las 0:00 que marca un reloj en Santiago. */
export function enMadrid(instante: number): { fecha: string; segundos: number } {
  const p: Record<string, string> = {};
  for (const { type, value } of partes.formatToParts(instante * 1000)) p[type] = value;
  return {
    fecha: `${p.year}${p.month}${p.day}`,
    segundos: Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second),
  };
}

/**
 * Instante en que un reloj de Santiago marca esa hora. Admite 24:00 o más (día siguiente).
 *
 * GTFS cuenta las horas desde "las 12:00 menos 12 h", lo que en las dos noches de cambio de hora movería una
 * hora los buses nocturnos. Aquí mandan las horas del cartel. La hora que no existe en marzo (2:30) pasa a ser
 * las 3:30, y de la que se repite en octubre se toma la primera.
 */
export function aInstante(fecha: string, segundos: number): number {
  const reloj = medianocheUtc(fecha) + segundos;
  for (const desfase of [VERANO, INVIERNO]) {
    const m = enMadrid(reloj - desfase);
    if (medianocheUtc(m.fecha) + m.segundos === reloj) return reloj - desfase;
  }
  return reloj - INVIERNO;
}

export function sumarDias(fecha: string, dias: number): string {
  return new Date((medianocheUtc(fecha) + dias * 86400) * 1000).toISOString().slice(0, 10).replaceAll('-', '');
}

/** 0 = lunes ... 6 = domingo. */
export function diaSemana(fecha: string): number {
  return (new Date(medianocheUtc(fecha) * 1000).getUTCDay() + 6) % 7;
}

/** "HH:MM" en Santiago. Trunca los segundos: el GTFS suma 30 s a los minutos del horario oficial. */
export function horaCorta(instante: number): string {
  const { segundos } = enMadrid(instante);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(Math.floor(segundos / 3600))}:${dos(Math.floor(segundos / 60) % 60)}`;
}
