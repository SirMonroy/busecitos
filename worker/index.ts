// Servidor de la app. De momento /api/* no tiene rutas; llegan en la fase 1.
export default {
  fetch(): Response {
    return Response.json({ error: 'no_encontrado' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  },
} satisfies ExportedHandler;
