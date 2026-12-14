import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_JUGADORES_PLANTEL,
  MIN_JUGADORES_PLANTEL,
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
import {
  ejecutarImportacionEquipos,
  analizarRespaldoEquipos,
  nombreArchivoEquipo,
  nombreArchivoRespaldoEquipos,
  obtenerAdvertenciasRespaldoEquipos,
  serializarRespaldoEquipos,
  type ConflictoEquipo,
  type DecisionConflictoEquipo,
} from '../persistencia/respaldoEquipos.ts';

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

function descargarJson(nombre: string, contenido: string): void {
  const archivo = new Blob([contenido], { type: 'application/json' });
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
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
  const [importando, setImportando] = useState(false);
  const [resumenImportacion, setResumenImportacion] = useState<
    EquipoGuardado[] | null
  >(null);
  const [advertenciasImportacion, setAdvertenciasImportacion] = useState<
    string[]
  >([]);
  const [conflicto, setConflicto] = useState<ConflictoEquipo | null>(null);
  const selectorArchivo = useRef<HTMLInputElement>(null);
  const resolverConflictoRef = useRef<
    ((decision: DecisionConflictoEquipo) => void) | null
  >(null);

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

  const exportarEquipo = (equipo: EquipoGuardado) => {
    try {
      const advertencias = obtenerAdvertenciasRespaldoEquipos([equipo]);
      descargarJson(
        nombreArchivoEquipo(equipo),
        serializarRespaldoEquipos([equipo], Date.now()),
      );
      setAviso(
        advertencias.length
          ? `El archivo se exportó con advertencias de importación: ${advertencias.join('; ')}`
          : null,
      );
      setMensaje(`Se exportó «${equipo.nombre}».`);
    } catch (causa) {
      setAviso(
        `No se pudo exportar el equipo: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const exportarTodos = async () => {
    try {
      const documentos = await repositorioEquipos.listar();
      const advertencias = obtenerAdvertenciasRespaldoEquipos(documentos);
      descargarJson(
        nombreArchivoRespaldoEquipos(),
        serializarRespaldoEquipos(documentos, Date.now()),
      );
      setAviso(
        advertencias.length
          ? `El respaldo se exportó con advertencias de importación: ${advertencias.join('; ')}`
          : repositorioEquipos.aviso ?? null,
      );
      setMensaje(`Se exportaron ${documentos.length} equipos.`);
    } catch (causa) {
      setAviso(
        `No se pudo exportar el respaldo: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const cargarArchivo = async (archivo: File | undefined) => {
    if (!archivo) return;
    setAviso(null);
    setMensaje(null);
    try {
      const analisis = analizarRespaldoEquipos(await archivo.text());
      setResumenImportacion(analisis.equipos);
      setAdvertenciasImportacion(analisis.advertencias);
    } catch (causa) {
      setAviso(causa instanceof Error ? causa.message : String(causa));
    }
  };

  const resolverConflicto = (
    detalle: ConflictoEquipo,
  ): Promise<DecisionConflictoEquipo> =>
    new Promise((resolve) => {
      resolverConflictoRef.current = resolve;
      setConflicto(detalle);
    });

  const confirmarImportacion = async () => {
    if (!resumenImportacion) return;
    const paraImportar = resumenImportacion;
    const advertencias = advertenciasImportacion;
    setResumenImportacion(null);
    setImportando(true);
    setAviso(null);
    setMensaje(null);
    try {
      const resultado = await ejecutarImportacionEquipos(
        paraImportar,
        repositorioEquipos,
        resolverConflicto,
      );
      await cargarEquipos();
      if (advertencias.length > 0) {
        setAviso(`Importación con advertencias:\n${advertencias.join('\n')}`);
      }
      setMensaje(
        `Importación completada: ${resultado.importados} ${
          resultado.importados === 1 ? 'equipo importado' : 'equipos importados'
        } y ${resultado.omitidos} omitidos.`,
      );
    } catch (causa) {
      setAviso(
        `No se pudo completar la importación: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    } finally {
      setImportando(false);
      setConflicto(null);
      resolverConflictoRef.current = null;
    }
  };

  const elegirDecisionConflicto = (decision: DecisionConflictoEquipo) => {
    resolverConflictoRef.current?.(decision);
    resolverConflictoRef.current = null;
    setConflicto(null);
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
          <button
            type="button"
            className="btn-archivo"
            onClick={() => void exportarTodos()}
          >
            Exportar todos
          </button>
          <button
            type="button"
            className="btn-archivo"
            disabled={importando}
            onClick={() => selectorArchivo.current?.click()}
          >
            Importar
          </button>
          <input
            ref={selectorArchivo}
            className="selector-archivo-respaldo"
            type="file"
            accept=".json,application/json"
            aria-label="Seleccionar respaldo de equipos JSON"
            onChange={(evento) => {
              const archivo = evento.currentTarget.files?.[0];
              evento.currentTarget.value = '';
              void cargarArchivo(archivo);
            }}
          />
          <button type="button" className="btn-volver" onClick={onVolver}>
            Volver a configuración
          </button>
          <button
            type="button"
            className="btn-partido-primario"
            disabled={importando}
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
                  {equipo.jugadores.length} jugadores
                  {equipo.incompleto && ' · Incompleto'}
                  {' · Modificado '}
                  {fechaLegible(equipo.actualizadoEn)}
                </p>
              </div>
              <div className="equipo-guardado-acciones">
                <button
                  type="button"
                  className="btn-partido-secundario"
                  disabled={importando}
                  onClick={() => abrirEdicion(equipo)}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="btn-partido-secundario"
                  disabled={importando}
                  onClick={() => void duplicar(equipo)}
                >
                  Duplicar
                </button>
                <button
                  type="button"
                  className="btn-partido-peligro"
                  disabled={importando}
                  onClick={() => void eliminar(equipo)}
                >
                  Eliminar
                </button>
                <button
                  type="button"
                  className="btn-partido-secundario"
                  disabled={importando}
                  onClick={() => exportarEquipo(equipo)}
                >
                  Exportar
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
              <span>{editor.jugadores.length}/{MAX_JUGADORES_PLANTEL}</span>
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
                    disabled={
                      editor.jugadores.length <= MIN_JUGADORES_PLANTEL
                    }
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
              disabled={
                editor.jugadores.length >= MAX_JUGADORES_PLANTEL
              }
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

      {importando && (
        <p className="aviso-partidos" role="status">
          Importando equipos…
        </p>
      )}

      {resumenImportacion && (
        <div className="fondo-dialogo-partidos">
          <section
            className="dialogo-duplicado"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-resumen-equipos"
          >
            <h2 id="titulo-resumen-equipos">Confirmar importación</h2>
            <p>
              Se importarán {resumenImportacion.length}{' '}
              {resumenImportacion.length === 1 ? 'equipo' : 'equipos'}:
            </p>
            <ul className="resumen-equipos-importacion">
              {resumenImportacion.map((equipo) => (
                <li key={equipo.id}>
                  {equipo.nombre}
                  {equipo.incompleto && ' · Incompleto'}
                </li>
              ))}
            </ul>
            {advertenciasImportacion.length > 0 && (
              <div className="aviso-partidos" role="status">
                <strong>Se importarán con advertencias:</strong>
                <ul>
                  {advertenciasImportacion.map((advertencia, indice) => (
                    <li key={`${indice}-${advertencia}`}>{advertencia}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="dialogo-duplicado-acciones">
              <button
                type="button"
                className="btn-partido-primario"
                onClick={() => void confirmarImportacion()}
              >
                Importar equipos
              </button>
              <button
                type="button"
                className="btn-partido-secundario"
                onClick={() => setResumenImportacion(null)}
              >
                Cancelar
              </button>
            </div>
          </section>
        </div>
      )}

      {conflicto && (
        <div className="fondo-dialogo-partidos">
          <section
            className="dialogo-duplicado"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-conflicto-equipo"
          >
            <h2 id="titulo-conflicto-equipo">
              {conflicto.tipo === 'id'
                ? 'El equipo ya existe'
                : 'El nombre ya está en uso'}
            </h2>
            <p>
              <strong>{conflicto.importado.nombre}</strong>
              {conflicto.tipo === 'id'
                ? ' tiene un identificador que ya está guardado.'
                : ` comparte nombre con «${conflicto.existente.nombre}».`}
            </p>
            <p>
              {conflicto.tipo === 'id'
                ? 'Elegí si querés reemplazarlo, guardar una copia con nuevos identificadores u omitirlo.'
                : 'Para mantener nombres únicos, podés guardar una copia renombrada u omitir este equipo.'}
            </p>
            <div className="dialogo-duplicado-acciones">
              {conflicto.tipo === 'id' && (
                <button
                  type="button"
                  className="btn-partido-primario"
                  onClick={() => elegirDecisionConflicto('reemplazar')}
                >
                  Reemplazar
                </button>
              )}
              <button
                type="button"
                className="btn-partido-secundario"
                onClick={() => elegirDecisionConflicto('copia')}
              >
                Guardar como copia
              </button>
              <button
                type="button"
                className="btn-partido-secundario"
                onClick={() => elegirDecisionConflicto('omitir')}
              >
                Omitir
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
