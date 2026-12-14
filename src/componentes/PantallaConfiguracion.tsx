import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  EQUIPO_PROPIO_ID,
  EQUIPO_RIVAL_ID,
  PARTIDO_PRUEBA,
} from '../datosPrueba.ts';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import { CONFIG_RELOJ_POR_DEFECTO } from '../dominio/reloj.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { PantallaMisEquipos } from './PantallaMisEquipos.tsx';
import type { EquipoGuardado } from '../persistencia/RepositorioEquipos.ts';
import { repositorioEquipos } from '../persistencia/crearRepositorioEquipos.ts';
import {
  crearConfiguracionVacia,
  MAX_JUGADORES_PLANTEL,
  MIN_JUGADORES_PLANTEL,
  PALETA_COLORES_EQUIPO,
  validarConfiguracionPartido,
  type ConfiguracionPartido,
  type EquipoConfiguracion,
  type JugadorConfiguracion,
} from '../util/configuracionPartido.ts';
import {
  aplicarEquipoGuardado,
  aplicarIdsGuardadosAlFormulario,
  crearDocumentoEquipoGuardado,
  equipoGuardadoYaElegido,
  equipoGuardadoElegibleParaPartido,
  validarEquipoGuardado,
  type EquipoEdicion,
} from '../util/equiposGuardados.ts';
import { etiquetaPeriodo, formatearRelojMs } from '../util/formato.ts';

interface PantallaConfiguracionProps {
  onIniciar: (configuracion: ConfiguracionPartido, ahora: number) => void;
  onRetomar: () => void;
  onMisPartidos: () => void;
  mostrarBotonInstalar: boolean;
  mostrarAyudaSafari: boolean;
  onInstalar: () => void;
  errorInstalacion: string | null;
  avisoAlmacenamiento: string | null;
  cerrarAvisoAlmacenamiento: () => void;
}

const INDICES_EQUIPO = [0, 1] as const;

export function PantallaConfiguracion({
  onIniciar,
  onRetomar,
  onMisPartidos,
  mostrarBotonInstalar,
  mostrarAyudaSafari,
  onInstalar,
  errorInstalacion,
  avisoAlmacenamiento,
  cerrarAvisoAlmacenamiento,
}: PantallaConfiguracionProps) {
  const [configuracion, setConfiguracion] = useState(crearConfiguracionVacia);
  const [intentoIniciar, setIntentoIniciar] = useState(false);
  const [equiposGuardados, setEquiposGuardados] = useState<EquipoGuardado[]>([]);
  const [equiposBibliotecaListos, setEquiposBibliotecaListos] = useState(false);
  const [equiposBibliotecaElegidos, setEquiposBibliotecaElegidos] = useState<
    [string | null, string | null]
  >([null, null]);
  const [mostrarMisEquipos, setMostrarMisEquipos] = useState(false);
  const [avisoEquipos, setAvisoEquipos] = useState<string | null>(null);
  const [mensajeEquipos, setMensajeEquipos] = useState<
    [string | null, string | null]
  >([null, null]);
  const siguienteId = useRef(0);
  const ultimoPartidoEnJuego = useTiendaPartido(
    (s) => s.ultimoPartidoEnJuego,
  );
  const persistenciaInicializada = useTiendaPartido(
    (s) => s.persistenciaInicializada,
  );
  const persistenciaAviso = useTiendaPartido((s) => s.persistenciaAviso);
  const persistenciaError = useTiendaPartido((s) => s.persistenciaError);
  const resumenUltimoPartido = ultimoPartidoEnJuego
    ? calcularEstadisticas(
        ultimoPartidoEnJuego.partido,
        ultimoPartidoEnJuego.eventos,
      )
    : null;
  const equipoBibliotecaDuplicado =
    equiposBibliotecaElegidos[0] !== null &&
    equiposBibliotecaElegidos[0] === equiposBibliotecaElegidos[1];

  const cargarEquiposGuardados = async () => {
    try {
      setEquiposGuardados(await repositorioEquipos.listar());
      setAvisoEquipos(repositorioEquipos.aviso ?? null);
      setEquiposBibliotecaListos(true);
    } catch (causa) {
      setEquiposBibliotecaListos(false);
      setAvisoEquipos(
        `No se pudieron cargar Mis equipos: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  useEffect(() => {
    void cargarEquiposGuardados();
  }, []);

  const errores = useMemo(
    () =>
      intentoIniciar ? validarConfiguracionPartido(configuracion) : [],
    [configuracion, intentoIniciar],
  );
  const errorDe = (campo: string) =>
    errores.find((error) => error.campo === campo)?.mensaje;

  const actualizarEquipo = (
    indice: 0 | 1,
    actualizar: (equipo: EquipoConfiguracion) => EquipoConfiguracion,
  ) => {
    setConfiguracion((anterior) => {
      const equipos: [EquipoConfiguracion, EquipoConfiguracion] = [
        indice === 0
          ? actualizar(anterior.equipos[0])
          : anterior.equipos[0],
        indice === 1
          ? actualizar(anterior.equipos[1])
          : anterior.equipos[1],
      ];
      return { ...anterior, equipos };
    });
  };

  const actualizarJugador = (
    indiceEquipo: 0 | 1,
    jugadorId: string,
    actualizar: (jugador: JugadorConfiguracion) => JugadorConfiguracion,
  ) => {
    actualizarEquipo(indiceEquipo, (equipo) => ({
      ...equipo,
      jugadores: equipo.jugadores.map((jugador) =>
        jugador.id === jugadorId ? actualizar(jugador) : jugador,
      ),
    }));
  };

  const agregarJugador = (indiceEquipo: 0 | 1) => {
    const lado = indiceEquipo === 0 ? 'local' : 'rival';
    const jugador: JugadorConfiguracion = {
      id: `nuevo-${lado}-${siguienteId.current + 1}`,
      numero: '',
      nombre: '',
      inicial: false,
    };
    siguienteId.current += 1;
    actualizarEquipo(indiceEquipo, (equipo) => ({
      ...equipo,
      jugadores: [...equipo.jugadores, jugador],
    }));
  };

  const cargarEjemplo = () => {
    const equipoLocal = PARTIDO_PRUEBA.equipos[0];
    const equipoRival = PARTIDO_PRUEBA.equipos[1];
    const titularesLocal = new Set(
      PARTIDO_PRUEBA.quintetosIniciales?.[EQUIPO_PROPIO_ID] ?? [],
    );
    const titularesRival = new Set(
      PARTIDO_PRUEBA.quintetosIniciales?.[EQUIPO_RIVAL_ID] ?? [],
    );
    const equipos: [EquipoConfiguracion, EquipoConfiguracion] = [
      {
        nombre: equipoLocal.nombre,
        colorId: 'azul',
        jugadores: PARTIDO_PRUEBA.jugadores
          .filter((jugador) => jugador.equipoId === EQUIPO_PROPIO_ID)
          .map((jugador) => ({
            id: jugador.id,
            numero: String(jugador.numero),
            nombre: jugador.nombre,
            inicial: titularesLocal.has(jugador.id),
          })),
      },
      {
        nombre: equipoRival.nombre,
        colorId: 'rojo',
        jugadores: PARTIDO_PRUEBA.jugadores
          .filter((jugador) => jugador.equipoId === EQUIPO_RIVAL_ID)
          .map((jugador) => ({
            id: jugador.id,
            numero: String(jugador.numero),
            nombre: jugador.nombre,
            inicial: titularesRival.has(jugador.id),
          })),
      },
    ];

    setConfiguracion({
      equipos,
      duracionPeriodoMinutos: String(
        CONFIG_RELOJ_POR_DEFECTO.duracionPeriodoMs / 60_000,
      ),
      periodosRegulares: String(PARTIDO_PRUEBA.periodos),
      duracionProrrogaMinutos: String(
        CONFIG_RELOJ_POR_DEFECTO.duracionProrrogaMs / 60_000,
      ),
      modoSoloMiEquipo: false,
    });
    setEquiposBibliotecaElegidos([null, null]);
    setMensajeEquipos([null, null]);
    setIntentoIniciar(false);
  };

  const elegirEquipoGuardado = (indiceEquipo: 0 | 1, id: string) => {
    if (!id) {
      setEquiposBibliotecaElegidos((anteriores) => {
        const siguientes: [string | null, string | null] = [...anteriores];
        siguientes[indiceEquipo] = null;
        return siguientes;
      });
      setMensajeEquipos([null, null]);
      return;
    }
    if (equipoGuardadoYaElegido(equiposBibliotecaElegidos, indiceEquipo, id)) {
      setAvisoEquipos('El mismo equipo guardado no se puede elegir en ambos lados.');
      return;
    }
    const guardado = equiposGuardados.find((equipo) => equipo.id === id);
    if (!guardado) {
      setAvisoEquipos('Ese equipo guardado ya no está disponible. Actualizá la lista.');
      return;
    }
    if (!equipoGuardadoElegibleParaPartido(guardado)) {
      setAvisoEquipos(
        guardado.incompleto
          ? 'Este equipo está marcado Incompleto. Corregilo en Mis equipos antes de elegirlo.'
          : `No alcanza para 5x5 (tiene ${guardado.jugadores.length}).`,
      );
      return;
    }

    setConfiguracion((anterior) =>
      aplicarEquipoGuardado(anterior, indiceEquipo, guardado),
    );
    setEquiposBibliotecaElegidos((anteriores) => {
      const siguientes: [string | null, string | null] = [...anteriores];
      siguientes[indiceEquipo] = id;
      return siguientes;
    });
    setAvisoEquipos(repositorioEquipos.aviso ?? null);
    setMensajeEquipos([null, null]);
    setIntentoIniciar(false);
  };

  const guardarEquipoEnBiblioteca = async (indiceEquipo: 0 | 1) => {
    const equipo = configuracion.equipos[indiceEquipo];
    const color = PALETA_COLORES_EQUIPO.find(
      (opcion) => opcion.id === equipo.colorId,
    )?.valor;
    const edicion: EquipoEdicion = {
      nombre: equipo.nombre,
      color: color ?? '',
      jugadores: equipo.jugadores.map((jugador) => ({
        id: jugador.id,
        numero: jugador.numero,
        nombre: jugador.nombre,
      })),
    };
    const actualId = equiposBibliotecaElegidos[indiceEquipo];
    const existente = actualId
      ? equiposGuardados.find((guardado) => guardado.id === actualId) ?? null
      : null;
    if (actualId && !existente) {
      setMensajeEquipos((anteriores) => {
        const siguientes: [string | null, string | null] = [...anteriores];
        siguientes[indiceEquipo] = 'El equipo seleccionado ya no existe en Mis equipos.';
        return siguientes;
      });
      return;
    }
    const validacion = validarEquipoGuardado(edicion, equiposGuardados, actualId);
    if (validacion.length > 0) {
      setMensajeEquipos((anteriores) => {
        const siguientes: [string | null, string | null] = [...anteriores];
        siguientes[indiceEquipo] = validacion[0]!.mensaje;
        return siguientes;
      });
      return;
    }
    if (equipoBibliotecaDuplicado) {
      setMensajeEquipos((anteriores) => {
        const siguientes: [string | null, string | null] = [...anteriores];
        siguientes[indiceEquipo] =
          'El mismo equipo guardado no se puede elegir en ambos lados.';
        return siguientes;
      });
      return;
    }

    try {
      const documento = crearDocumentoEquipoGuardado(
        edicion,
        existente,
        Date.now(),
      );
      await repositorioEquipos.guardar(documento);
      setConfiguracion((anterior) =>
        aplicarIdsGuardadosAlFormulario(anterior, indiceEquipo, documento),
      );
      setEquiposBibliotecaElegidos((anteriores) => {
        const siguientes: [string | null, string | null] = [...anteriores];
        siguientes[indiceEquipo] = documento.id;
        return siguientes;
      });
      setMensajeEquipos((anteriores) => {
        const siguientes: [string | null, string | null] = [...anteriores];
        siguientes[indiceEquipo] = `Guardado «${documento.nombre}» en Mis equipos.`;
        return siguientes;
      });
      await cargarEquiposGuardados();
    } catch (causa) {
      setMensajeEquipos((anteriores) => {
        const siguientes: [string | null, string | null] = [...anteriores];
        siguientes[indiceEquipo] =
          `No se pudo guardar: ${causa instanceof Error ? causa.message : String(causa)}`;
        return siguientes;
      });
      setAvisoEquipos(repositorioEquipos.aviso ?? null);
    }
  };

  const enviarFormulario = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setIntentoIniciar(true);
    if (
      validarConfiguracionPartido(configuracion).length > 0 ||
      equipoBibliotecaDuplicado
    ) {
      return;
    }
    onIniciar(configuracion, Date.now());
  };

  return (
    <main className="configuracion-contenedor">
      <header className="configuracion-cabecera">
        <div>
          <span className="configuracion-etiqueta">BK-Stats</span>
          <h1>Nuevo partido</h1>
          <p>Configurá equipos, planteles, quintetos y reloj antes de empezar.</p>
        </div>
        <div className="acciones-cabecera-configuracion">
          <button
            type="button"
            className="btn-mis-partidos"
            onClick={() => setMostrarMisEquipos(true)}
          >
            Mis equipos
          </button>
          <button type="button" className="btn-mis-partidos" onClick={onMisPartidos}>
            Mis partidos
          </button>
          {mostrarBotonInstalar && (
            <button
              type="button"
              className="btn-instalar-app"
              onClick={onInstalar}
            >
              Instalar app
            </button>
          )}
          <button
            type="button"
            className="btn-cargar-ejemplo"
            onClick={cargarEjemplo}
          >
            Cargar ejemplo
          </button>
        </div>
      </header>

      {persistenciaError && (
        <p className="aviso-persistencia error-persistencia" role="alert">
          {persistenciaError}
        </p>
      )}
      {!persistenciaError && persistenciaAviso && (
        <p className="aviso-persistencia" role="status">
          {persistenciaAviso}
        </p>
      )}
      {avisoEquipos && (
        <p className="aviso-persistencia error-persistencia" role="alert">
          {avisoEquipos}
        </p>
      )}
      {avisoAlmacenamiento && (
        <p className="aviso-almacenamiento-pwa" role="status">
          <span>{avisoAlmacenamiento}</span>
          <button
            type="button"
            aria-label="Cerrar aviso de almacenamiento"
            onClick={cerrarAvisoAlmacenamiento}
          >
            Cerrar
          </button>
        </p>
      )}
      {mostrarAyudaSafari && (
        <p className="ayuda-instalar-safari" role="note">
          Para instalar: Compartir y luego Agregar a pantalla de inicio.
        </p>
      )}
      {errorInstalacion && (
        <p className="aviso-persistencia error-persistencia" role="alert">
          {errorInstalacion}
        </p>
      )}
      {!persistenciaInicializada && (
        <p className="estado-recuperacion" role="status">
          Buscando un partido guardado…
        </p>
      )}
      {ultimoPartidoEnJuego && resumenUltimoPartido && (
        <section className="tarjeta-retomar" aria-label="Partido en juego">
          <div className="tarjeta-retomar-cabecera">
            <div>
              <span className="configuracion-etiqueta">Partido guardado</span>
              <h2>Retomar partido en juego</h2>
            </div>
            <button
              type="button"
              className="btn-retomar-partido"
              onClick={onRetomar}
            >
              Retomar partido
            </button>
          </div>
          <div className="resumen-partido-guardado">
            {ultimoPartidoEnJuego.partido.equipos.map((equipo) => (
              <div key={equipo.id} className="equipo-resumen-guardado">
                <span>{equipo.nombre}</span>
                <strong>
                  {resumenUltimoPartido.marcador[equipo.id] ?? 0}
                </strong>
              </div>
            ))}
            <span className="periodo-resumen-guardado">
              {etiquetaPeriodo(
                ultimoPartidoEnJuego.reloj.periodo,
                ultimoPartidoEnJuego.reloj.config.periodosRegulares,
              )}
              {' · '}
              {formatearRelojMs(ultimoPartidoEnJuego.reloj.restanteMs, false)}
            </span>
          </div>
        </section>
      )}

      <form className="formulario-partido" onSubmit={enviarFormulario} noValidate>
        <section className="seccion-configuracion">
          <h2>Equipos y planteles</h2>
          <div className="equipos-configuracion">
            {INDICES_EQUIPO.map((indiceEquipo) => {
              const equipo = configuracion.equipos[indiceEquipo];
              const lado = indiceEquipo === 0 ? 'local' : 'rival';
              const tituloLado = indiceEquipo === 0 ? 'Local' : 'Rival';
              const campoEquipo = `equipos.${indiceEquipo}`;

              return (
                <section
                  key={lado}
                  className="equipo-configuracion"
                  style={{
                    borderTopColor:
                      PALETA_COLORES_EQUIPO.find(
                        (color) => color.id === equipo.colorId,
                      )?.valor ?? '#64748b',
                  }}
                  aria-label={`Configuración del equipo ${tituloLado}`}
                >
                  <h3>{tituloLado}</h3>

                  <label className="campo-configuracion selector-equipo-guardado">
                    Elegir equipo guardado
                    <select
                      value={equiposBibliotecaElegidos[indiceEquipo] ?? ''}
                      disabled={!equiposBibliotecaListos}
                      onChange={(evento) =>
                        elegirEquipoGuardado(
                          indiceEquipo,
                          evento.currentTarget.value,
                        )
                      }
                    >
                      <option value="">Sin equipo guardado</option>
                      {equiposGuardados.map((guardado) => (
                        <option
                          key={guardado.id}
                          value={guardado.id}
                          disabled={
                            equipoGuardadoYaElegido(
                              equiposBibliotecaElegidos,
                              indiceEquipo,
                              guardado.id,
                            ) || !equipoGuardadoElegibleParaPartido(guardado)
                          }
                        >
                          {guardado.nombre} ({guardado.jugadores.length})
                          {guardado.jugadores.length < 5
                            ? ` · No alcanza para 5x5 (tiene ${guardado.jugadores.length})`
                            : guardado.incompleto
                              ? ' · Incompleto (corregir en Mis equipos)'
                              : ''}
                        </option>
                      ))}
                    </select>
                    {equipoBibliotecaDuplicado && (
                      <span className="error-campo">
                        El mismo equipo guardado no se puede elegir en ambos lados.
                      </span>
                    )}
                  </label>

                  <label className="campo-configuracion">
                    Nombre del equipo
                    <input
                      type="text"
                      value={equipo.nombre}
                      maxLength={40}
                      autoComplete="off"
                      onChange={(evento) => {
                        const nombre = evento.currentTarget.value;
                        actualizarEquipo(indiceEquipo, (anterior) => ({
                          ...anterior,
                          nombre,
                        }));
                      }}
                    />
                    {errorDe(`${campoEquipo}.nombre`) && (
                      <span className="error-campo">
                        {errorDe(`${campoEquipo}.nombre`)}
                      </span>
                    )}
                  </label>

                  <fieldset className="selector-color">
                    <legend>Color del equipo</legend>
                    <div className="opciones-color">
                      {PALETA_COLORES_EQUIPO.map((color) => (
                        <label key={color.id} className="opcion-color">
                          <input
                            type="radio"
                            name={`color-${lado}`}
                            value={color.id}
                            checked={equipo.colorId === color.id}
                            onChange={() =>
                              actualizarEquipo(indiceEquipo, (anterior) => ({
                                ...anterior,
                                colorId: color.id,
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
                    {errorDe(`${campoEquipo}.colorId`) && (
                      <span className="error-campo">
                        {errorDe(`${campoEquipo}.colorId`)}
                      </span>
                    )}
                  </fieldset>

                  <div className="cabecera-plantel">
                    <h4>Plantel</h4>
                    <span>{equipo.jugadores.length}/{MAX_JUGADORES_PLANTEL}</span>
                  </div>
                  {errorDe(`${campoEquipo}.jugadores`) && (
                    <p className="error-campo error-plantel" role="alert">
                      {errorDe(`${campoEquipo}.jugadores`)}
                    </p>
                  )}
                  {errorDe(`${campoEquipo}.quintetoInicial`) && (
                    <p className="error-campo error-plantel" role="alert">
                      {errorDe(`${campoEquipo}.quintetoInicial`)}
                    </p>
                  )}

                  <div className="jugadores-configuracion">
                    {equipo.jugadores.map((jugador, indiceJugador) => {
                      const campoJugador =
                        `${campoEquipo}.jugadores.${indiceJugador}`;
                      return (
                        <div
                          key={jugador.id}
                          className="jugador-configuracion"
                        >
                          <label className="campo-jugador-configuracion campo-numero">
                            <span>Número</span>
                            <input
                              type="number"
                              min="0"
                              max="99"
                              step="1"
                              value={jugador.numero}
                              aria-label={`Número del jugador ${indiceJugador + 1} de ${tituloLado}`}
                              onChange={(evento) => {
                                const numero = evento.currentTarget.value;
                                actualizarJugador(
                                  indiceEquipo,
                                  jugador.id,
                                  (anterior) => ({
                                    ...anterior,
                                    numero,
                                  }),
                                );
                              }}
                            />
                            {errorDe(`${campoJugador}.numero`) && (
                              <span className="error-campo">
                                {errorDe(`${campoJugador}.numero`)}
                              </span>
                            )}
                          </label>
                          <label className="campo-jugador-configuracion campo-nombre-jugador">
                            <span>Nombre</span>
                            <input
                              type="text"
                              value={jugador.nombre}
                              maxLength={40}
                              autoComplete="off"
                              aria-label={`Nombre del jugador ${indiceJugador + 1} de ${tituloLado}`}
                              onChange={(evento) => {
                                const nombre = evento.currentTarget.value;
                                actualizarJugador(
                                  indiceEquipo,
                                  jugador.id,
                                  (anterior) => ({
                                    ...anterior,
                                    nombre,
                                  }),
                                );
                              }}
                            />
                            {errorDe(`${campoJugador}.nombre`) && (
                              <span className="error-campo">
                                {errorDe(`${campoJugador}.nombre`)}
                              </span>
                            )}
                          </label>
                          <label className="check-titular">
                            <input
                              type="checkbox"
                              checked={jugador.inicial}
                              onChange={(evento) => {
                                const inicial = evento.currentTarget.checked;
                                actualizarJugador(
                                  indiceEquipo,
                                  jugador.id,
                                  (anterior) => ({
                                    ...anterior,
                                    inicial,
                                  }),
                                );
                              }}
                            />
                            Titular
                          </label>
                          <button
                            type="button"
                            className="btn-quitar-jugador"
                            disabled={
                              equipo.jugadores.length <= MIN_JUGADORES_PLANTEL
                            }
                            aria-label={`Quitar jugador ${jugador.nombre || indiceJugador + 1} de ${tituloLado}`}
                            onClick={() =>
                              actualizarEquipo(indiceEquipo, (anterior) => ({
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
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="btn-agregar-jugador"
                    disabled={
                      equipo.jugadores.length >= MAX_JUGADORES_PLANTEL
                    }
                    onClick={() => agregarJugador(indiceEquipo)}
                  >
                    Agregar jugador
                  </button>
                  <p className="ayuda-quinteto">
                    Titulares: {equipo.jugadores.filter((j) => j.inicial).length}
                    /5
                  </p>
                  {mensajeEquipos[indiceEquipo] && (
                    <p
                      className={
                        mensajeEquipos[indiceEquipo]?.startsWith('Guardado')
                          ? 'mensaje-equipo-guardado'
                          : 'error-campo mensaje-equipo-guardado'
                      }
                      role={
                        mensajeEquipos[indiceEquipo]?.startsWith('Guardado')
                          ? 'status'
                          : 'alert'
                      }
                    >
                      {mensajeEquipos[indiceEquipo]}
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn-guardar-equipo"
                    disabled={!equiposBibliotecaListos}
                    onClick={() => void guardarEquipoEnBiblioteca(indiceEquipo)}
                  >
                    Guardar este equipo en Mis equipos
                  </button>
                </section>
              );
            })}
          </div>
        </section>

        <section className="seccion-configuracion seccion-secundaria">
          <h2>Reloj y registro</h2>
          <div className="configuracion-reloj">
            <label className="campo-configuracion">
              Duración de cada período (minutos)
              <input
                type="number"
                min="1"
                step="1"
                value={configuracion.duracionPeriodoMinutos}
                onChange={(evento) => {
                  const duracionPeriodoMinutos = evento.currentTarget.value;
                  setConfiguracion((anterior) => ({
                    ...anterior,
                    duracionPeriodoMinutos,
                  }));
                }}
              />
              {errorDe('duracionPeriodoMinutos') && (
                <span className="error-campo">
                  {errorDe('duracionPeriodoMinutos')}
                </span>
              )}
            </label>
            <label className="campo-configuracion">
              Períodos regulares
              <input
                type="number"
                min="1"
                step="1"
                value={configuracion.periodosRegulares}
                onChange={(evento) => {
                  const periodosRegulares = evento.currentTarget.value;
                  setConfiguracion((anterior) => ({
                    ...anterior,
                    periodosRegulares,
                  }));
                }}
              />
              {errorDe('periodosRegulares') && (
                <span className="error-campo">
                  {errorDe('periodosRegulares')}
                </span>
              )}
            </label>
            <label className="campo-configuracion">
              Duración de prórroga (minutos)
              <input
                type="number"
                min="1"
                step="1"
                value={configuracion.duracionProrrogaMinutos}
                onChange={(evento) => {
                  const duracionProrrogaMinutos = evento.currentTarget.value;
                  setConfiguracion((anterior) => ({
                    ...anterior,
                    duracionProrrogaMinutos,
                  }));
                }}
              />
              {errorDe('duracionProrrogaMinutos') && (
                <span className="error-campo">
                  {errorDe('duracionProrrogaMinutos')}
                </span>
              )}
            </label>
          </div>
          <fieldset className="selector-modo-configuracion">
            <legend>Modo de registro</legend>
            <label>
              <input
                type="radio"
                name="modo-inicial"
                checked={!configuracion.modoSoloMiEquipo}
                onChange={() =>
                  setConfiguracion((anterior) => ({
                    ...anterior,
                    modoSoloMiEquipo: false,
                  }))
                }
              />
              Ambos equipos
            </label>
            <label>
              <input
                type="radio"
                name="modo-inicial"
                checked={configuracion.modoSoloMiEquipo}
                onChange={() =>
                  setConfiguracion((anterior) => ({
                    ...anterior,
                    modoSoloMiEquipo: true,
                  }))
                }
              />
              Solo mi equipo
            </label>
          </fieldset>
        </section>

        {intentoIniciar && errores.length > 0 && (
          <p className="resumen-errores" role="alert">
            Revisá los campos marcados antes de empezar el partido.
          </p>
        )}
        {intentoIniciar && equipoBibliotecaDuplicado && (
          <p className="resumen-errores" role="alert">
            Elegí equipos guardados distintos para Local y Rival.
          </p>
        )}
        <div className="acciones-configuracion">
          <button type="submit" className="btn-empezar-partido">
            Empezar partido
          </button>
        </div>
      </form>
      {mostrarMisEquipos && (
        <PantallaMisEquipos
          onVolver={() => {
            setMostrarMisEquipos(false);
            void cargarEquiposGuardados();
          }}
        />
      )}
    </main>
  );
}
