export const responder = (dato: unknown, status = 200, cabeceras: Record<string, string> = {}) =>
  Response.json(dato, { status, headers: { 'Cache-Control': 'no-store', ...cabeceras } });
