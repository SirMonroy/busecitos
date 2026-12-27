# Fase 1: reparto entre agentes

La fase 1 ("Próximos buses" de `CLAUDE.md`) se divide en cuatro piezas que se hacen a la vez y una quinta que las junta. Este archivo se borra al terminar la fase.

## Reglas para todos

- Lee `CLAUDE.md` entero antes de empezar. Escribe en castellano: código, comentarios, commits y PR.
- Parte de la rama `fase-1`, no de `main`, y abre una sola PR **contra `fase-1`**. No fusiones nada. Un cambio en `main` se publica solo en la web, así que `main` no se toca.
- Edita solo los archivos de tu pieza (tabla de abajo). Si necesitas cambiar otro, dilo en la PR en vez de hacerlo.
- Textos: añádelos a `app/i18n/es.json` **y** `app/i18n/gl.json`, solo en la sección de tu pieza (`inicio`, `parada` o `mas`). Usa los de `comun` si ya existen.
- No añadas dependencias, servicios ni permisos. Si crees que hace falta uno, pregunta.
- Nada de llamar a los servidores reales: ni en las pruebas ni para probar a mano. Hay respuestas guardadas en `fixtures/` y `pruebas/preparar.ts` lo prepara todo.
- No inventes datos. No pongas botones que no hagan nada.
- Comentarios solo donde el código no se explique solo.

### Comprobar

```
npm ci
npm run tipos       # TypeScript
npm test            # lógica (Vitest)
npm run pantallas   # construye la app y la prueba en un navegador (Playwright)
```

En la nube usa Node 24 (`export PATH=/opt/node24/bin:$PATH`). GitHub usa el 26. Las cuatro órdenes tienen que acabar bien antes de abrir la PR. Haz capturas de tus pantallas a 390 × 844, 320 × 640 y 1280 × 800, en claro y en oscuro, míralas y compáralas con `docs/estilo/`.

## Qué hay hecho

| Archivo | Qué da |
|---|---|
| `core/llegadas.ts` | `proximos()` mezcla directo y horario; `minutosHasta()`; `leerLlegadas()` valida la respuesta de la fuente |
| `core/paradas.ts` | `buscarParadas()`, `paradasCercanas()`, `metros()` |
| `core/horario.ts` | `pasosDelDia()`, `proximasSalidas()`, `lineasDeParada()` |
| `app/estado/` | `usarHorario`, `usarDirecto(stopId)`, `usarAhora`, `favoritas`, `idioma`, `tema`, `usarRuta`, `abrirParada`, `volver` |
| `app/dibujo/` | `cifras()` onduladas o rectas, `coloresDe(linea)` |
| `app/componentes/` | `Cifras`, `Placa`, `Navegacion`, `vistaDe()` (qué se escribe de un bus) |
| `app/estilo.css` | Colores, letra, `.pantalla`, `.pildora`, `.pulsa`, `.oculto`, y `--u`, la unidad de los carteles |
| `pruebas/preparar.ts` | `abrir(page, ruta, opciones)`: reloj, horario y directo de mentira |

Las pantallas y `Cartel` son provisionales: están para que todo compile.

**El diseño ya está aprobado.** No lo rediseñes. Está en `docs/estilo/*.png` y en el apartado "Estilo" de `CLAUDE.md`. `docs/estilo/prototipo.html` es su código: saca de ahí medidas, trazos y movimientos. Diferencias con el prototipo: solo hay dos pestañas (Paradas y Más) y no hay botón "Avísame", porque el mapa, "Ir a" y los avisos son de otras fases.

## Quién toca qué

| Pieza | Archivos |
|---|---|
| 1. Servidor | `worker/`, `wrangler.jsonc` |
| 2. Detalle de parada | `app/pantallas/Parada.*`, `app/componentes/Cartel.*`, `app/componentes/FilaBus.*`, archivos nuevos en `app/dibujo/`, `pruebas/parada.spec.ts` |
| 3. Inicio | `app/pantallas/Inicio.*`, `app/componentes/FilaParada.*`, `app/componentes/Buscador.*`, `app/estado/ubicacion.ts`, `pruebas/inicio.spec.ts` |
| 4. Sin conexión, instalación y Más | `app/pantallas/Mas.*`, `app/estado/horario.ts`, `app/estado/instalar.ts`, `app/estado/actualizar.ts`, `app/main.tsx`, `app/index.html`, `app/public/` (menos `datos/`), `vite.config.ts`, `pruebas/mas.spec.ts`, `pruebas/sin-conexion.spec.ts` |
| 5. Juntar | Todo, cuando las otras cuatro estén en `fase-1` |

---

## 1. Servidor del tiempo real

`GET /api/llegadas/:stopId` en `worker/index.ts`.

- Responde `RespuestaLlegadas` (`core/llegadas.ts`): `edad` son los segundos desde `last_poll` de `/health`; `llegadas` sale de `leerLlegadas()`.
- Pide a la vez las llegadas y `/health` con las direcciones y el `USER_AGENT` de `config.ts`, y un límite de 5 s. Si cualquiera de las dos falla, tarda o viene rota: `502 {"error":"sin_directo"}`. Sin `/health` no se puede saber si el directo está al día, así que no vale.
- `stopId` se valida contra la lista de paradas de `app/public/datos/horario.json`, importado una vez al arrancar. Si no está: 404. Otros métodos: 405. Otras rutas: 404.
- Caché de 10 s para no cargar al servidor de la comunidad: una copia en memoria del propio Worker y, además, `cf: { cacheTtl: 10, cacheEverything: true }` en el `fetch`. No caches errores. Al navegador, `Cache-Control: no-store`.
- No actives la "Workers Cache" nueva: haría que los archivos estáticos gastasen peticiones. Si `cf.cacheTtl` funciona en `workers.dev` solo se puede ver una vez publicado: déjalo dicho en la PR.
- Pruebas en `worker/index.test.ts` con `fetch` simulado: respuesta correcta, vacía, lenta, con error, con JSON roto, `/health` caído, `last_poll` viejo, parada inexistente, intento de colar una URL, y que dos peticiones seguidas solo llaman una vez a la fuente.

Hecho cuando: las pruebas pasan y `npx wrangler deploy --dry-run` empaqueta el Worker sin errores. No despliegues.

## 2. Detalle de parada

La pantalla más importante. `Cartel` lo usan esta pantalla (`modo="parada"`) y el inicio (`modo="inicio"`): mantén sus propiedades (`PropiedadesCartel`).

- **Cartel:** número, línea, destino, estado, carretera, bus y onda, como en `parada.png`, `parada-linea-10.png` y `parada-prevista.png`. En `inicio`, recortado a 300 de alto, como en `inicio.png`. Mide en `--u` para que valga de 320 a 480 px de ancho, con los textos nunca por debajo de 14 px.
- **Estado:** "En directo"; "Previsto"; "Sin datos en directo" si `directo` es `caido`; "Sin conexión" si es `sin-conexion`. Mientras carga, "Previsto".
- **Pantalla:** volver, nombre, código, estrella de favorita (`cambiarFavorita`, con `aria-pressed`), cartel y debajo la lista de los siguientes buses, menos el del cartel. Al tocar uno pasa al cartel y se queda elegido, por su `clave`, hasta que se vaya; entonces vuelve el primero.
- Los buses de otro día llevan el día ("Mañana, previsto"): `vistaDe()` ya lo da. Sin conexión, debajo de la lista, la fecha del horario guardado (`indice.horario.version`). Sin buses, `comun.sin_buses`. Una parada que no existe: mensaje y botón para volver.
- **Movimiento:** la tabla de `CLAUDE.md` con las curvas del prototipo. Al abrir, el cartel crece desde lo que se ha tocado (`origenDeParada()`): del cartel del inicio encaja con él, y de una fila sale como una franja en su sitio. Al volver, lo mismo al revés. Si se entra por enlace, sin animación. Todo se puede interrumpir a medias. Con `prefers-reduced-motion`, solo fundidos de 220 ms.
- La pantalla va por encima del inicio y debajo del menú (`z-index` menor que 20), con su propio desplazamiento; mientras está abierta, el fondo no se mueve. Al abrir, el foco va dentro; al cerrar, vuelve a donde estaba.
- `theme-color` toma el color del cartel mientras está abierta.

Pruebas: directo, previsto, directo caído, sin conexión, elegir otro bus, el bus elegido se va, cambia el minuto, sin buses hoy, parada inexistente, favorita que se conserva al recargar, y volver con el botón y con el atrás del navegador.

Hecho cuando: se ve como las imágenes y, con cada línea de la tabla de "Estilo", el cartel se lee bien (haz una lámina con las 20 y ponla en la PR: las líneas 2, 8, 9, 12, C1, C5, 1A, 5A y 8A aún no se han dibujado nunca).

## 3. Inicio

Como `inicio.png` e `inicio-oscuro.png`.

- Arriba, el icono y el buscador. Debajo, las paradas: primero las favoritas, en su orden, y luego hasta 5 cercanas a menos de 1 km que no sean favoritas. La primera va en grande, con `<Cartel modo="inicio">`; las demás, en filas con sus 3 próximos buses. A la derecha, "Favorita" o la distancia ("a 48 m").
- Toca una parada y se abre con `abrirParada(id, elemento, 'cartel' | 'fila')`. Que sean enlaces de verdad (`enlaceParada`), para el teclado y para abrir en otra pestaña.
- **Ubicación:** nunca pidas permiso al arrancar. Botón "Ver paradas cercanas"; si el permiso ya estaba dado, úsala directamente. Denegada, sin señal o lejos de Santiago: se dice en una línea y todo lo demás sigue funcionando. No sale del móvil ni se guarda.
- **Buscador:** `buscarParadas()` mientras se escribe, con nombre, código y placas de sus líneas. Botón de borrar. Sin resultados, se dice. Letra de 16 px o más para que el iPhone no haga zoom.
- Sin favoritas ni ubicación, el inicio explica qué hacer, sin color de línea (el color significa "en directo").
- Consulta el directo solo de las paradas que se ven en pantalla (`IntersectionObserver`): con `usarDirecto(null)` no se pregunta.
- Con el directo caído o sin conexión, una línea arriba lo dice; sin conexión, con la fecha del horario guardado.
- Los minutos de dos cifras no pueden tocar la onda ni quedar pegados a "min".
- Al final de la lista, si la app no está instalada, un enlace a "Más" para instalarla. Usa `matchMedia('(display-mode: standalone)')`.

Pruebas: con y sin favoritas, ubicación concedida, denegada y lejos, buscar sin tildes y por código, sin resultados, directo caído, sin conexión, y que las paradas fuera de pantalla no se consultan.

## 4. Sin conexión, instalación y Más

- **Horario** (`app/estado/horario.ts`, mismas funciones hacia fuera): se guarda en IndexedDB, sin librerías. Al abrir se usa el guardado al momento y a la vez se pide `/datos/horario.json`; si ha cambiado y es válido (`formato: 1` y con líneas, paradas y viajes), se guarda y se cambia en caliente, sin recargar. Repite la consulta al volver a la app si han pasado más de 6 h. Si el nuevo está roto, se conserva el anterior. Si IndexedDB no está disponible, funciona sin guardar.
- **Service worker** con `vite-plugin-pwa` (`generateSW`): guarda la app (HTML, JS, CSS, letra, iconos), no `/datos/` ni `/api/`. La versión nueva se aplica cuando la app pasa a segundo plano, nunca mientras se usa; en "Más" sale un botón si está esperando. Busca versiones nuevas al volver a la app.
- **Manifiesto e iconos** a partir de `app/public/icono.svg`: 192, 512, 512 `maskable` (con el fondo y la cinta hasta el borde y el dibujo en la zona segura) y 180 para iPhone, sin esquinas redondeadas. Se pueden generar con `sharp`, que ya viene con wrangler, y se guardan los PNG.
- **Instalar:** en Android y ordenador, botón con `beforeinstallprompt`. En iPhone y iPad, pasos con sus iconos (Compartir, "Añadir a pantalla de inicio"). Ya instalada, no se enseña.
- **Más:** instalar, idioma (castellano, galego), tema (automático, claro, oscuro) y acerca de: versión y validez del horario, texto de atribución exacto de `CLAUDE.md` con enlaces al repositorio de datos y a la licencia, código en GitHub, y las letras Familjen Grotesk y Sofia Sans (OFL). Sin "Líneas y horarios" ni "Avisos": no son de esta fase.
- **Cabeceras** en `app/public/_headers`: política de contenido solo con el propio dominio (`default-src 'self'`; estilos en línea permitidos porque React los usa) y caché larga para `/assets/*`. Comprueba con `npx wrangler dev` que no rompe nada.

Pruebas: se abre sin conexión después de la primera visita y enseña horarios; el horario nuevo sustituye al viejo; uno roto no; idioma y tema se conservan al recargar; los pasos de iPhone salen con su agente de usuario.

## 5. Juntar

Cuando las cuatro PR estén en `fase-1`:

- Todas las pruebas en verde, y una de principio a fin: buscar una parada, abrirla, hacerla favorita, volver y recargar sin conexión.
- `npm run dev` y repaso completo de cada estado de la tabla "Estados que siempre hay que cubrir", en claro, oscuro, castellano y gallego. Capturas en la PR.
- Revisa que no quede código sin usar ni textos sueltos, que el teclado y el lector de pantalla llegan a todo, y el peso de la app.
- Actualiza `CLAUDE.md` con lo que haya cambiado de verdad y borra este archivo y `docs/estilo/prototipo.html`.
- Abre la PR de `fase-1` a `main`, **sin fusionarla**: fusionarla publica la app, y eso lo decide el dueño del repositorio.

Pendiente de comprobar en móviles de verdad: instalación en iPhone y Android, ubicación, lectura al sol, fluidez, y si la caché de 10 s funciona en `workers.dev`.
