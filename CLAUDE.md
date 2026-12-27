# Busecitos

PWA para mí y mis amigos con los autobuses urbanos de Santiago de Compostela (red **Stela**): próximos buses en tiempo real, mapa en vivo, cómo llegar de A a B y avisos push.

Datos comprobados el 26-12-2026. Si algo no coincide con lo que ves al programar, manda la realidad: dímelo y actualiza este archivo.

## Cómo trabajar conmigo

- Estudio Ingeniería Electrónica y sé programar algo, pero no soy desarrollador web. Explica en castellano qué haces y por qué, sobre todo lo nuevo (service worker, Durable Object, etc.).
- Trabaja **una fase cada vez** (ver "Fases"). Al acabar: pasa las pruebas, dime cómo probarlo en el móvil y espera mi visto bueno.
- Haz un commit pequeño por cada cosa que funcione.
- Cuando yo tenga que hacer algo a mano (crear cuentas, pegar claves), dame los pasos uno a uno.
- Pregunta antes de añadir un servicio externo, una dependencia grande o cualquier cosa que cueste dinero.
- No inventes endpoints, líneas, paradas ni tarifas. Si falta un dato, dilo.

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Plataforma | PWA instalable en iPhone, Android y ordenador |
| Usuarios | Yo y mis amigos; sin registro ni cuentas |
| Alcance | Solo urbanos de Santiago (Stela), sin interurbanos |
| Idiomas | Castellano y gallego |
| Presupuesto | 0 €/mes, solo planes gratuitos |
| Nombre | Busecitos |
| Estilo | "Carteles" (ver "Estilo") |

**Fuera de la v1:** pagos y recarga de tarjeta, interurbanos, cuentas, publicidad, analítica, tiendas de apps.

## Datos

La red cambió por completo el **15-12-2026** (antes TUSSA / maisbus). No uses código, API ni listas de paradas anteriores.

### Fuente principal: feeds de la comunidad

Repositorio: https://github.com/buses-compostela/buses-compostela.github.io (léete su README). No es oficial: se construye con los datos de la app Stela Bus.

| Qué | URL |
|---|---|
| Horarios (GTFS, ~1 MB) | `https://buses-compostela.github.io/gtfs.zip` |
| Llegadas a una parada | `https://manueldeprada.com/stela-gtfs-rt/arrivals/<stop_id>.json` |
| Posición de los buses | `https://manueldeprada.com/stela-gtfs-rt/vehicle-positions.json` |
| Retrasos de todos los viajes | `https://manueldeprada.com/stela-gtfs-rt/trip-updates.json` |
| Estado del servidor | `https://manueldeprada.com/stela-gtfs-rt/health` |

Ejemplo real de `arrivals/000641.json` (lista ordenada por `estimated`):

```json
[{"trip_id": "000010_100001_1283", "start_date": "20261226", "line": "10",
  "headsign": "Puerto de Conxo", "scheduled": 1798317810,
  "estimated": 1798317665, "bus": true}]
```

- `scheduled` y `estimated`: hora Unix en segundos.
- `bus: false`: ese viaje aún no ha salido y no tiene bus asignado. Muéstralo como previsto, no como "en directo".
- Solo incluye viajes con bus o que salen en la próxima hora. Para más tarde, usa el horario.
- No trae la hora en que se generó, y una parada sin buses devuelve `[]` con código 200. Para saber si el directo está caído o viejo hay que mirar `last_poll` en `/health` (o `header.timestamp` en los otros dos feeds).
- `vehicle-positions.json` da posiciones **estimadas** para el instante actual; la última comunicada por cada bus está en `vehicle-positions-raw`. Algunos buses vienen sin rumbo (`bearing`).

### Contenido del GTFS

20 líneas (1 a 10, 12, C1 a C6, 1A, 5A, 8A), 759 paradas, 2.965 viajes. Válido hasta el 31-12-2027. Zona: latitud 42.82 a 42.98, longitud -8.62 a -8.41.

Empieza el 25-12-2026: no sirve para probar fechas anteriores, y el inicio avanza con las actualizaciones. El repositorio lo revisa cada día a las 17:15 UTC.

Compactado son **76 trayectos y 75 perfiles de tiempo: unos 30 KB comprimidos** (con nombres, sin trazados). Por eso el horario entero cabe en el móvil y el planificador funciona sin servidor ni cobertura.

### Trampas conocidas

- Los `stop_id` son texto con ceros delante (`000641`). Nunca los conviertas a número.
- Los `trip_id` y `service_id` cambian con los horarios. No los guardes en favoritos: guarda `stop_id` y línea.
- Usa siempre `calendar.txt` **y** `calendar_dates.txt`: los festivos van como domingo mediante excepciones.
- La web oficial muestra en festivo el horario **laborable** (comprobado en la línea 10 para el 1 y el 6 de enero de 2027). El GTFS pone el de domingo, según el contrato. No la uses para validar festivos.
- Para comparar con la web oficial, usa `https://bus.stela.gal/horarios/?linea=000006&dia=2026-12-28`: da todas las variantes de una línea con una sola petición. La página de cada línea solo enseña las variantes que circulan hoy. Ve despacio (una consulta cada 3 s): con unas 500 peticiones en pocos minutos empezó a dar errores 503.
- Diferencias normales con esa web: repite 7 salidas laborables de la línea 1, y pone los nocturnos de C2 y C4 en la víspera.
- Esa web solo ofrece las líneas que circulan el día en que la consultas, aunque pidas otra fecha: en domingo no salen la 12, 1A, 5A y 8A en el menú (comprobado el 27-12-2026; con la 12 tampoco sirve la dirección directa). Para compararlas hay que entrar un día en que circulen. **Pendiente: la línea 12**, en laborable y sábado.
- El GTFS ya recoge los horarios especiales del 31 de diciembre y el 1 de enero, salvo dos nocturnos del 1 de enero (C2 a las 5:30 y C4 a las 6:00).
- Las salidas de madrugada van en el día en que circulan (no hay horas de 24:00 o más). Cerca de medianoche hay que mirar también el día siguiente.
- La fuente da minutos enteros y el GTFS suma 30 s a partir de la segunda parada: al mostrar la hora, trunca, no redondees.
- Calcula en `Europe/Madrid`, aunque el móvil esté en otra zona, y ten en cuenta los cambios de hora.
- Hay nombres cortados en origen, también en la web oficial: líneas 2 ("Hórreo ( Estación"), 10 ("Puerto de"), 5A ("Pardac"), C5 y C6 ("C. Norte -") y la parada `000638` ("st. Aerop"). Los de 2, 10 y 5A se completan con los destinos y paradas del propio GTFS; el final de C5 y C6 no se conoce. Corrígelos en un `overrides.json`, no en el código.
- Los colores de línea vienen en `routes.txt`. En las circulares, `route_text_color` funciona bien. En las líneas 3, 5, 5A, 7 y 9 no: es blanco sobre un color claro (contraste de 2,3 a 3,4; el mínimo es 4,5). La 1 (4,29) y la 1A (4,499) tampoco llegan con blanco. Por eso el color de la letra sale de la tabla de "Estilo", no de `route_text_color`.
- La fuente no identifica cada viaje; el feed lo deduce y a veces falla. Una llegada puede cambiar de `trip_id` o desaparecer. Por eso `core/llegadas.ts` (`casar`) empareja cada llegada con su viaje del horario por número o, si no, por línea, destino y hora: un bus sale una sola vez.
- Las predicciones de 2 a 5 min salen hasta 1 min adelantadas a propósito. No añadas otro margen encima.
- Tarifas incluidas: billete 1,00 €, escolar 0,55 €, bono ordinario 0,36 €, juvenil 0,20 €, infantil gratis. La línea 2 (aeropuerto) tiene tarifa propia que **no está publicada**: muestra "consulta la tarifa".
- No hay datos de accesibilidad. No afirmes nada sobre rampas.

### Uso responsable

- El servidor de tiempo real lo mantiene una persona de forma voluntaria. Pasa siempre por nuestro proxy con caché, con un `User-Agent` que incluya nombre y contacto.
- Licencia de los datos según ese repositorio: **CC BY-SA 4.0**. En "Acerca de" pon: "Datos: Concello de Santiago de Compostela, STELA, a través de buses-compostela (CC BY-SA 4.0). App no oficial". Publica los datos derivados con la misma licencia.
- No uses el logo de Stela ni parezcas la app oficial.
- Todas las URL van en un único archivo de configuración, para cambiarlas el día que el Concello publique feeds propios.
- No llames directamente a la API de la app oficial (Timebus) sin preguntarme.

## Arquitectura

```
GitHub Actions (cada noche)
  gtfs.zip -> validar -> JSON compactos -> desplegar

Cloudflare Worker (plan gratuito)
  - sirve la PWA y los JSON
  - /api/*  proxy con caché del tiempo real
  - Durable Object por aviso -> push al móvil

Móvil (PWA)
  - horarios guardados: funciona sin conexión
  - planificador A->B calculado en el propio móvil
```

| Pieza | Tecnología |
|---|---|
| Interfaz | React, TypeScript estricto, Vite, `vite-plugin-pwa` |
| Mapa | MapLibre GL con teselas de OpenFreeMap. Condiciones vistas el 27-12-2026: gratis, sin clave ni límite de uso, citando la fuente y sin garantía de que siga funcionando |
| Servidor | Cloudflare Workers y Durable Objects con SQLite |
| Datos en el móvil | IndexedDB para el horario; `localStorage` para favoritas, idioma y tema |
| Textos | `es.json` y `gl.json`, ningún texto suelto en los componentes |
| Pruebas | Vitest y Playwright |

**Límites gratuitos a respetar:** Workers, 100.000 peticiones/día, 10 ms de CPU por petición y 50 subpeticiones; Durable Objects, 100.000 peticiones/día y 100.000 filas escritas/día. Por los 10 ms de CPU, el GTFS **no** se procesa en el Worker, sino en GitHub Actions.

### API propia

`/api/retrasos` y `/api/avisos` aún no existen.

| Ruta | Qué hace | Caché |
|---|---|---|
| `GET /api/llegadas/:stopId` | Llegadas de una parada | 10 s |
| `GET /api/direcciones?q=` | Busca calles y portales de Santiago; con `id`, `tipo` y `portal`, el punto de una | no |
| `GET /api/buses` | Posiciones reducidas: línea, viaje, lat, lon, rumbo y edad en segundos | 10 s |
| `GET /api/retrasos` | Retrasos para el planificador | 20 s |
| `GET /api/viajes/clave` | Clave pública para suscribirse a las notificaciones | no |
| `POST /api/viajes` | Empieza a seguir un viaje; sustituye al anterior de ese móvil | no |
| `GET` y `DELETE /api/viajes/:id` | Si se sigue todavía; dejar de seguirlo | no |
| `POST /api/viajes/:id/silencio` | Solo los momentos importantes | no |
| `POST /api/avisos` | Crea un aviso | no |
| `DELETE /api/avisos/:id` | Cancela un aviso | no |

- Valida `stopId` contra la lista de paradas. El proxy no debe aceptar URL arbitrarias.
- Comprueba que la caché elegida funciona de verdad en el dominio `workers.dev`. Según la documentación (dic. 2026), la nueva "Workers Cache" sí funciona ahí, pero al activarla los archivos estáticos dejan de ser gratis e ilimitados y cuentan en las 100.000 peticiones/día.
- Mide la CPU de `/api/buses` y `/api/retrasos`. Si se acercan a 10 ms, reenvía la respuesta sin procesarla y redúcela en el móvil.
- La app pregunta cada 15 s, y solo con la pantalla visible.

## Pantallas

Barra inferior con cinco pestañas: **Paradas**, **Favoritas**, **Mapa**, **Ir a** y **Más**. Más aún no tiene avisos sueltos: cada parte se añade en su fase, sin botones que no hagan nada.

1. **Paradas** (inicio): buscador por nombre o código, sin distinguir tildes, y las paradas cercanas. Guarda en el móvil las 5 últimas búsquedas, y una favorita se encuentra también por su nombre propio. Sin buscar nada, enseña tus favoritas y la parada más cercana con su distancia; si no tienes ninguna, cómo se lee y un botón a «Ir a».
2. **Favoritas**: solo las marcadas con la estrella, cada una con el nombre que se le quiera poner. Pestaña propia, decidido el 27-12-2026. En «Editar» se ordenan, se quitan y se les pone nombre y un icono (12 a elegir), que sale en el mapa en lugar del punto de la parada.
3. **Mapa**: paradas y buses en vivo, con filtro por línea. Al tocar una parada salen sus próximos buses, y desde ahí se abre su detalle. Cada línea se dibuja por las calles por las que va: todas a la vez muy transparentes, y al elegir una, solo la suya, con su color y un borde (hay colores muy claros). Lleva 20 sitios conocidos dibujados en violeta (`data/emblemas.json`, dibujos en `app/dibujo/emblemas.ts`) y la catedral con su fachada del Obradoiro, más grande (`app/dibujo/catedral.ts`); al tocar uno sale su nombre y "Cómo llegar". De lejos solo se ven los 6 principales. Su posición es la del edificio según OpenStreetMap (sacada de las teselas el 27-12-2026), no la de la parada como en `sitios.json`. El Palacio de Congresos no está: no venía en esos datos. Un bus con más de 60 s sin noticias se atenúa, y con más de 3 min desaparece. Los trazados salen de `shapes.txt` y van en `datos/trazados.json` (9 KB comprimidos), aparte del horario: se piden al abrir el mapa y, como las calles, sin conexión faltan. `data/trazados.ts` los simplifica y quita lo que un trayecto repite de otro. También descarta los trayectos que la fuente solo une con rectas de parada a parada (hoy, uno de la línea 8). Quedan rectas sueltas en la 1A, en el campo (de hasta 2,4 km). Si un día el GTFS no los trae, se avisa y quedan los anteriores.
4. **Ir a**: origen, destino y hora de salida o llegada.
5. **Más**: líneas y horarios (salidas de cada trayecto por día, desde su primera parada), avisos activos, idioma, tema, ayuda para instalar, acerca de. Enlaza `privacidad.html` y `ayuda.html`, dos páginas sueltas con los dos idiomas que se leen también sin JavaScript. Si cambia lo que se guarda o a quién se le pide algo, hay que cambiar la de privacidad.

**Detalle de parada** (la pantalla más importante): por cada bus, línea con su color, destino, minutos en grande, si es en directo o previsto, y un botón "Avísame".

**Recorrido de un bus:** al tocar un bus de la lista pasa al cartel; al tocar el cartel, o "Ver todas sus paradas", se ven todas las paradas de ese viaje con su hora (decidido el 27-12-2026). Solo tu parada lleva minutos en directo. En las demás la hora es aproximada, y así se dice: la del horario más el retraso o adelanto que lleva el bus en tu parada.

Con esas mismas horas se calcula a cuántas paradas está el bus y por dónde va: siempre "unas N paradas", y solo si va en directo. Las paradas ya pasadas salen plegadas. En el detalle, si paran varias líneas, se puede ver una sola; el filtro se quita al cerrar.

### Estados que siempre hay que cubrir

| Situación | Qué se ve |
|---|---|
| Preguntando por el directo | Horario y "Buscando directo…" |
| Tiempo real correcto | "4 min" con indicador de directo |
| Viaje sin bus asignado | "18:32 previsto" |
| Tiempo real caído o con más de 60 s | Horario y el texto "Sin datos en directo" |
| Sin conexión | Horario guardado y su fecha |
| Ubicación denegada | Buscador y favoritas, sin bloquear nada |
| Sin más buses hoy | Primer bus del día siguiente |

Nunca muestres una hora prevista como si fuera en directo.

### Estilo

Desenfadado como el nombre, pero legible de un vistazo y al sol: números grandes, mucho contraste, botones de 44 px o más, modo claro y oscuro.

**Aprobado el 27-12-2026: "Carteles".** Pantallas, icono y prototipo están en la página "Carteles" del lienzo "Dos estilos para Busecitos" (privado, en claude.ai). Es la referencia al programar.

- **Regla principal:** con color y cifras onduladas, el bus va en directo; en blanco (negro en modo oscuro), con cifras rectas y trazo discontinuo, es solo el horario. En el detalle de parada lo dice además un texto: "En directo", "Previsto" o "Sin datos en directo". En inicio también lo dice el cartel grande; en las filas, por espacio, solo se distingue por el color y por mostrar hora en vez de minutos.
- **Color:** cada línea tiene tres: fondo (el oficial), letra y onda. La onda es adorno, nunca lleva texto encima (ojo en inicio cuando los minutos tienen dos cifras: casi se tocan). Lo demás es neutro: papel `#FFFFFF` y tinta `#17101A` en claro, `#121014` y `#F6F2F4` en oscuro.
- **Carretera:** una cinta blanca que se pliega. El bus rueda por ella y está más cerca del poste cuanto menos falta. En pantallas de menos de 740 px de alto el cartel de parada es más bajo, para que se vean los siguientes buses.
- **Ampliado:** con la pantalla al 200 % nada se sale ni se pisa (`pruebas/ampliada.spec.ts`).
- **Formas:** bloques de color con esquinas rectas; etiquetas, botones y pestañas en forma de píldora. Sin sombras ni degradados.
- **Letra:** Familjen Grotesk para los textos (14 px como mínimo) y Sofia Sans Extra Condensed 900 para las cifras. Las dos son libres (OFL) y van dentro de la app, para que funcione sin conexión y sin pedir nada a Google.
- **Cifras onduladas:** se dibujan con los contornos de la fuente. La onda es suave en reposo, y más suave aún en las cifras pequeñas.
- **Icono:** busecito violeta sobre amarillo, con la cinta blanca y una onda rosa.

**Movimiento:** solo cuando cambia algo, nunca en bucle.

| Cuándo | Qué pasa | Duración |
|---|---|---|
| Cambia el minuto | La cifra ondula y el bus avanza | 900 ms |
| Eliges otro bus | Su color sube como una ola y entra el bus | 760 ms |
| Abres una parada | El cartel crece hasta llenar la pantalla | 480 ms |
| Pulsas "Avísame" | La campana se balancea | 560 ms |

Toda animación se puede interrumpir. Con las animaciones apagadas en el sistema (`prefers-reduced-motion`), solo hay fundidos de 220 ms.

**Colores de cada línea** (letra sobre fondo, contraste mínimo 4,61):

| Línea | Fondo | Letra | Onda |
|---|---|---|---|
| 1 | `#E73042` | `#1C0018` | `#A5E3EE` |
| 2 | `#0D3F6B` | `#FFA3D6` | `#FF5A24` |
| 3 | `#01A09A` | `#22002E` | `#FFB0DC` |
| 4 | `#F6CA22` | `#5A149E` | `#FF8FD0` |
| 5 | `#F18B52` | `#23107A` | `#93E0F2` |
| 6 | `#711B68` | `#6BF294` | `#FF7A3D` |
| 7 | `#0194DA` | `#14003A` | `#FFF04D` |
| 8 | `#D6085D` | `#FFF9B8` | `#A5E65A` |
| 9 | `#74BB70` | `#5E0050` | `#FF9AD0` |
| 10 | `#7D4B27` | `#EDF53F` | `#FF9BC9` |
| 12 | `#186A77` | `#FBF36B` | `#FF8A5C` |
| C1 | `#E0E0E2` | `#A80048` | `#FFC93C` |
| C2 | `#F8C8C2` | `#9E0B2C` | `#7BD8C4` |
| C3 | `#DCC9E2` | `#5414A6` | `#C8F04E` |
| C4 | `#F6E198` | `#0A5C3C` | `#FF9C7A` |
| C5 | `#B3DDDD` | `#98104C` | `#FFD84D` |
| C6 | `#88C1EA` | `#4A0E80` | `#FF8F6B` |
| 1A | `#E6233B` | `#07000A` | `#A5E3EE` |
| 5A | `#F18B52` | `#23107A` | `#93E0F2` |
| 8A | `#D6085D` | `#FFF9B8` | `#A5E65A` |

El fondo se lee de `routes.txt`; aquí está para comprobarlo. Si un color oficial cambia o aparece una línea nueva, hay que volver a medir el contraste.

## Funciones delicadas

### Cómo llegar de A a B

- Hecho con RAPTOR (`core/planificador.ts`) sobre el horario compacto. Tarda unos 5 ms en un ordenador, así que no usa un Web Worker.
- Hasta 2 transbordos, 2 min mínimos para cambiar de bus y caminata configurable (15 min por defecto, en todo el viaje).
- Al principio, caminata = distancia en línea recta x 1,3 a 4,5 km/h. Indica que es aproximada: Santiago tiene cuestas.
- Devuelve hasta 3 opciones (llega antes, menos transbordos, menos caminar) y también "ir andando" si compensa.
- No propone andar más por ganar segundos (`masComoda`), y siempre dice cuánto se espera. Si dentro del límite hay que esperar más de 45 min y andando hasta 30 min se ganan al menos 45, lo ofrece primero y dice que se anda más de lo pedido.
- La ruta se guarda dos horas en `sessionStorage`, sin la posición, para no perderla al recargar.
- Las rutas se eligen con el horario. La opción abierta sigue sus buses en directo con `/api/llegadas` (los que salen en la próxima hora) y avisa si un transbordo peligra. Elegir ya con los retrasos queda pendiente: hace falta `/api/retrasos`.
- El plan no cambia solo mientras se sigue: se recalcula al cambiar algo o al pulsar "Actualizar".
- Cada opción dice en cuánto hay que salir y dibuja lo que dura cada parte. "Antes" y "Más tarde" buscan otros buses, y el viaje se puede compartir como texto.
- Los 5 últimos sitios elegidos se guardan solo en el móvil y se pueden borrar.
- Origen y destino: ubicación, parada, sitio de `data/sitios.json` o calle. Los sitios usan la posición de la parada que lleva su nombre; el Obradoiro, que no tiene, sus coordenadas. Falta elegir un punto en el mapa.
- Calles: **CartoCiudad** (oficial, gratis, sin cuenta, CC BY 4.0, hay que citarlo; no publica límites de uso). Con "calle del Franco" no encuentra "RUA FRANCO (DO)" y le faltan números: por eso `intentosDeCalle` quita el tipo de vía y, si no hay nada, el número. Aprobado el 27-12-2026. Solo se le pregunta al pulsar "Buscar la calle", nunca mientras se escribe.

### Seguir un viaje

Pedido el 27-12-2026: algo siempre a la vista desde que se elige un trayecto, con las paradas que quedan.

- "Seguir este viaje", en la opción abierta de "Ir a", si acaba en menos de 3 h. Se sigue uno cada vez, guardado solo en el móvil.
- **Dentro de la app:** una burbuja sobre el menú en todas las pestañas; al tocarla (`#/viaje`), las paradas que quedan con su hora.
- **Fuera:** notificaciones push. En Android es una sola que se actualiza sin sonar y suena en lo importante: sal ya, tu bus llega (3 min), prepárate para bajar (2 min), transbordo en peligro o perdido y bus sin pista. Si se descarta, quedan solo esos momentos.
- **En iPhone solo los momentos importantes.** Safari no hace caso de `tag` (error 258922 de WebKit, abierto en julio de 2026) y retira el permiso si llega un push que no se enseña.
- **Lo que una web no puede hacer** (comprobado el 27-12-2026): burbujas de Android, Live Activities de iPhone ni notificación con barra de progreso; piden una app nativa. En Android 17 (Pixel) el propio sistema deja flotar casi cualquier app desde su icono; falta probarlo con esta.
- `core/seguimiento.ts` calcula lo mismo para la app y para el servidor. Las paradas que quedan salen del horario más el retraso del bus: son aproximadas. No se sabe si la persona ha subido de verdad.
- Servidor: un Durable Object por móvil (su nombre es la huella de la suscripción). Duerme hasta 10 min antes de tener que salir y luego mira cada 30 s, unas 160 filas escritas en un viaje de 40 min. El límite más cercano es el de duración (13.000 GB-s al día): da para unos 40 viajes diarios en el peor caso, calculado y sin medir.
- La clave VAPID la crea `publicar.yml` la primera vez y la guarda como secreto de Cloudflare. No se cambia: los móviles suscritos dejarían de recibir avisos.
- Solo se escribe a los servidores de notificaciones de `AVISADORES` (`config.ts`). Se rechazan las claves que no son un punto de la curva y lo que llega desde la página de otra web (`Origin`). Falta un límite por persona: la documentación de Cloudflare no aclara si el suyo entra en el plan gratuito.
- Al despertar, o queda otro despertador puesto o se borra todo, también si algo falla. Cinco rechazos seguidos del servidor de notificaciones lo borran.

### Avisos

Aún no están: son avisos de una sola parada, sin planificar un viaje. Pueden aprovechar lo de "Seguir un viaje".

Dos tipos: **"Tu bus llega"** (faltan X min) y **"Sal ya"** (tiempo de llegada menos lo que tardas en ir a la parada menos 2 min de margen).

- En iPhone hace falta iOS 16.4 o superior, **añadir la app a la pantalla de inicio** y pedir permiso al tocar un botón. Detecta si no está instalada y enseña cómo hacerlo.
- Una PWA no puede leer la ubicación en segundo plano. El tiempo andando se calcula al crear el aviso y se puede editar.
- Cada aviso es un Durable Object que se programa con `alarm`. Duerme hasta unos 10 min antes y luego comprueba cada 30 s con `/arrivals/<stop_id>`, no con el feed completo.
- Si el viaje desaparece, busca otro de la misma línea y destino con hora parecida. Si no lo hay, avisa: "He perdido la pista de tu bus". Nunca falles en silencio.
- Envía cada aviso una sola vez. Bórralo todo al enviarlo, al cancelarlo o a las 3 h.
- Claves VAPID como secretos del Worker. Máximo 5 avisos activos por dispositivo.

## Privacidad

- La ubicación no sale del móvil. Favoritos e historial, tampoco. La única excepción es el texto de una calle, que pasa por nuestro servidor hasta CartoCiudad al pulsar "Buscar la calle"; no se guarda.
- El móvil pide las calles del mapa directamente a OpenFreeMap, que recibe la zona que se mira (no la ubicación, aunque al pulsar "Dónde estoy" la zona es la de alrededor). Se explica en "Acerca de".
- El servidor solo guarda la suscripción push, los buses y las paradas del viaje que se sigue, y lo borra al llegar, al dejarlo o media hora después de la hora de llegada. Los errores quedan en el registro de Cloudflare hasta 7 días, sin las peticiones (`invocation_logs: false`) y sin nada de las calles buscadas. El origen y el destino no salen del móvil.
- Sin cookies ni rastreadores. Ninguna clave en el repositorio.

## Estructura

```
config.ts   todas las direcciones externas
app/        PWA (pantallas, componentes, estado, dibujo, mapa, i18n)
core/       lógica pura: horarios, fechas, planificador
worker/     proxy, seguimiento del viaje, push
data/       conversor GTFS -> JSON, vigilar.ts, overrides.json, sitios.json, emblemas.json
fixtures/   GTFS y respuestas guardadas para las pruebas
pruebas/    pruebas de pantalla (Playwright)
docs/       imágenes del diseño aprobado
.github/    pruebas y actualización nocturna
```

`core/` no depende del navegador ni de Cloudflare, para poder probarlo entero.

**Órdenes:** `npm run tipos`, `npm test` (lógica), `npm run pantallas` (navegador), `npm run dev` (app y Worker en `localhost:8787`). Todo lo que llega a `main` se publica solo en https://busecitos.busecitos.workers.dev.

**En marcha:** publicada como beta (marca en Más) desde el 27-12-2026. Faltan las notificaciones en móviles de verdad, con la pantalla bloqueada, en Android y en iPhone. La fase 1 está programada. Falta comprobar en móviles de verdad: instalación en iPhone y Android, ubicación, lectura al sol, fluidez, que alguien que hable gallego revise los textos, y si la caché de 10 s de Cloudflare (`cf.cacheTtl`) funciona en `workers.dev`. Si no funciona, queda la copia en memoria de cada Worker.

## Fases

**0. Datos y base.** Repositorio, conversor de GTFS y despliegue vacío.
Hecho cuando: el conversor da 20 líneas y unas 759 paradas, y las salidas de 3 paradas coinciden con https://bus.stela.gal en laborable, sábado y domingo (los festivos van como domingo y no se pueden comparar con esa web).

**1. Próximos buses.** Paradas, favoritas, cercanas, buscador, detalle, instalación, sin conexión y los dos idiomas.
Hecho cuando: la uso en la calle, y en modo avión sigue enseñando horarios.

**2. Mapa en vivo.** Paradas, buses y trazados (hechos).
Hecho cuando: va fluido en un móvil normal y los buses con datos viejos se atenúan o desaparecen.

**3. Avisos.** Los dos tipos, en iPhone y Android.
Hecho cuando: llegan con el móvil bloqueado en 5 pruebas reales por sistema.

**4. Cómo llegar.** Planificador con horario y luego con retrasos.
Hecho cuando: responde en menos de 1 s y 10 trayectos conocidos dan resultados razonables frente a la app oficial.

**5. Pulido.** Accesibilidad, rendimiento, textos en gallego revisados y enlace para los amigos.

## Pruebas imprescindibles

- Servicios activos en laborable, sábado, domingo, 1 de enero y agosto.
- Salidas alrededor de medianoche y en los dos cambios de hora.
- Planificador: directo, con transbordo, sin ruta posible, y origen igual a destino.
- Proxy: respuesta vacía, lenta, con error y con JSON roto.
- Avisos: bus adelantado, retrasado, desaparecido y suscripción caducada.

Usa respuestas guardadas en `fixtures/`; las pruebas no llaman a los servidores reales.

La actualización del horario (dos veces al día) no debe desplegar si el GTFS está vacío, caducado, pierde más del 20 % de viajes o de paradas, o si una línea desaparece o pierde más de la mitad de sus viajes. En ese caso conserva el anterior y avísame. Si el cambio es de verdad, se lanza "Actualizar horarios" a mano marcando "Publicar aunque falten líneas". Antes de publicar pasa los tipos y `npm test`.

"Vigilar la app" mira dos veces al día, y después de cada publicación, si la app publicada responde (`npm run vigilar`). GitHub avisa por correo si falla.

## Primer paso

1. Lee este archivo y el README del repositorio de datos.
2. Comprueba que las cinco URL responden y que su formato coincide con lo descrito.
3. Dime qué cuentas necesito (GitHub y Cloudflare) y cómo crearlas.
4. Enséñame el plan de la fase 0 y espera mi confirmación antes de programar.
