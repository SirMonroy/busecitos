import { useSyncExternalStore } from 'react';

export interface Almacen<T> {
  leer(): T;
  poner(valor: T): void;
  usar(): T;
}

/** Un dato pequeño que comparten las pantallas y se guarda solo en este móvil. */
export function crearAlmacen<T>(nombre: string, inicial: T, valido: (x: unknown) => x is T): Almacen<T> {
  const clave = `busecitos.${nombre}`;
  const oyentes = new Set<() => void>();
  const cargar = (): T => {
    try {
      const guardado: unknown = JSON.parse(localStorage.getItem(clave) ?? 'null');
      return valido(guardado) ? guardado : inicial;
    } catch {
      return inicial; // sin permiso para guardar (modo privado) o dato roto
    }
  };
  let valor = cargar();
  const avisar = () => oyentes.forEach((f) => f());
  addEventListener('storage', (e) => {
    if (e.key !== clave && e.key !== null) return;
    valor = cargar();
    avisar();
  });
  const leer = () => valor;
  const suscribir = (f: () => void) => {
    oyentes.add(f);
    return () => void oyentes.delete(f);
  };
  return {
    leer,
    poner(nuevo) {
      valor = nuevo;
      try {
        localStorage.setItem(clave, JSON.stringify(nuevo));
      } catch {
        // Sigue valiendo mientras la app esté abierta.
      }
      avisar();
    },
    usar: () => useSyncExternalStore(suscribir, leer),
  };
}
