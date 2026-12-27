import horario from '../app/public/datos/horario.json' with { type: 'json' };

// Solo nombres: procesar el horario entero no cabe en los 10 ms de CPU del plan gratuito.
export const PARADAS = new Map(horario.paradas.map(([id, nombre]) => [id as string, nombre as string]));
export const LINEAS = new Map(horario.lineas.map(({ id, nombre }) => [id, nombre]));
