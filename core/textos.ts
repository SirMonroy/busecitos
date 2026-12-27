/** Cambia {nombre} por su dato. */
export const rellenar = (texto: string, datos: Record<string, string | number> = {}): string => texto.replace(/\{(\w+)\}/g, (_, d: string) => String(datos[d]));
