import { describe, expect, it } from 'vitest';
import { RepositorioEquiposMemoria } from './RepositorioEquiposMemoria.ts';
import type { EquipoGuardado } from './RepositorioEquipos.ts';
import {
  analizarRespaldoEquipos,
  crearRespaldoDesdeRepositorioEquipos,
  ejecutarImportacionEquipos,
  importarRespaldoEquipos,
  nombreArchivoEquipo,
  nombreArchivoRespaldoEquipos,
  obtenerAdvertenciasRespaldoEquipos,
  parsearRespaldoEquipos,
  serializarRespaldoEquipos,
  TIPO_RESPALDO_EQUIPOS,
  type ConflictoEquipo,
  type DecisionConflictoEquipo,
} from './respaldoEquipos.ts';

function crearEquipo(id: string, nombre = 'Halcones'): EquipoGuardado {
  return {
    version: 1,
    id,
    nombre,
    color: '#2563eb',
    jugadores: Array.from({ length: 5 }, (_, indice) => ({
      id: `${id}-jugador-${indice + 1}`,
      numero: indice + 1,
      nombre: `Jugador ${indice + 1}`,
    })),
    creadoEn: 100,
    actualizadoEn: 200,
  };
}

function conCantidadJugadores(
  equipo: EquipoGuardado,
  cantidad: number,
): EquipoGuardado {
  return {
    ...equipo,
    jugadores: Array.from({ length: cantidad }, (_, indice) => ({
      id: `${equipo.id}-jugador-${indice + 1}`,
      numero: indice % 100,
      nombre: `Jugador ${indice + 1}`,
    })),
  };
}

function crearTextoRespaldo(
  equipos: unknown[],
  opciones: { tipo?: string; version?: number } = {},
): string {
  return JSON.stringify({
    tipo: opciones.tipo ?? TIPO_RESPALDO_EQUIPOS,
    version: opciones.version ?? 1,
    exportadoEn: 300,
    equipos,
  });
}

function resolverCon(decision: DecisionConflictoEquipo) {
  return async (_conflicto: ConflictoEquipo) => decision;
}

function generarIdsSecuenciales(): (tipo: string) => string {
  let siguiente = 0;
  return (tipo) => `${tipo}-${++siguiente}`;
}

describe('respaldo de equipos', () => {
  it('exporta e importa un equipo conservando sus ids de jugadores', async () => {
    const equipo = crearEquipo('equipo-1');
    const contenido = serializarRespaldoEquipos([equipo], 500);
    const repositorio = new RepositorioEquiposMemoria();

    await importarRespaldoEquipos(
      contenido,
      repositorio,
      resolverCon('omitir'),
    );

    expect(await repositorio.obtener(equipo.id)).toEqual(equipo);
  });

  it('exporta todos los equipos e importa el respaldo completo', async () => {
    const origen = new RepositorioEquiposMemoria();
    const equipos = [
      crearEquipo('equipo-b', 'Búhos'),
      crearEquipo('equipo-a', 'Águilas'),
    ];
    for (const equipo of equipos) await origen.guardar(equipo);
    const respaldo = await crearRespaldoDesdeRepositorioEquipos(origen, 500);
    const destino = new RepositorioEquiposMemoria();

    const resultado = await importarRespaldoEquipos(
      JSON.stringify(respaldo),
      destino,
      resolverCon('omitir'),
    );

    expect(resultado).toEqual({ importados: 2, omitidos: 0 });
    expect(await destino.listar()).toEqual(
      expect.arrayContaining(equipos),
    );
  });

  it.each([
    ['JSON inválido', '{', 'JSON válido'],
    [
      'tipo incorrecto',
      crearTextoRespaldo([crearEquipo('a')], { tipo: 'otro-tipo' }),
      'Tipo de respaldo no reconocido',
    ],
    [
      'versión de respaldo desconocida',
      crearTextoRespaldo([crearEquipo('a')], { version: 2 }),
      'Versión de respaldo de equipos no soportada',
    ],
    [
      'versión de equipo desconocida',
      crearTextoRespaldo([{ ...crearEquipo('a'), version: 9 }]),
      'Versión de equipo no soportada',
    ],
    [
      'tipo de dato incorrecto',
      crearTextoRespaldo([{ ...crearEquipo('a'), color: 123 } as unknown as EquipoGuardado]),
      'campos obligatorios inválidos',
    ],
    [
      'id de equipo repetido',
      crearTextoRespaldo([crearEquipo('a'), crearEquipo('a', 'Duplicado')]),
      'id de equipo a está repetido',
    ],
    [
      'id de jugador repetido',
      crearTextoRespaldo([
        {
          ...crearEquipo('a'),
          jugadores: crearEquipo('a').jugadores.map((jugador, indice) => ({
            ...jugador,
            id: indice === 1 ? 'a-jugador-1' : jugador.id,
          })),
        },
      ]),
      'identificador de jugador a-jugador-1 está repetido',
    ],
    [
      'número de camiseta repetido',
      crearTextoRespaldo([
        {
          ...crearEquipo('a'),
          jugadores: crearEquipo('a').jugadores.map((jugador, indice) => ({
            ...jugador,
            numero: indice === 1 ? 1 : jugador.numero,
          })),
        },
      ]),
      'número 1 está repetido',
    ],
    [
      'número de camiseta fuera de rango',
      crearTextoRespaldo([
        {
          ...crearEquipo('a'),
          jugadores: crearEquipo('a').jugadores.map((jugador, indice) => ({
            ...jugador,
            numero: indice === 0 ? 100 : jugador.numero,
          })),
        },
      ]),
      'entero entre 0 y 99',
    ],
  ])('rechaza %s sin escribir equipos', async (_caso, contenido, mensaje) => {
    const repositorio = new RepositorioEquiposMemoria();

    await expect(
      importarRespaldoEquipos(
        contenido,
        repositorio,
        resolverCon('omitir'),
      ),
    ).rejects.toThrow(String(mensaje));
    expect(await repositorio.listar()).toEqual([]);
  });

  it('importa equipos fuera de rango como incompletos y normaliza colores', async () => {
    const equipo = {
      ...conCantidadJugadores(crearEquipo('fuera-de-reglas'), 2),
      color: '#000000',
    };
    const contenido = serializarRespaldoEquipos([equipo], 500);
    const importado = parsearRespaldoEquipos(contenido);
    const analisis = analizarRespaldoEquipos(contenido);
    const destino = new RepositorioEquiposMemoria();

    await importarRespaldoEquipos(
      contenido,
      destino,
      resolverCon('omitir'),
    );

    expect(importado[0]?.incompleto).toBe(true);
    expect(importado[0]?.color).toBe('#2563eb');
    expect(analisis.advertencias).toEqual([
      expect.stringContaining('color fuera de la paleta'),
      expect.stringContaining('2 jugadores'),
    ]);
    expect(await destino.obtener(equipo.id)).toEqual(importado[0]);
    expect(obtenerAdvertenciasRespaldoEquipos([equipo])).toEqual([
      expect.stringContaining('color fuera de la paleta'),
      expect.stringContaining('2 jugadores'),
    ]);
  });

  it.each([2, 3, 4, 5, 20, 21])(
    'procesa un plantel de %i jugadores según los nuevos límites',
    (cantidad) => {
      const equipo = conCantidadJugadores(
        crearEquipo(`tamaño-${cantidad}`),
        cantidad,
      );
      const importado = parsearRespaldoEquipos(
        serializarRespaldoEquipos([equipo], 500),
      )[0]!;

      expect(importado.incompleto).toBe(
        cantidad < 3 || cantidad > 20 ? true : undefined,
      );
    },
  );

  it('exporta un equipo corrupto y devuelve advertencia sin bloquear la descarga', () => {
    const corrupto = {
      ...crearEquipo('corrupto'),
      jugadores: 'incorrecto',
    } as unknown as EquipoGuardado;

    expect(obtenerAdvertenciasRespaldoEquipos([corrupto])).toHaveLength(1);
    expect(() => serializarRespaldoEquipos([corrupto], 500)).not.toThrow();
    expect(() =>
      parsearRespaldoEquipos(serializarRespaldoEquipos([corrupto], 500)),
    ).toThrow();
  });

  it('indica que los respaldos de partidos se importan desde Mis partidos', () => {
    const contenido = crearTextoRespaldo([], { tipo: 'bk-stats-respaldo' });
    expect(() => parsearRespaldoEquipos(contenido)).toThrow(
      'Este archivo es un respaldo de partidos. Importalo desde «Mis partidos».',
    );
  });

  it('valida todo el archivo antes de guardar el primer equipo', async () => {
    const valido = crearEquipo('valido');
    const invalido = {
      ...crearEquipo('invalido'),
      nombre: 123,
    } as unknown as EquipoGuardado;
    const repositorio = new RepositorioEquiposMemoria();

    await expect(
      importarRespaldoEquipos(
        crearTextoRespaldo([valido, invalido]),
        repositorio,
        resolverCon('omitir'),
      ),
    ).rejects.toThrow('Equipo «invalido»');
    expect(await repositorio.listar()).toEqual([]);
  });

  it('resuelve un conflicto por id reemplazando el documento existente', async () => {
    const repositorio = new RepositorioEquiposMemoria();
    await repositorio.guardar(crearEquipo('mismo-id', 'Original'));
    const importado = crearEquipo('mismo-id', 'Importado');

    const resultado = await importarRespaldoEquipos(
      serializarRespaldoEquipos([importado], 400),
      repositorio,
      resolverCon('reemplazar'),
    );

    expect(resultado).toEqual({ importados: 1, omitidos: 0 });
    expect(await repositorio.obtener('mismo-id')).toEqual(importado);
  });

  it('resuelve un conflicto por id guardando copia con ids nuevos o lo omite', async () => {
    const equipoOriginal = crearEquipo('mismo-id', 'Original');
    const importado = crearEquipo('mismo-id', 'Importado');
    const copiaRepo = new RepositorioEquiposMemoria();
    await copiaRepo.guardar(equipoOriginal);
    const resultadoCopia = await ejecutarImportacionEquipos(
      [importado],
      copiaRepo,
      resolverCon('copia'),
      generarIdsSecuenciales(),
    );
    const equiposCopia = await copiaRepo.listar();
    const copia = equiposCopia.find((equipo) => equipo.id !== equipoOriginal.id);

    expect(resultadoCopia).toEqual({ importados: 1, omitidos: 0 });
    expect(copia?.nombre).toBe('Importado (importado)');
    expect(copia?.jugadores.map((jugador) => jugador.id)).not.toEqual(
      importado.jugadores.map((jugador) => jugador.id),
    );
    expect(await copiaRepo.obtener(equipoOriginal.id)).toEqual(equipoOriginal);

    const omitirRepo = new RepositorioEquiposMemoria();
    await omitirRepo.guardar(equipoOriginal);
    const resultadoOmitir = await ejecutarImportacionEquipos(
      [importado],
      omitirRepo,
      resolverCon('omitir'),
    );
    expect(resultadoOmitir).toEqual({ importados: 0, omitidos: 1 });
    expect(await omitirRepo.listar()).toEqual([equipoOriginal]);
  });

  it('resuelve conflictos por nombre con una copia de nombre único', async () => {
    const repositorio = new RepositorioEquiposMemoria();
    await repositorio.guardar(crearEquipo('existente', 'Club'));
    await repositorio.guardar(crearEquipo('copia-previa', 'Club (importado)'));
    const importado = crearEquipo('nuevo-id', 'Club');
    const resultado = await ejecutarImportacionEquipos(
      [importado],
      repositorio,
      resolverCon('copia'),
      generarIdsSecuenciales(),
    );
    const equipos = await repositorio.listar();

    expect(resultado).toEqual({ importados: 1, omitidos: 0 });
    expect(equipos.find((equipo) => equipo.id.startsWith('equipo-importado'))?.nombre)
      .toBe('Club (importado 2)');
    expect(new Set(equipos.map((equipo) => equipo.nombre)).size).toBe(3);
  });

  it('sanea acentos, espacios y símbolos en los nombres de archivo', () => {
    const fecha = new Date(2026, 11, 13);
    expect(
      nombreArchivoEquipo(crearEquipo('equipo', 'Águilas & Ñandú!'), fecha),
    ).toBe('equipo-aguilas-nandu-2026-12-13.json');
    expect(nombreArchivoRespaldoEquipos(fecha)).toBe(
      'bk-stats-equipos-2026-12-13.json',
    );
  });
});
