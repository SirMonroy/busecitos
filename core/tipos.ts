// Formato del horario compacto. Lo genera data/convertir.ts y lo lee la app.
// Las referencias entre tablas son posiciones en la lista, no identificadores.

export interface Linea {
  id: string; // "000010"
  nombre: string; // "10"
  recorrido: string;
  color: string; // hexadecimal sin "#"
  texto: string;
}

/** [stop_id, nombre, latitud, longitud]. El stop_id es texto: lleva ceros delante. */
export type Parada = [id: string, nombre: string, lat: number, lon: number];

export interface Trayecto {
  id: string; // "100001"
  linea: number;
  sentido: number;
  destino: string;
  paradas: number[];
}

export interface Servicio {
  dias: string; // de lunes a domingo: "1111100"
  desde: string; // AAAAMMDD
  hasta: string;
  mas: string[]; // fechas añadidas (festivos, por ejemplo)
  menos: string[]; // fechas quitadas
}

/** Viajes iguales salvo por la hora de salida. */
export interface GrupoViajes {
  trayecto: number;
  perfil: number;
  servicio: number;
  salidas: number[]; // segundos desde las 0:00, en orden
  numeros: number[]; // última parte de cada trip_id, para casar con el tiempo real
}

export interface Horario {
  formato: 1;
  version: string; // AAAA-MM-DD
  desde: string;
  hasta: string;
  lineas: Linea[];
  paradas: Parada[];
  trayectos: Trayecto[];
  perfiles: number[][]; // segundos entre cada parada y la siguiente
  servicios: Servicio[];
  viajes: GrupoViajes[];
}

export interface Meta {
  formato: 1;
  version: string;
  desde: string;
  hasta: string;
  lineas: number;
  paradas: number;
  viajes: number;
}
