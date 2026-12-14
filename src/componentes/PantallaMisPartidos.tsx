import { useEffect, useRef, useState } from 'react';
import { calcularEstadisticas } from '../dominio/estadisticas.ts';
import type { DocumentoPartidoV1 } from '../persistencia/RepositorioPartidos.ts';
import {
  nombreArchivoPartido,
  nombreArchivoRespaldoCompleto,
  obtenerAdvertenciasRespaldoPartidos,
  parsearRespaldoPartidos,
  serializarRespaldoPartidos,
  type DecisionDuplicado,
} from '../persistencia/respaldoPartidos.ts';
import { useTiendaPartido } from '../estado/tiendaPartido.ts';
import { etiquetaPeriodo, formatearRelojMs } from '../util/formato.ts';

interface PantallaMisPartidosProps {
  onVolver: () => void;
  onRetomar: (id: string) => void;
  onResumen: (documento: DocumentoPartidoV1) => void;
  onEditar: (documento: DocumentoPartidoV1) => void;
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

function generarIdCopia(_documento: DocumentoPartidoV1, intento: number): string {
  const aleatorio =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${intento}-${Math.random().toString(36).slice(2, 10)}`;
  return `partido-importado-${aleatorio}`;
}

export function PantallaMisPartidos({
  onVolver,
  onRetomar,
  onResumen,
  onEditar,
}: PantallaMisPartidosProps) {
  const listarPartidos = useTiendaPartido((s) => s.listarPartidosGuardados);
  const eliminarPartido = useTiendaPartido((s) => s.eliminarPartidoGuardado);
  const reabrirPartido = useTiendaPartido((s) => s.reabrirPartidoGuardado);
  const importarPartidos = useTiendaPartido((s) => s.importarPartidosGuardados);
  const persistenciaError = useTiendaPartido((s) => s.persistenciaError);
  const [partidos, setPartidos] = useState<DocumentoPartidoV1[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [avisoExportacion, setAvisoExportacion] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [importando, setImportando] = useState(false);
  const [duplicado, setDuplicado] = useState<DocumentoPartidoV1 | null>(null);
  const resolverRef = useRef<((decision: DecisionDuplicado) => void) | null>(
    null,
  );
  const selectorArchivo = useRef<HTMLInputElement>(null);

  const cargarPartidos = async () => {
    setCargando(true);
    try {
      setPartidos(await listarPartidos());
      setError(null);
    } catch (causa) {
      setError(
        `No se pudieron cargar los partidos: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarPartidos();
  }, []);

  const exportarPartido = (partido: DocumentoPartidoV1) => {
    try {
      const advertencias = obtenerAdvertenciasRespaldoPartidos([partido]);
      descargarJson(
        nombreArchivoPartido(partido),
        serializarRespaldoPartidos([partido], Date.now()),
      );
      setError(null);
      setAvisoExportacion(
        advertencias.length
          ? `Se exportó el partido, pero puede no reimportarse:\n${advertencias.join('\n')}`
          : null,
      );
    } catch (causa) {
      setAvisoExportacion(null);
      setError(
        `No se pudo exportar el partido: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const exportarTodos = async () => {
    try {
      const documentos = await listarPartidos();
      const advertencias = obtenerAdvertenciasRespaldoPartidos(documentos);
      descargarJson(
        nombreArchivoRespaldoCompleto(),
        serializarRespaldoPartidos(documentos, Date.now()),
      );
      setError(null);
      setAvisoExportacion(
        advertencias.length
          ? `Se exportó el respaldo, pero puede no reimportarse:\n${advertencias.join('\n')}`
          : null,
      );
    } catch (causa) {
      setError(
        `No se pudo exportar el respaldo: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
      setAvisoExportacion(null);
    }
  };

  const eliminar = async (partido: DocumentoPartidoV1) => {
    const confirmacion = window.prompt(
      `Esta acción es irreversible y elimina los datos de ${partido.partido.equipos[0].nombre} vs. ${partido.partido.equipos[1].nombre}. Exportá una copia antes. Escribí ELIMINAR para confirmar.`,
    );
    if (confirmacion !== 'ELIMINAR') return;

    try {
      await eliminarPartido(partido.id);
      await cargarPartidos();
    } catch (causa) {
      setError(
        `No se pudo eliminar el partido: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const reabrir = async (partido: DocumentoPartidoV1) => {
    if (
      !window.confirm(
        `¿Reabrir ${partido.partido.equipos[0].nombre} vs. ${partido.partido.equipos[1].nombre} como partido en juego?`,
      )
    ) {
      return;
    }
    try {
      await reabrirPartido(partido.id, Date.now());
      await cargarPartidos();
    } catch (causa) {
      setError(
        `No se pudo reabrir el partido: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    }
  };

  const importarArchivo = async (archivo: File | undefined) => {
    if (!archivo) return;
    setError(null);
    let documentos: DocumentoPartidoV1[];
    try {
      documentos = parsearRespaldoPartidos(await archivo.text());
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : String(causa));
      return;
    }

    const resumen = documentos
      .map(
        (partido) =>
          `• ${partido.partido.equipos[0].nombre} vs. ${partido.partido.equipos[1].nombre} (${partido.estado})`,
      )
      .join('\n');
    const detalle = resumen ? `\n${resumen}` : '\nEl archivo no contiene partidos.';
    if (
      !window.confirm(
        `Se importarán ${documentos.length} ${
          documentos.length === 1 ? 'partido' : 'partidos'
        }:${detalle}`,
      )
    ) {
      return;
    }

    setImportando(true);
    try {
      const resultado = await importarPartidos(
        documentos,
        (partido) =>
          new Promise<DecisionDuplicado>((resolve) => {
            resolverRef.current = resolve;
            setDuplicado(partido);
          }),
        generarIdCopia,
      );
      await cargarPartidos();
      setError(
        `Importación completada: ${resultado.importados} ${
          resultado.importados === 1 ? 'partido importado' : 'partidos importados'
        } y ${resultado.omitidos} omitidos.`,
      );
    } catch (causa) {
      setError(
        `No se pudo completar la importación: ${
          causa instanceof Error ? causa.message : String(causa)
        }`,
      );
    } finally {
      setImportando(false);
      setDuplicado(null);
      resolverRef.current = null;
    }
  };

  const elegirDuplicado = (decision: DecisionDuplicado) => {
    resolverRef.current?.(decision);
    resolverRef.current = null;
    setDuplicado(null);
  };

  return (
    <main className="mis-partidos-contenedor">
      <header className="mis-partidos-cabecera">
        <div>
          <span className="configuracion-etiqueta">BK-Stats</span>
          <h1>Mis partidos</h1>
          <p>Retomá, exportá o administrá tus partidos guardados.</p>
        </div>
        <div className="mis-partidos-acciones-globales">
          <button type="button" className="btn-archivo" onClick={exportarTodos}>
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
            aria-label="Seleccionar respaldo JSON"
            onChange={(evento) => {
              const archivo = evento.currentTarget.files?.[0];
              evento.currentTarget.value = '';
              void importarArchivo(archivo);
            }}
          />
          <button type="button" className="btn-volver" onClick={onVolver}>
            Volver
          </button>
        </div>
      </header>

      {error && (
        <p
          className={`aviso-partidos ${error.startsWith('Importación completada') ? 'aviso-partidos-exito' : ''}`}
          role={error.startsWith('Importación completada') ? 'status' : 'alert'}
        >
          {error}
        </p>
      )}
      {avisoExportacion && (
        <p className="aviso-partidos" role="status">
          {avisoExportacion}
        </p>
      )}
      {!error && persistenciaError && (
        <p className="aviso-partidos" role="alert">
          {persistenciaError}
        </p>
      )}
      {importando && (
        <p className="aviso-partidos" role="status">
          Importando partidos…
        </p>
      )}
      {cargando ? (
        <p className="partidos-vacio">Cargando partidos guardados…</p>
      ) : partidos.length === 0 ? (
        <p className="partidos-vacio">Todavía no hay partidos guardados.</p>
      ) : (
        <section className="lista-partidos" aria-label="Partidos guardados">
          {partidos.map((partido) => {
            const estadisticas = calcularEstadisticas(
              partido.partido,
              partido.eventos,
            );
            const [local, rival] = partido.partido.equipos;
            return (
              <article className="partido-guardado" key={partido.id}>
                <div className="partido-guardado-info">
                  <div className="partido-guardado-equipos">
                    {[local, rival].map((equipo) => (
                      <span className="partido-guardado-equipo" key={equipo.id}>
                        <i
                          aria-hidden="true"
                          style={{
                            backgroundColor:
                              partido.metadataInterfaz.coloresEquipos[equipo.id] ??
                              '#64748b',
                          }}
                        />
                        {equipo.nombre}
                        <strong>{estadisticas.marcador[equipo.id] ?? 0}</strong>
                      </span>
                    ))}
                  </div>
                  <p className="partido-guardado-meta">
                    {partido.estado === 'en_juego'
                      ? `${etiquetaPeriodo(partido.reloj.periodo, partido.reloj.config.periodosRegulares)} · ${formatearRelojMs(partido.reloj.restanteMs, false)}`
                      : 'Final'}
                    {' · '}
                    {new Date(partido.creadoEn).toLocaleString('es-AR')}
                    {' · '}
                    {partido.eventos.length}{' '}
                    {partido.eventos.length === 1 ? 'evento' : 'eventos'}
                  </p>
                </div>
                <div className="partido-guardado-acciones">
                  {partido.estado === 'en_juego' ? (
                    <button
                      type="button"
                      className="btn-partido-primario"
                      onClick={() => onRetomar(partido.id)}
                    >
                      Retomar
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-partido-secundario"
                      onClick={() => void reabrir(partido)}
                    >
                      Reabrir
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-partido-secundario"
                    onClick={() => onResumen(partido)}
                  >
                    Resumen
                  </button>
                  <button
                    type="button"
                    className="btn-partido-secundario"
                    onClick={() => onEditar(partido)}
                  >
                    Editar eventos
                  </button>
                  <button
                    type="button"
                    className="btn-partido-secundario"
                    onClick={() => exportarPartido(partido)}
                  >
                    Exportar
                  </button>
                  <button
                    type="button"
                    className="btn-partido-peligro"
                    onClick={() => void eliminar(partido)}
                  >
                    Eliminar
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {duplicado && (
        <div className="fondo-dialogo-partidos">
          <section
            className="dialogo-duplicado"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-duplicado"
          >
            <h2 id="titulo-duplicado">El partido ya existe</h2>
            <p>
              {duplicado.partido.equipos[0].nombre} vs.{' '}
              {duplicado.partido.equipos[1].nombre}
            </p>
            <p>Elegí qué hacer con la copia que estás importando:</p>
            <div className="dialogo-duplicado-acciones">
              <button
                type="button"
                className="btn-partido-primario"
                onClick={() => elegirDuplicado('reemplazar')}
              >
                Reemplazar
              </button>
              <button
                type="button"
                className="btn-partido-secundario"
                onClick={() => elegirDuplicado('copia')}
              >
                Guardar como copia
              </button>
              <button
                type="button"
                className="btn-partido-secundario"
                onClick={() => elegirDuplicado('omitir')}
              >
                Omitir
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
