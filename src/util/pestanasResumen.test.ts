import { describe, expect, it } from 'vitest';
import {
  ESTADO_PESTANAS_RESUMEN_INICIAL,
  reducirPestanasResumen,
} from './pestanasResumen.ts';
import { crearTiendaPartido } from '../estado/tiendaPartido.ts';
import {
  ESTADO_NAVEGACION_INICIAL,
  reducirNavegacion,
} from './navegacionResumen.ts';

describe('pestañas del resumen', () => {
  // La pestaña de inicio es Equipos y el cambio de segmento no altera la pestaña elegida.
  it('conserva la pestaña activa al seleccionar otro segmento', () => {
    const mapa = reducirPestanasResumen(ESTADO_PESTANAS_RESUMEN_INICIAL, {
      tipo: 'pestana',
      pestana: 'mapa',
    });
    const q3 = reducirPestanasResumen(mapa, {
      tipo: 'segmento',
      segmento: { tipo: 'periodo', periodo: 3 },
    });

    expect(ESTADO_PESTANAS_RESUMEN_INICIAL.pestana).toBe('equipos');
    expect(q3).toEqual({ pestana: 'mapa', segmento: 'periodo-3' });
  });

  // La navegación hacia/desde resumen solo actualiza la ruta y deja intactos eventos y reloj.
  it('entrar y salir del resumen activo no modifica el partido ni el reloj', () => {
    const tienda = crearTiendaPartido();
    tienda.getState().iniciarReloj(100);
    tienda.getState().registrarEventoInmediato(
      {
        tipo: 'tiro2',
        equipoId: 'propio',
        jugadorId: 'p4',
        datos: { resultado: 'convertido' },
      },
      200,
    );
    const antes = tienda.getState();
    const abierto = reducirNavegacion(ESTADO_NAVEGACION_INICIAL, {
      tipo: 'abrir-resumen-activo',
    });
    reducirPestanasResumen(ESTADO_PESTANAS_RESUMEN_INICIAL, {
      tipo: 'pestana',
      pestana: 'graficos',
    });
    const cerrado = reducirNavegacion(abierto, { tipo: 'volver-resumen' });
    const despues = tienda.getState();

    expect(cerrado.pantalla).toBe('partido');
    expect(despues.eventos).toBe(antes.eventos);
    expect(despues.reloj).toBe(antes.reloj);
  });
});
