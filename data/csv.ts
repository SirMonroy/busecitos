export type Fila = Record<string, string>;

/** Lee un CSV de GTFS: campos entre comillas, comillas dobles escapadas y BOM inicial. */
export function leerCsv(texto: string): Fila[] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let entreComillas = false;
  const cerrarFila = () => {
    fila.push(campo);
    if (fila.length > 1 || fila[0] !== '') filas.push(fila);
    fila = [];
    campo = '';
  };

  for (let i = texto.charCodeAt(0) === 0xfeff ? 1 : 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (entreComillas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else entreComillas = false;
    } else if (c === '"') entreComillas = true;
    else if (c === ',') {
      fila.push(campo);
      campo = '';
    } else if (c === '\n') cerrarFila();
    else if (c !== '\r') campo += c;
  }
  if (campo !== '' || fila.length > 0) cerrarFila();

  const [cabecera, ...resto] = filas;
  if (!cabecera) return [];
  const nombres = cabecera.map((n) => n.trim());
  return resto.map((f) => Object.fromEntries(nombres.map((n, i) => [n, f[i] ?? ''])));
}
