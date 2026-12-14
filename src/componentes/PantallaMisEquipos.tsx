import { useCallback, useEffect, useState } from 'react';
import {
  PALETA_COLORES_EQUIPO,
} from '../util/configuracionPartido.ts';
import {
  crearDocumentoEquipoGuardado,
  duplicarEquipoGuardado,
  generarIdEquipoGuardado,
  validarEquipoGuardado,
  type EquipoEdicion,
} from '../util/equiposGuardados.ts';
import type { EquipoGuardado } from '../persistencia/RepositorioEquipos.ts';
import { repositorioEquipos } from '../persistencia/crearRepositorioEquipos.ts';

interface PantallaMisEquiposProps {
  onVolver: () => void;
}

function crearEdicionVacia(): EquipoEdicion {
  return {
    nombre: '',
    color: PALETA_COLORES_EQUIPO[0].valor,
    jugadores: Array.from({ length: 5 }, () => ({
      id: generarIdEquipoGuardado('jugador-borrador'),
      numero: '',
      nombre: '',
    })),
  };
}

function crearEdicion(equipo: EquipoGuardado): EquipoEdicion {
  return {
    nombre: equipo.nombre,
    color: equipo.color,
    jugadores: equipo.jugadores.map((jugador) => ({
      ...jugador,
      numero: String(jugador.numero),
    })),
  };
}

function fechaLegible(fecha: number): string {
  return new Date(fecha).toLocaleString('es');
}

export function PantallaMisEquipos({ onVolver }: PantallaMisEquiposProps) {
  const [equipos, setEquipos] = useState<EquipoGuardado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [editor, setEditor] = useState<EquipoEdicion | null>(null);
  const [equipoEditandoId, setEquipoEditandoId] = useState<string | null>(null);
  const [errores, setErrores] = useState<
    { campo: string; mensaje: string }[]
  >([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargarEquipos = useCallback(async () => {
    setCargando(true);
    try {
      setEquipos(await repositorioEquipos.listar());
      setAviso(repositorioEquipos.aviso ?? null);
    } catch (causa) {
      setAviso(
        `No se pudieron cargar los equipos: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarEquipos();
  }, [cargarEquipos]);

  const errorDe = (campo: string) =>
    errores.find((error) => error.campo === campo)?.mensaje;

  const abrirNuevo = () => {
    setEquipoEditandoId(null);
    setEditor(crearEdicionVacia());
    setErrores([]);
    setMensaje(null);
  };

  const abrirEdicion = (equipo: EquipoGuardado) => {
    setEquipoEditandoId(equipo.id);
    setEditor(crearEdicion(equipo));
    setErrores([]);
    setMensaje(null);
  };

  const guardar = async () => {
    if (!editor) return;
    const validacion = validarEquipoGuardado(
      editor,
      equipos,
      equipoEditandoId,
    );
    setErrores(validacion);
    if (validacion.length > 0) return;

    try {
      const existente = equipoEditandoId
        ? equipos.find((equipo) => equipo.id === equipoEditandoId) ?? null
        : null;
      const documento = crearDocumentoEquipoGuardado(
        editor,
        existente,
        Date.now(),
      );
      await repositorioEquipos.guardar(documento);
      setEditor(null);
      setEquipoEditandoId(null);
      setErrores([]);
      setMensaje(`Se guardó «${documento.nombre}» en Mis equipos.`);
      await cargarEquipos();
    } catch (causa) {
      setAviso(
        `No se pudo guardar el equipo: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const duplicar = async (equipo: EquipoGuardado) => {
    try {
      const copia = duplicarEquipoGuardado(equipo, equipos, Date.now());
      await repositorioEquipos.guardar(copia);
      setMensaje(`Se creó «${copia.nombre}».`);
      setAviso(repositorioEquipos.aviso ?? null);
      await cargarEquipos();
    } catch (causa) {
      setAviso(
        `No se pudo duplicar el equipo: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const eliminar = async (equipo: EquipoGuardado) => {
    if (
      !window.confirm(
        `¿Eliminar «${equipo.nombre}» de Mis equipos? Esto no afecta a partidos ya guardados.`,
      )
    ) {
      return;
    }
    try {
      await repositorioEquipos.eliminar(equipo.id);
      setMensaje(`Se eliminó «${equipo.nombre}».`);
      setAviso(repositorioEquipos.aviso ?? null);
      await cargarEquipos();
    } catch (causa) {
      setAviso(
        `No se pudo eliminar el equipo: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const actualizarEditor = (actualizar: (anterior: EquipoEdicion) => EquipoEdicion) => {
    setEditor((anterior) => (anterior ? actualizar(anterior) : anterior));
  };

  const actualizarJugador = (
    jugadorId: string,
    actualizar: (anterior: EquipoEdicion['jugadores'][number]) => EquipoEdicion['jugadores'][number],
  ) => {
    actualizarEditor((anterior) => ({
      ...anterior,
      jugadores: anterior.jugadores.map((jugador) =>
        jugador.id === jugadorId ? actualizar(jugador) : jugador,
      ),
    }));
  };

  return (
    <section className="mis-equipos-contenedor" aria-label="Mis equipos">
      <header className="mis-equipos-cabecera">
        <div>
          <span className="configuracion-etiqueta">Biblioteca</span>
          <h1>Mis equipos</h1>
          <p>Guardá planteles para reutilizarlos en nuevos partidos.</p>
        </div>
        <div className="mis-equipos-acciones">
          <button type="button" className="btn-volver" onClick={onVolver}>
            Volver a configuración
          </button>
          <button
            type="button"
            className="btn-partido-primario"
            onClick={abrirNuevo}
          >
            Crear equipo
          </button>
        </div>
      </header>

      {aviso && (
        <p className="aviso-partidos" role="alert">
          {aviso}
        </p>
      )}
      {mensaje && (
        <p className="aviso-partidos aviso-partidos-exito" role="status">
          {mensaje}
        </p>
      )}

      {cargando ? (
        <p className="partidos-vacio" role="status">Cargando equipos…</p>
      ) : equipos.length === 0 ? (
        <p className="partidos-vacio">
          Todavía no hay equipos guardados. Creá uno o guardalo desde la
          configuración de un partido.
        </p>
      ) : (
        <div className="lista-equipos-guardados">
          {equipos.map((equipo) => (
            <article key={equipo.id} className="equipo-guardado">
              <span
                className="equipo-guardado-franja"
                style={{ backgroundColor: equipo.color }}
                aria-hidden="true"
              />
              <div className="equipo-guardado-info">
                <h2>{equipo.nombre}</h2>
                <p>
                  {equipo.jugadores.length} jugadores · Modificado{' '}
                  {fechaLegible(equipo.actualizadoEn)}
                </p>
              </div>
              <div className="equipo-guardado-acciones">
                <button
                  type="button"
                  className="btn-partido-secundario"
                  onClick={() => abrirEdicion(equipo)}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="btn-partido-secundario"
                  onClick={() => void duplicar(equipo)}
                >
                  Duplicar
                </button>
                <button
                  type="button"
                  className="btn-partido-peligro"
                  onClick={() => void eliminar(equipo)}
                >
                  Eliminar
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editor && (
        <div className="fondo-dialogo-equipos">
          <section
            className="dialogo-editor-equipo"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-editor-equipo"
          >
            <header className="editor-equipo-cabecera">
              <h2 id="titulo-editor-equipo">
                {equipoEditandoId ? 'Editar equipo' : 'Crear equipo'}
              </h2>
              <button
                type="button"
                className="btn-partido-secundario"
                onClick={() => setEditor(null)}
              >
                Cerrar
              </button>
            </header>

            <label className="campo-configuracion">
              Nombre del equipo
              <input
                type="text"
                maxLength={40}
                value={editor.nombre}
                onChange={(evento) => {
                  const nombre = evento.currentTarget.value;
                  actualizarEditor((anterior) => ({
                    ...anterior,
                    nombre,
                  }));
                }}
              />
              {errorDe('nombre') && (
                <span className="error-campo">{errorDe('nombre')}</span>
              )}
            </label>

            <fieldset className="selector-color">
              <legend>Color del equipo</legend>
              <div className="opciones-color">
                {PALETA_COLORES_EQUIPO.map((color) => (
                  <label key={color.id} className="opcion-color">
                    <input
                      type="radio"
                      name="color-equipo-guardado"
                      value={color.valor}
                      checked={editor.color === color.valor}
                      onChange={() =>
                        actualizarEditor((anterior) => ({
                          ...anterior,
                          color: color.valor,
                        }))
                      }
                    />
                    <span
                      className="muestra-color"
                      style={{ backgroundColor: color.valor }}
                    />
                    {color.nombre}
                  </label>
                ))}
              </div>
              {errorDe('color') && (
                <span className="error-campo">{errorDe('color')}</span>
              )}
            </fieldset>

            <div className="cabecera-plantel">
              <h3>Plantel</h3>
              <span>{editor.jugadores.length}/15</span>
            </div>
            {errorDe('jugadores') && (
              <p className="error-campo error-plantel" role="alert">
                {errorDe('jugadores')}
              </p>
            )}
            <div className="jugadores-configuracion">
              {editor.jugadores.map((jugador, indice) => (
                <div key={jugador.id} className="jugador-configuracion editor-jugador-equipo">
                  <label className="campo-jugador-configuracion campo-numero">
                    <span>Número</span>
                    <input
                      type="number"
                      min="0"
                      max="99"
                      step="1"
                      value={jugador.numero}
                      aria-label={`Número del jugador ${indice + 1}`}
                      onChange={(evento) => {
                        const numero = evento.currentTarget.value;
                        actualizarJugador(jugador.id, (anterior) => ({
                          ...anterior,
                          numero,
                        }));
                      }}
                    />
                    {errorDe(`jugadores.${indice}.numero`) && (
                      <span className="error-campo">
                        {errorDe(`jugadores.${indice}.numero`)}
                      </span>
                    )}
                  </label>
                  <label className="campo-jugador-configuracion campo-nombre-jugador">
                    <span>Nombre</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={jugador.nombre}
                      aria-label={`Nombre del jugador ${indice + 1}`}
                      onChange={(evento) => {
                        const nombre = evento.currentTarget.value;
                        actualizarJugador(jugador.id, (anterior) => ({
                          ...anterior,
                          nombre,
                        }));
                      }}
                    />
                    {errorDe(`jugadores.${indice}.nombre`) && (
                      <span className="error-campo">
                        {errorDe(`jugadores.${indice}.nombre`)}
                      </span>
                    )}
                  </label>
                  <button
                    type="button"
                    className="btn-quitar-jugador"
                    disabled={editor.jugadores.length <= 5}
                    onClick={() =>
                      actualizarEditor((anterior) => ({
                        ...anterior,
                        jugadores: anterior.jugadores.filter(
                          (actual) => actual.id !== jugador.id,
                        ),
                      }))
                    }
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn-agregar-jugador"
              disabled={editor.jugadores.length >= 15}
              onClick={() =>
                actualizarEditor((anterior) => ({
                  ...anterior,
                  jugadores: [
                    ...anterior.jugadores,
                    {
                      id: generarIdEquipoGuardado('jugador-borrador'),
                      numero: '',
                      nombre: '',
                    },
                  ],
                }))
              }
            >
              Agregar jugador
            </button>
            <div className="editor-equipo-acciones">
              <button
                type="button"
                className="btn-partido-secundario"
                onClick={() => setEditor(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-partido-primario"
                onClick={() => void guardar()}
              >
                Guardar equipo
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
