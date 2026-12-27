import { expect, it } from 'vitest';
import horario from '../app/public/datos/horario.json' with { type: 'json' };
import sitios from '../data/sitios.json' with { type: 'json' };
import { buscarSitios, enZona, puntoDeSitio, type Sitio } from './lugares.ts';
import type { Horario } from './tipos.ts';

const lista = sitios as Sitio[];

it('todos los sitios están en la zona, y sus paradas en el horario publicado', () => {
  for (const s of lista) {
    const punto = puntoDeSitio(s, horario as unknown as Horario);
    expect(punto, s.es).not.toBeNull();
    expect(enZona(punto!), s.es).toBe(true);
  }
});

it('se buscan en cualquiera de los dos idiomas y sin tildes', () => {
  expect(buscarSitios(lista, 'aeroporto').map((s) => s.es)).toEqual(['Aeropuerto']);
  expect(buscarSitios(lista, 'area').map((s) => s.es)).toEqual(['Área Central']);
  expect(buscarSitios(lista, '')).toHaveLength(lista.length);
});
