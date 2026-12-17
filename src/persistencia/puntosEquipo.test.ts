import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID, PARTIDO_PRUEBA } from '../datosPrueba.ts';
import { crearEvento } from '../dominio/eventos.ts';
import { crearReloj } from '../dominio/reloj.ts';
import type { Evento } from '../dominio/tipos.ts';
import type { DocumentoPartidoV1 } from './RepositorioPartidos.ts';
import {
  TIPO_RESPALDO_PARTIDOS,
  parsearRespaldoPartidos,
  serializarRespaldoPartidos,
} from './respaldoPartidos.ts';

function crearDocumento(eventos: Evento[]): DocumentoPartidoV1 {
  return {
    version: 1,
    id: PARTIDO_PRUEBA.id,
    creadoEn: 100,
    actualizadoEn: 200,
    estado: 'finalizado',
    partido: PARTIDO_PRUEBA,
    eventos,
    reloj: {
      config: crearReloj().config,
      periodo: 4,
      restanteMs: 0,
      estabaCorriendo: false,
    },
    modoRegistro: 'ambos_equipos',
    metadataInterfaz: {
      coloresEquipos: {},
      equipoVisibleId: EQUIPO_PROPIO_ID,
    },
  };
}

function crearEventoPuntos(puntos: number): Evento {
  return crearEvento({
    id: 'puntos-equipo',
    partidoId: PARTIDO_PRUEBA.id,
    periodo: 2,
    relojMs: 345_000,
    ordenCreacion: 1,
    equipoId: EQUIPO_PROPIO_ID,
    tipo: 'puntosEquipo',
    datos: { puntos, nota: 'Sin asignación individual' },
  });
}

function contenidoConPuntos(puntos: unknown): string {
  return JSON.stringify({
    tipo: TIPO_RESPALDO_PARTIDOS,
    version: 1,
    exportadoEn: 300,
    partidos: [
      {
        ...crearDocumento([]),
        eventos: [
          {
            id: 'puntos-equipo',
            partidoId: PARTIDO_PRUEBA.id,
            periodo: 2,
            relojMs: 345_000,
            ordenCreacion: 1,
            equipoId: EQUIPO_PROPIO_ID,
            tipo: 'puntosEquipo',
            datos: { puntos },
            estado: 'completo',
            faltan: [],
          },
        ],
      },
    ],
  });
}

describe('respaldo con puntos de equipo', () => {
  it('exporta e importa el evento idéntico, sin jugador ni zona', () => {
    const evento = crearEventoPuntos(17);
    const documento = crearDocumento([evento]);
    const reimportado = parsearRespaldoPartidos(
      serializarRespaldoPartidos([documento], 300),
    )[0]!;

    expect(reimportado.eventos).toEqual([evento]);
    expect(reimportado.eventos[0]?.jugadorId).toBeUndefined();
    expect(reimportado.eventos[0]?.zona).toBeUndefined();
  });

  it('sigue importando partidos guardados sin el tipo nuevo', () => {
    const eventoViejo = crearEvento({
      id: 'tiro-viejo',
      partidoId: PARTIDO_PRUEBA.id,
      periodo: 1,
      relojMs: 400_000,
      ordenCreacion: 1,
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'p4',
      tipo: 'tiro2',
      datos: { resultado: 'convertido', sinAsistencia: true },
    });
    const documento = crearDocumento([eventoViejo]);
    expect(
      parsearRespaldoPartidos(
        serializarRespaldoPartidos([documento], 300),
      )[0]?.eventos,
    ).toEqual([eventoViejo]);
  });

  it.each([0, 100, 1.5, 'texto'])(
    'rechaza puntos de equipo inválidos: %s',
    (puntos) => {
      expect(() => parsearRespaldoPartidos(contenidoConPuntos(puntos))).toThrow(
        'Los puntos de equipo deben ser un entero entre 1 y 99.',
      );
    },
  );
});
