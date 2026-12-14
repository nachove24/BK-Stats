import { describe, expect, it } from 'vitest';
import { RepositorioEquiposConRespaldo } from '../persistencia/RepositorioEquiposConRespaldo.ts';
import { RepositorioEquiposMemoria } from '../persistencia/RepositorioEquiposMemoria.ts';
import {
  migrarEquipo,
  type EquipoGuardado,
  type RepositorioEquipos,
} from '../persistencia/RepositorioEquipos.ts';
import {
  aplicarEquipoGuardado,
  crearDocumentoEquipoGuardado,
  duplicarEquipoGuardado,
  equipoGuardadoYaElegido,
  equipoGuardadoElegibleParaPartido,
  validarEquipoGuardado,
  type EquipoEdicion,
} from './equiposGuardados.ts';
import {
  crearConfiguracionVacia,
  crearPartidoDesdeConfiguracion,
} from './configuracionPartido.ts';

function crearEquipo(id: string, nombre = id): EquipoGuardado {
  return {
    version: 1,
    id,
    nombre,
    color: '#2563eb',
    jugadores: Array.from({ length: 5 }, (_, indice) => ({
      id: `${id}-jugador-${indice + 1}`,
      numero: indice + 1,
      nombre: `${nombre} ${indice + 1}`,
    })),
    creadoEn: 100,
    actualizadoEn: 100,
  };
}

function crearEdicion(equipo: EquipoGuardado): EquipoEdicion {
  return {
    nombre: equipo.nombre,
    color: equipo.color,
    jugadores: equipo.jugadores.map((jugador) => ({
      id: jugador.id,
      numero: String(jugador.numero),
      nombre: jugador.nombre,
    })),
  };
}

describe('RepositorioEquiposMemoria', () => {
  it('crea, edita, lista por nombre y elimina equipos', async () => {
    const repositorio = new RepositorioEquiposMemoria();
    const zeta = crearEquipo('zeta', 'Zeta');
    const alfa = crearEquipo('alfa', 'Alfa');
    await repositorio.guardar(zeta);
    await repositorio.guardar(alfa);

    const editado = { ...alfa, nombre: 'Beta', actualizadoEn: 200 };
    await repositorio.guardar(editado);
    expect((await repositorio.listar()).map((equipo) => equipo.nombre)).toEqual([
      'Beta',
      'Zeta',
    ]);
    expect(await repositorio.obtener('alfa')).toEqual(editado);

    await repositorio.eliminar('alfa');
    expect(await repositorio.obtener('alfa')).toBeNull();
    expect((await repositorio.listar()).map((equipo) => equipo.id)).toEqual([
      'zeta',
    ]);
  });

  it('continúa en memoria y avisa si falla IndexedDB', async () => {
    const fallido: RepositorioEquipos = {
      guardar: async () => {
        throw new Error('almacenamiento denegado');
      },
      obtener: async () => {
        throw new Error('almacenamiento denegado');
      },
      listar: async () => {
        throw new Error('almacenamiento denegado');
      },
      eliminar: async () => {
        throw new Error('almacenamiento denegado');
      },
    };
    const repositorio = new RepositorioEquiposConRespaldo(fallido);
    const equipo = crearEquipo('fallback');

    await repositorio.guardar(equipo);

    expect(repositorio.persistencia).toBe('memoria');
    expect(repositorio.aviso).toContain('almacenamiento denegado');
    expect(await repositorio.obtener(equipo.id)).toEqual(equipo);
  });
});

describe('migrarEquipo', () => {
  it('acepta la versión 1 y rechaza versiones desconocidas', () => {
    const equipo = crearEquipo('equipo');
    expect(migrarEquipo(equipo)).toEqual(equipo);
    expect(() => migrarEquipo({ ...equipo, version: 2 })).toThrow(
      'Versión de equipo no soportada: 2.',
    );
  });
});

describe('utilidades de Mis equipos', () => {
  it('duplica con identificadores de equipo y jugadores nuevos', () => {
    const original = crearEquipo('original', 'Club');
    let siguienteId = 0;
    const copia = duplicarEquipoGuardado(
      original,
      [original],
      300,
      () => `nuevo-${++siguienteId}`,
    );

    expect(copia.nombre).toBe('Club (copia)');
    expect(copia.id).not.toBe(original.id);
    expect(copia.jugadores.map((jugador) => jugador.id)).not.toEqual(
      original.jugadores.map((jugador) => jugador.id),
    );
    expect(copia.jugadores).toHaveLength(5);
  });

  it('valida nombre, números, nombres y límites de plantel 3-20', () => {
    const existente = crearEquipo('existente', 'Club');
    const valido = crearEdicion(crearEquipo('nuevo', 'Otro'));

    expect(
      validarEquipoGuardado({ ...valido, nombre: ' ' }, [existente]).map(
        (error) => error.campo,
      ),
    ).toContain('nombre');
    expect(
      validarEquipoGuardado({ ...valido, nombre: ' club ' }, [existente]).map(
        (error) => error.campo,
      ),
    ).toContain('nombre');

    const repetidos = crearEdicion(crearEquipo('repetidos'));
    repetidos.jugadores[1]!.numero = repetidos.jugadores[0]!.numero;
    expect(
      validarEquipoGuardado(repetidos, []).map((error) => error.campo),
    ).toContain('jugadores.0.numero');

    const fueraDeRango = crearEdicion(crearEquipo('rango'));
    fueraDeRango.jugadores[0]!.numero = '100';
    expect(
      validarEquipoGuardado(fueraDeRango, []).map((error) => error.campo),
    ).toContain('jugadores.0.numero');

    const nombreVacio = crearEdicion(crearEquipo('nombre'));
    nombreVacio.jugadores[0]!.nombre = ' ';
    expect(
      validarEquipoGuardado(nombreVacio, []).map((error) => error.campo),
    ).toContain('jugadores.0.nombre');

    const pocos = crearEdicion(crearEquipo('pocos'));
    pocos.jugadores.splice(0, 3);
    expect(
      validarEquipoGuardado(pocos, []).map((error) => error.campo),
    ).toContain('jugadores');

    for (const cantidad of [3, 4, 5, 20]) {
      const plantel = crearEdicion(crearEquipo(`plantel-${cantidad}`));
      for (let indice = 5; indice < cantidad; indice += 1) {
        plantel.jugadores.push({
          id: `nuevo-${indice}`,
          numero: String(indice + 1),
          nombre: `Jugador ${indice + 1}`,
        });
      }
      plantel.jugadores.splice(cantidad);
      expect(validarEquipoGuardado(plantel, []).some(
        (error) => error.campo === 'jugadores',
      )).toBe(false);
    }

    const muchos = crearEdicion(crearEquipo('muchos'));
    for (let indice = 5; indice < 21; indice += 1) {
      muchos.jugadores.push({
        id: `nuevo-${indice}`,
        numero: String(indice),
        nombre: `Jugador ${indice}`,
      });
    }
    expect(
      validarEquipoGuardado(muchos, []).map((error) => error.campo),
    ).toContain('jugadores');
  });

  it('marca como incompleto al migrar un equipo fuera de 3-20', () => {
    const dos = {
      ...crearEquipo('dos'),
      jugadores: crearEquipo('dos').jugadores.slice(0, 2),
      incompleto: true,
    };
    const veintiuno = {
      ...crearEquipo('veintiuno'),
      jugadores: Array.from({ length: 21 }, (_, indice) => ({
        id: `j-${indice}`,
        numero: indice,
        nombre: `Jugador ${indice}`,
      })),
      incompleto: true,
    };

    expect(migrarEquipo(dos)).toEqual(dos);
    expect(migrarEquipo(veintiuno)).toEqual(veintiuno);
    expect(() => migrarEquipo({ ...dos, incompleto: false })).toThrow(
      'entre 3 y 20 jugadores',
    );
  });

  it('copia el equipo al formulario con los mismos ids y limpia el quinteto', () => {
    const guardado = crearEquipo('biblioteca', 'Club');
    const configuracion = crearConfiguracionVacia();
    const actualizada = aplicarEquipoGuardado(configuracion, 0, guardado);

    expect(actualizada.equipos[0].nombre).toBe('Club');
    expect(actualizada.equipos[0].colorId).toBe('azul');
    expect(actualizada.equipos[0].jugadores.map((jugador) => jugador.id)).toEqual(
      guardado.jugadores.map((jugador) => jugador.id),
    );
    expect(actualizada.equipos[0].jugadores.every((jugador) => !jugador.inicial))
      .toBe(true);
  });

  it('impide elegir el mismo equipo guardado para ambos lados', () => {
    expect(equipoGuardadoYaElegido(['equipo-a', null], 1, 'equipo-a')).toBe(
      true,
    );
    expect(equipoGuardadoYaElegido(['equipo-a', null], 1, 'equipo-b')).toBe(
      false,
    );
  });

  it('no permite elegir un equipo de cuatro jugadores para un partido 5x5', () => {
    const cuatro = {
      ...crearEquipo('cuatro'),
      jugadores: crearEquipo('cuatro').jugadores.slice(0, 4),
    };
    expect(equipoGuardadoElegibleParaPartido(cuatro)).toBe(false);
    expect(equipoGuardadoElegibleParaPartido(crearEquipo('cinco'))).toBe(true);
    expect(
      equipoGuardadoElegibleParaPartido({
        ...crearEquipo('incompleto'),
        incompleto: true,
      }),
    ).toBe(false);
  });

  it('conserva una copia independiente en el partido y los ids al editar jugadores', () => {
    const guardado = crearEquipo('local', 'Club Local');
    const edicion = crearEdicion(guardado);
    edicion.jugadores[0]!.numero = '11';
    edicion.jugadores[0]!.nombre = 'Nombre actualizado';
    const actualizado = crearDocumentoEquipoGuardado(
      edicion,
      guardado,
      200,
      () => 'no-debe-usarse',
    );
    expect(actualizado.jugadores[0]!.id).toBe(guardado.jugadores[0]!.id);

    let configuracion = aplicarEquipoGuardado(
      crearConfiguracionVacia(),
      0,
      actualizado,
    );
    configuracion = {
      ...configuracion,
      equipos: [
        {
          ...configuracion.equipos[0],
          jugadores: configuracion.equipos[0].jugadores.map((jugador) => ({
            ...jugador,
            inicial: true,
          })),
        },
        {
          ...configuracion.equipos[1],
          jugadores: configuracion.equipos[1].jugadores.map(
            (jugador, indice) => ({
              ...jugador,
              numero: String(indice + 1),
              nombre: `Rival ${indice + 1}`,
              inicial: true,
            }),
          ),
        },
      ],
    };
    const partido = crearPartidoDesdeConfiguracion(configuracion, 500).partido;

    const edicionPosterior = crearEdicion(actualizado);
    edicionPosterior.jugadores[0]!.nombre = 'Cambio posterior';
    const equipoPosterior = crearDocumentoEquipoGuardado(
      edicionPosterior,
      actualizado,
      300,
    );

    expect(partido.jugadores[0]!.nombre).toBe('Nombre actualizado');
    expect(equipoPosterior.jugadores[0]!.nombre).toBe('Cambio posterior');
    expect(partido.jugadores[0]!.id).toBe(actualizado.jugadores[0]!.id);
  });
});
