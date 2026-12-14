import { describe, expect, it } from 'vitest';
import { crearTiendaPartido } from '../estado/tiendaPartido.ts';
import type { DocumentoPartidoV1 } from '../persistencia/RepositorioPartidos.ts';
import {
  ESTADO_NAVEGACION_INICIAL,
  reducirNavegacion,
} from './navegacionResumen.ts';

function crearTiendaConPartidoEnMarcha() {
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
  return tienda;
}

function documentoGuardado(): DocumentoPartidoV1 {
  const estado = crearTiendaPartido().getState();
  return {
    version: 1,
    id: 'guardado',
    creadoEn: 1,
    actualizadoEn: 2,
    estado: 'en_juego',
    partido: estado.partido,
    eventos: estado.eventos,
    reloj: {
      config: estado.reloj.config,
      periodo: estado.reloj.periodo,
      restanteMs: estado.reloj.restanteBaseMs,
      estabaCorriendo: true,
    },
    modoRegistro: 'ambos_equipos',
    metadataInterfaz: {
      coloresEquipos: estado.coloresEquipos,
      equipoVisibleId: 'propio',
    },
  };
}

describe('navegación del resumen', () => {
  it('abrir y cerrar el resumen activo solo cambia la ruta, no eventos ni reloj', () => {
    const tienda = crearTiendaConPartidoEnMarcha();
    const antes = tienda.getState();
    const abierto = reducirNavegacion(ESTADO_NAVEGACION_INICIAL, {
      tipo: 'abrir-resumen-activo',
    });
    const cerrado = reducirNavegacion(abierto, { tipo: 'volver-resumen' });
    const despues = tienda.getState();

    expect(abierto.pantalla).toBe('resumen');
    expect(cerrado.pantalla).toBe('partido');
    expect(despues.eventos).toBe(antes.eventos);
    expect(despues.reloj).toBe(antes.reloj);
  });

  it('abrir un resumen guardado en solo lectura no altera el partido activo', () => {
    const tienda = crearTiendaConPartidoEnMarcha();
    const antes = tienda.getState();
    const documento = documentoGuardado();
    const abierto = reducirNavegacion(ESTADO_NAVEGACION_INICIAL, {
      tipo: 'abrir-resumen-guardado',
      documento,
    });
    const cerrado = reducirNavegacion(abierto, { tipo: 'volver-resumen' });
    const despues = tienda.getState();

    expect(abierto.documentoResumen).toBe(documento);
    expect(cerrado.pantalla).toBe('mis-partidos');
    expect(despues.partido).toBe(antes.partido);
    expect(despues.eventos).toBe(antes.eventos);
    expect(despues.reloj).toBe(antes.reloj);
  });
});
