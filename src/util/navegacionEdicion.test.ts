import { describe, expect, it } from 'vitest';
import { RepositorioPartidosMemoria } from '../persistencia/RepositorioPartidosMemoria.ts';
import { crearTiendaPartido } from '../estado/tiendaPartido.ts';
import type { ConfiguracionPartido } from './configuracionPartido.ts';
import {
  abrirPantallaEdicion,
  cerrarPantallaEdicion,
} from './navegacionEdicion.ts';
import { iniciarSesion } from './sesionEdicion.ts';

function configuracion(): ConfiguracionPartido {
  const crearEquipo = (nombre: string, prefijo: string, colorId: 'azul' | 'rojo') => ({
    nombre,
    colorId,
    jugadores: Array.from({ length: 5 }, (_, indice) => ({
      id: `${prefijo}-${indice + 1}`,
      numero: String(indice + 1),
      nombre: `${nombre} ${indice + 1}`,
      inicial: true,
    })),
  });
  return {
    equipos: [
      crearEquipo('Local', 'local', 'azul'),
      crearEquipo('Rival', 'rival', 'rojo'),
    ],
    duracionPeriodoMinutos: '10',
    periodosRegulares: '4',
    duracionProrrogaMinutos: '5',
    modoSoloMiEquipo: false,
  };
}

function obtenerEstadoPartido(tienda: ReturnType<typeof crearTiendaPartido>) {
  const estado = tienda.getState();
  return {
    partido: estado.partido,
    eventos: estado.eventos,
    reloj: estado.reloj,
    zonaActiva: estado.zonaActiva,
    partidoActivo: estado.partidoActivo,
  };
}

function crearDocumentoActivo(
  tienda: ReturnType<typeof crearTiendaPartido>,
) {
  const estado = tienda.getState();
  return {
    version: 1 as const,
    id: estado.partido.id,
    creadoEn: estado.partidoCreadoEn ?? 0,
    actualizadoEn: 100,
    estado: 'en_juego' as const,
    partido: estado.partido,
    eventos: estado.eventos,
    reloj: {
      config: estado.reloj.config,
      periodo: estado.reloj.periodo,
      restanteMs: estado.reloj.restanteBaseMs,
      estabaCorriendo: estado.reloj.corriendo,
    },
    modoRegistro: 'ambos_equipos' as const,
    metadataInterfaz: {
      coloresEquipos: estado.coloresEquipos,
      equipoVisibleId: estado.equipoSeleccionadoId,
    },
  };
}

describe('navegación de edición', () => {
  it('abrir y cerrar una edición activa no cambia partido, reloj ni zona', () => {
    const tienda = crearTiendaPartido(
      undefined,
      undefined,
      new RepositorioPartidosMemoria(),
    );
    tienda.getState().iniciarPartido(configuracion(), 1_000);
    tienda.getState().iniciarReloj(2_000);
    tienda.getState().armarZona('izq-pintura', 2_000);
    const antes = obtenerEstadoPartido(tienda);

    const destino = abrirPantallaEdicion(
      crearDocumentoActivo(tienda),
      false,
      tienda.getState().partido.id,
    );
    iniciarSesion(destino.documento);
    cerrarPantallaEdicion();

    expect(obtenerEstadoPartido(tienda)).toEqual(antes);
  });

  it('abrir una edición guardada tampoco modifica el partido activo', () => {
    const tienda = crearTiendaPartido(
      undefined,
      undefined,
      new RepositorioPartidosMemoria(),
    );
    tienda.getState().iniciarPartido(configuracion(), 1_000);
    tienda.getState().iniciarReloj(2_000);
    const antes = obtenerEstadoPartido(tienda);
    const original = crearDocumentoActivo(tienda);
    const documentoGuardado = {
      ...original,
      id: 'otro-partido',
      partido: { ...original.partido, id: 'otro-partido' },
      estado: 'finalizado' as const,
    };

    const destino = abrirPantallaEdicion(documentoGuardado, true, null);
    iniciarSesion(destino.documento);
    cerrarPantallaEdicion();

    expect(destino.soloPendientes).toBe(true);
    expect(obtenerEstadoPartido(tienda)).toEqual(antes);
  });
});
