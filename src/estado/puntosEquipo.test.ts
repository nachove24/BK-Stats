import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { crearTiendaPartido } from './tiendaPartido.ts';

describe('registro de puntos de equipo', () => {
  it('crea el evento en el toque y permite deshacerlo', () => {
    const tienda = crearTiendaPartido(PARTIDO_PRUEBA);
    const creado = tienda.getState().registrarEventoInmediato(
      {
        tipo: 'puntosEquipo',
        equipoId: EQUIPO_PROPIO_ID,
        datos: { puntos: 2 },
      },
      1_000,
    );

    expect(creado).toMatchObject({
      tipo: 'puntosEquipo',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: undefined,
      zona: undefined,
      estado: 'completo',
      datos: { puntos: 2 },
    });
    expect(tienda.getState().eventos).toEqual([creado]);

    tienda.getState().deshacer();
    expect(tienda.getState().eventos).toEqual([]);
  });
});
