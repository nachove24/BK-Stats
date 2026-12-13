import { describe, expect, it } from 'vitest';
import type { ConfiguracionPartido } from './configuracionPartido.ts';
import { validarConfiguracionPartido } from './configuracionPartido.ts';

function crearConfiguracionValida(): ConfiguracionPartido {
  const crearEquipo = (
    nombre: string,
    colorId: 'azul' | 'rojo',
    prefijo: string,
  ) => ({
    nombre,
    colorId,
    jugadores: Array.from({ length: 5 }, (_, indice) => ({
      id: `${prefijo}-${indice + 1}`,
      numero: String(indice + 1),
      nombre: `${nombre} Jugador ${indice + 1}`,
      inicial: true,
    })),
  });

  return {
    equipos: [
      crearEquipo('Local', 'azul', 'local'),
      crearEquipo('Rival', 'rojo', 'rival'),
    ],
    duracionPeriodoMinutos: '10',
    periodosRegulares: '4',
    duracionProrrogaMinutos: '5',
    modoSoloMiEquipo: false,
  };
}

function contieneError(
  configuracion: ConfiguracionPartido,
  campo: string,
): boolean {
  return validarConfiguracionPartido(configuracion).some(
    (error) => error.campo === campo,
  );
}

describe('validarConfiguracionPartido', () => {
  it('acepta una configuración con planteles y quintetos completos', () => {
    expect(validarConfiguracionPartido(crearConfiguracionValida())).toEqual([]);
  });

  it('marca los dos jugadores cuando el número está repetido', () => {
    const configuracion = crearConfiguracionValida();
    configuracion.equipos[0].jugadores[1]!.numero =
      configuracion.equipos[0].jugadores[0]!.numero;

    const campos = validarConfiguracionPartido(configuracion).map(
      (error) => error.campo,
    );
    expect(campos).toContain('equipos.0.jugadores.0.numero');
    expect(campos).toContain('equipos.0.jugadores.1.numero');
  });

  it('rechaza números fuera del rango entero de 0 a 99', () => {
    const configuracion = crearConfiguracionValida();
    configuracion.equipos[0].jugadores[0]!.numero = '100';

    expect(contieneError(configuracion, 'equipos.0.jugadores.0.numero')).toBe(
      true,
    );
  });

  it('rechaza nombres de jugador vacíos', () => {
    const configuracion = crearConfiguracionValida();
    configuracion.equipos[1].jugadores[2]!.nombre = '  ';

    expect(contieneError(configuracion, 'equipos.1.jugadores.2.nombre')).toBe(
      true,
    );
  });

  it('rechaza planteles con menos de cinco o más de quince jugadores', () => {
    const pocos = crearConfiguracionValida();
    pocos.equipos[0].jugadores.pop();
    expect(contieneError(pocos, 'equipos.0.jugadores')).toBe(true);

    const muchos = crearConfiguracionValida();
    for (let indice = 5; indice < 16; indice += 1) {
      muchos.equipos[0].jugadores.push({
        id: `local-${indice + 1}`,
        numero: String(indice + 1),
        nombre: `Jugador ${indice + 1}`,
        inicial: false,
      });
    }
    expect(muchos.equipos[0].jugadores).toHaveLength(16);
    expect(contieneError(muchos, 'equipos.0.jugadores')).toBe(true);
  });

  it('requiere exactamente cinco titulares por equipo', () => {
    const configuracion = crearConfiguracionValida();
    configuracion.equipos[0].jugadores[0]!.inicial = false;

    expect(
      contieneError(configuracion, 'equipos.0.quintetoInicial'),
    ).toBe(true);
  });

  it.each(['0', '-1'])(
    'rechaza una duración de período no positiva (%s)',
    (duracion) => {
      const configuracion = crearConfiguracionValida();
      configuracion.duracionPeriodoMinutos = duracion;

      expect(contieneError(configuracion, 'duracionPeriodoMinutos')).toBe(true);
    },
  );
});
