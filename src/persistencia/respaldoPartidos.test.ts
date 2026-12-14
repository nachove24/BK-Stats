import { describe, expect, it } from 'vitest';
import { EQUIPO_PROPIO_ID } from '../datosPrueba.ts';
import type { Evento, TipoEvento } from '../dominio/tipos.ts';
import { RepositorioPartidosMemoria } from './RepositorioPartidosMemoria.ts';
import { migrar, type DocumentoPartidoV1 } from './RepositorioPartidos.ts';
import {
  crearRespaldoPartidos,
  ejecutarImportacionPartidos,
  importarRespaldoPartidos,
  nombreArchivoPartido,
  nombreArchivoRespaldoCompleto,
  obtenerAdvertenciasRespaldoPartidos,
  ordenarPartidos,
  parsearRespaldoPartidos,
  serializarRespaldoPartidos,
} from './respaldoPartidos.ts';
import { crearTiendaPartido } from '../estado/tiendaPartido.ts';
import type { ConfiguracionPartido } from '../util/configuracionPartido.ts';

function crearConfiguracion(): ConfiguracionPartido {
  const crearEquipo = (nombre: string, prefijo: string) => ({
    nombre,
    colorId: prefijo === 'local' ? ('azul' as const) : ('rojo' as const),
    jugadores: Array.from({ length: 5 }, (_, indice) => ({
      id: `${prefijo}-${indice + 1}`,
      numero: String(indice + 1),
      nombre: `${nombre} ${indice + 1}`,
      inicial: true,
    })),
  });
  return {
    equipos: [
      crearEquipo('Cóndores / Local', 'local'),
      crearEquipo('Visitantes #2', 'rival'),
    ],
    duracionPeriodoMinutos: '10',
    periodosRegulares: '4',
    duracionProrrogaMinutos: '5',
    modoSoloMiEquipo: false,
  };
}

async function crearDocumento(
  creadoEn: number,
  estado: DocumentoPartidoV1['estado'] = 'en_juego',
): Promise<DocumentoPartidoV1> {
  const repositorio = new RepositorioPartidosMemoria();
  const tienda = crearTiendaPartido(undefined, undefined, repositorio);
  tienda.getState().iniciarPartido(crearConfiguracion(), creadoEn);
  tienda.getState().registrarEventoInmediato(
    {
      tipo: 'tiro2',
      equipoId: EQUIPO_PROPIO_ID,
      jugadorId: 'local-1',
    },
    creadoEn + 1,
  );
  await tienda.getState().guardarAhora(creadoEn + 2);
  const guardado = await repositorio.obtener(tienda.getState().partido.id);
  if (!guardado) throw new Error('No se pudo crear el documento de prueba.');
  return { ...migrar(guardado), estado };
}

function eventoPrueba(
  partidoId: string,
  id: string,
  tipo: TipoEvento,
  datos: Record<string, unknown> = {},
): Evento {
  return {
    id,
    partidoId,
    periodo: 1,
    relojMs: 300_000,
    ordenCreacion: 1,
    equipoId: EQUIPO_PROPIO_ID,
    jugadorId: 'local-1',
    tipo,
    datos,
    estado: 'pendiente',
    faltan: [],
  } as Evento;
}

describe('respaldo de partidos', () => {
  it('exporta e importa un partido conservando eventos, pendientes y reloj', async () => {
    const documento = await crearDocumento(10_000);
    const repositorio = new RepositorioPartidosMemoria();
    const contenido = serializarRespaldoPartidos([documento], 20_000);

    const resultado = await importarRespaldoPartidos(
      contenido,
      repositorio,
      async () => 'omitir',
      (_partido, intento) => `copia-${intento}`,
    );

    expect(resultado).toEqual({ importados: 1, omitidos: 0 });
    expect(await repositorio.obtener(documento.id)).toEqual(documento);
    expect(documento.eventos[0]?.estado).toBe('pendiente');
  });

  it('exportar todos e importar restaura todos los partidos', async () => {
    const partidos = [await crearDocumento(10_000), await crearDocumento(20_000)];
    const contenido = serializarRespaldoPartidos(partidos, 30_000);
    const destino = new RepositorioPartidosMemoria();

    await importarRespaldoPartidos(
      contenido,
      destino,
      async () => 'omitir',
      (_partido, intento) => `copia-${intento}`,
    );

    expect(await destino.listar()).toHaveLength(2);
    expect((await destino.obtener(partidos[0]!.id))?.eventos).toEqual(
      partidos[0]!.eventos,
    );
    expect((await destino.obtener(partidos[1]!.id))?.eventos).toEqual(
      partidos[1]!.eventos,
    );
  });

  it.each([0, 1, 2, 3])(
    'exporta e importa una falta con %i tiros libres',
    async (tirosLibres) => {
      const base = await crearDocumento(10_000);
      const documento = {
        ...base,
        eventos: [
          eventoPrueba(base.id, `falta-${tirosLibres}`, 'falta', {
            tipo: 'personal',
            tirosLibres,
          }),
        ],
      };

      expect(
        parsearRespaldoPartidos(
          serializarRespaldoPartidos([documento], 20_000),
        )[0]?.eventos,
      ).toEqual(documento.eventos);
    },
  );

  it.each([
    'personal',
    'ofensiva',
    'tecnica',
    'antideportiva',
    'descalificante',
  ])('acepta los datos de falta de tipo %s definidos en la configuración', async (tipo) => {
    const base = await crearDocumento(10_000);
    const documento = {
      ...base,
      eventos: [
        eventoPrueba(base.id, `falta-${tipo}`, 'falta', {
          tipo,
          sobreTiro: 'ninguno',
          tirosLibres: 0,
        }),
      ],
    };

    expect(() =>
      parsearRespaldoPartidos(
        serializarRespaldoPartidos([documento], 20_000),
      ),
    ).not.toThrow();
  });

  it('exporta e importa faltas pendientes sin tiros libres y discrepancias de tiros', async () => {
    const base = await crearDocumento(10_000);
    const pendiente = eventoPrueba(base.id, 'falta-pendiente', 'falta', {
      tipo: 'personal',
    });
    const conDosTiros = eventoPrueba(base.id, 'falta-con-tiros', 'falta', {
      tipo: 'personal',
      tirosLibres: 2,
    });
    const documento = {
      ...base,
      eventos: [pendiente, conDosTiros],
    };

    const importado = parsearRespaldoPartidos(
      serializarRespaldoPartidos([documento], 20_000),
    )[0];
    expect(importado?.eventos).toEqual(documento.eventos);
    expect(importado?.eventos.some((evento) => evento.tipo === 'tiroLibre')).toBe(
      false,
    );
  });

  it('no rechaza una plantilla de partido con más de quince jugadores', async () => {
    const base = await crearDocumento(10_000);
    const documento = {
      ...base,
      partido: {
        ...base.partido,
        jugadores: [
          ...base.partido.jugadores,
          ...Array.from({ length: 11 }, (_, indice) => ({
            id: `local-extra-${indice + 1}`,
            equipoId: EQUIPO_PROPIO_ID,
            numero: indice + 6,
            nombre: `Extra ${indice + 1}`,
          })),
        ],
      },
    };

    expect(() =>
      parsearRespaldoPartidos(
        serializarRespaldoPartidos([documento], 20_000),
      ),
    ).not.toThrow();
  });

  it('rechaza ids de evento repetidos, jugadores o equipos inexistentes y camisetas repetidas', async () => {
    const base = await crearDocumento(10_000);
    const evento = base.eventos[0]!;
    const partidosInvalidos = [
      {
        ...base,
        eventos: [evento, { ...evento, ordenCreacion: evento.ordenCreacion + 1 }],
      },
      {
        ...base,
        eventos: [{ ...evento, jugadorId: 'jugador-ausente' }],
      },
      {
        ...base,
        eventos: [{ ...evento, equipoId: 'equipo-ausente' }],
      },
      {
        ...base,
        partido: {
          ...base.partido,
          jugadores: base.partido.jugadores.map((jugador, indice) =>
            indice === 1 ? { ...jugador, numero: 1 } : jugador,
          ),
        },
      },
    ];

    for (const documento of partidosInvalidos) {
      expect(() =>
        parsearRespaldoPartidos(
          serializarRespaldoPartidos([documento], 20_000),
        ),
      ).toThrow();
    }
  });

  it('hace ida y vuelta con todos los tipos de evento', async () => {
    const base = await crearDocumento(10_000);
    const tiposYDatos: Array<[TipoEvento, Record<string, unknown>]> = [
      ['tiro2', {}],
      ['tiro3', {}],
      ['tiroLibre', {}],
      ['rebote', { tipo: 'ofensivo' }],
      ['falta', { tipo: 'tecnica', sobreTiro: 'ninguno', tirosLibres: 0 }],
      ['perdida', { tipo: 'otra' }],
      ['robo', {}],
      ['tapon', {}],
      ['tiempoMuerto', {}],
      ['sustitucion', { sale: 'local-1', entra: 'local-2' }],
    ];
    const documento = {
      ...base,
      eventos: tiposYDatos.map(([tipo, datos], indice) =>
        eventoPrueba(base.id, `evento-${indice}`, tipo, datos),
      ),
    };

    expect(
      parsearRespaldoPartidos(
        serializarRespaldoPartidos([documento], 20_000),
      )[0]?.eventos,
    ).toEqual(documento.eventos);
  });

  it('exporta datos estructuralmente inválidos y devuelve advertencias no bloqueantes', async () => {
    const base = await crearDocumento(10_000);
    const corrupto = {
      ...base,
      partido: { ...base.partido, jugadores: 'incorrecto' },
    } as unknown as DocumentoPartidoV1;

    expect(obtenerAdvertenciasRespaldoPartidos([corrupto])).toHaveLength(1);
    expect(() => serializarRespaldoPartidos([corrupto], 20_000)).not.toThrow();
    expect(() =>
      parsearRespaldoPartidos(serializarRespaldoPartidos([corrupto], 20_000)),
    ).toThrow();
  });

  it('rechaza JSON, tipo, versión y estructura inválidos sin guardar', async () => {
    const documento = await crearDocumento(10_000);
    const entradas = [
      '{',
      JSON.stringify({ ...crearRespaldoPartidos([documento], 1), tipo: 'otro' }),
      JSON.stringify({ ...crearRespaldoPartidos([documento], 1), version: 2 }),
      JSON.stringify({
        tipo: 'bk-stats-respaldo',
        version: 1,
        exportadoEn: 1,
        partidos: [
          {
            ...documento,
            partido: { ...documento.partido, equipos: [] },
          },
        ],
      }),
      JSON.stringify({
        tipo: 'bk-stats-respaldo',
        version: 1,
        exportadoEn: 1,
        partidos: [
          {
            ...documento,
            eventos: documento.eventos.map((evento) => ({
              ...evento,
              relojMs: 'incorrecto',
            })),
          },
        ],
      }),
      JSON.stringify({
        tipo: 'bk-stats-respaldo',
        version: 1,
        exportadoEn: 1,
        partidos: [
          {
            ...documento,
            eventos: documento.eventos.map((evento) => ({
              ...evento,
              datos: { ...evento.datos, resultado: 'desconocido' },
            })),
          },
        ],
      }),
    ];

    for (const contenido of entradas) {
      const destino = new RepositorioPartidosMemoria();
      await expect(
        importarRespaldoPartidos(
          contenido,
          destino,
          async () => 'omitir',
          (_partido, intento) => `copia-${intento}`,
        ),
      ).rejects.toThrow();
      expect(await destino.listar()).toHaveLength(0);
    }

    const versionDesconocida = crearRespaldoPartidos([documento], 1);
    versionDesconocida.partidos[0]!.version = 2 as 1;
    expect(() =>
      parsearRespaldoPartidos(JSON.stringify(versionDesconocida)),
    ).toThrow('Versión de partido no soportada: 2');
  });

  it('valida estructuras corruptas antes de iniciar la importación', async () => {
    const valido = await crearDocumento(10_000);
    const invalido = {
      ...valido,
      partido: { ...valido.partido, jugadores: 'incorrecto' },
    } as unknown as DocumentoPartidoV1;
    const destino = new RepositorioPartidosMemoria();

    await expect(
      ejecutarImportacionPartidos(
        [valido, invalido],
        destino,
        async () => 'omitir',
        (_partido, intento) => `copia-${intento}`,
      ),
    ).rejects.toThrow('Falta la lista de jugadores del partido');
    expect(await destino.listar()).toHaveLength(0);
  });

  it('reemplaza, copia u omite cuando el id ya existe', async () => {
    const original = await crearDocumento(10_000);
    const reemplazo = { ...original, actualizadoEn: 99_000 };

    const repoReemplazo = new RepositorioPartidosMemoria();
    await repoReemplazo.guardar(original);
    await ejecutarImportacionPartidos(
      [reemplazo],
      repoReemplazo,
      async () => 'reemplazar',
      (_partido, intento) => `copia-${intento}`,
    );
    expect((await repoReemplazo.obtener(original.id))?.actualizadoEn).toBe(
      99_000,
    );

    const repoCopia = new RepositorioPartidosMemoria();
    await repoCopia.guardar(original);
    await ejecutarImportacionPartidos(
      [reemplazo],
      repoCopia,
      async () => 'copia',
      (_partido, intento) => `copia-${intento}`,
    );
    expect(await repoCopia.obtener(original.id)).toEqual(original);
    expect((await repoCopia.obtener('copia-1'))?.partido.id).toBe('copia-1');
    expect((await repoCopia.obtener('copia-1'))?.eventos[0]?.partidoId).toBe(
      'copia-1',
    );

    const repoOmitir = new RepositorioPartidosMemoria();
    await repoOmitir.guardar(original);
    const resultado = await ejecutarImportacionPartidos(
      [reemplazo],
      repoOmitir,
      async () => 'omitir',
      (_partido, intento) => `copia-${intento}`,
    );
    expect(resultado.omitidos).toBe(1);
    expect((await repoOmitir.obtener(original.id))?.actualizadoEn).toBe(
      original.actualizadoEn,
    );
  });

  it('ordena en juego antes que finalizados y por creación descendente', async () => {
    const anterior = await crearDocumento(10_000);
    const reciente = await crearDocumento(20_000);
    const finalizado = { ...(await crearDocumento(30_000)), estado: 'finalizado' as const };

    expect(
      ordenarPartidos([anterior, finalizado, reciente]).map(
        (partido) => partido.id,
      ),
    ).toEqual([reciente.id, anterior.id, finalizado.id]);
  });

  it('elimina solo el partido indicado y reabre uno finalizado', async () => {
    const finalizado = await crearDocumento(10_000, 'finalizado');
    const enJuego = await crearDocumento(20_000);
    const repositorio = new RepositorioPartidosMemoria();
    await repositorio.guardar(finalizado);
    await repositorio.guardar(enJuego);
    const tienda = crearTiendaPartido(undefined, undefined, repositorio);

    await tienda.getState().eliminarPartidoGuardado(enJuego.id);
    expect(await repositorio.obtener(enJuego.id)).toBeNull();
    expect(await repositorio.obtener(finalizado.id)).not.toBeNull();

    await tienda.getState().reabrirPartidoGuardado(finalizado.id, 50_000);
    const reabierto = await repositorio.obtener(finalizado.id);
    expect(reabierto?.estado).toBe('en_juego');
    expect(reabierto?.actualizadoEn).toBe(50_000);
    expect(reabierto?.reloj.estabaCorriendo).toBe(false);
  });

  it('retoma un partido guardado con reloj pausado y el tiempo del snapshot', async () => {
    const documento = await crearDocumento(10_000);
    const repositorio = new RepositorioPartidosMemoria();
    const conRelojCorriendo = {
      ...documento,
      reloj: {
        ...documento.reloj,
        restanteMs: 177_000,
        estabaCorriendo: true,
      },
    };
    await repositorio.guardar(conRelojCorriendo);
    const tienda = crearTiendaPartido(undefined, undefined, repositorio);

    expect(
      await tienda
        .getState()
        .retomarPartidoGuardado(documento.id, 100_000),
    ).toBe(true);
    expect(tienda.getState().reloj.corriendo).toBe(false);
    expect(tienda.getState().reloj.restanteBaseMs).toBe(177_000);
    expect(tienda.getState().avisoRelojRetomado).toBe(true);
  });

  it('sanea nombres de archivo para un partido y para todos', async () => {
    const partido = await crearDocumento(10_000);
    expect(nombreArchivoPartido(partido, new Date(2025, 0, 2))).toBe(
      'partido-condores-local-vs-visitantes-2-2025-01-02.json',
    );
    expect(nombreArchivoRespaldoCompleto(new Date(2025, 0, 2))).toBe(
      'bk-stats-respaldo-2025-01-02.json',
    );
  });
});
