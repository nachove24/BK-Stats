import { useEffect, useReducer, useRef, useState } from 'react';
import { EQUIPO_PROPIO_ID, EQUIPO_RIVAL_ID } from './datosPrueba.ts';
import { BarraReloj } from './componentes/BarraReloj.tsx';
import { CanchaZonas } from './componentes/CanchaZonas.tsx';
import { ColaPendientes } from './componentes/ColaPendientes.tsx';
import { HistorialEventos } from './componentes/HistorialEventos.tsx';
import { PantallaConfiguracion } from './componentes/PantallaConfiguracion.tsx';
import { PantallaEdicion } from './componentes/PantallaEdicion.tsx';
import { PantallaMisPartidos } from './componentes/PantallaMisPartidos.tsx';
import { PantallaResumen } from './componentes/PantallaResumen.tsx';
import { TablaJugadores } from './componentes/TablaJugadores.tsx';
import { VentanitaSeguimiento } from './componentes/VentanitaSeguimiento.tsx';
import {
  repositorioPartidosApp,
  useTiendaPartido,
} from './estado/tiendaPartido.ts';
import { obtenerRestanteMs } from './dominio/reloj.ts';
import type { Evento } from './dominio/tipos.ts';
import type { DocumentoPartidoV1 } from './persistencia/RepositorioPartidos.ts';
import { solicitarAlmacenamientoPersistente } from './pwa/almacenamientoPersistente.ts';
import { prepararActualizaciones } from './pwa/actualizaciones.ts';
import {
  mantenerPantallaEncendida,
  type APIWakeLock,
} from './pwa/wakeLock.ts';
import type { ConfiguracionPartido } from './util/configuracionPartido.ts';
import {
  ESTADO_NAVEGACION_INICIAL,
  reducirNavegacion,
} from './util/navegacionResumen.ts';
import {
  abrirPantallaEdicion,
  cerrarPantallaEdicion,
  type ContextoPantallaEdicion,
} from './util/navegacionEdicion.ts';

interface EventoAntesDeInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavegadorInstalacion extends Navigator {
  standalone?: boolean;
}

function appYaInstalada(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const navegador = navigator as NavegadorInstalacion;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    navegador.standalone === true
  );
}

function esSafariEnIOS(): boolean {
  const agente = navigator.userAgent;
  const dispositivoIOS =
    /iPad|iPhone|iPod/i.test(agente) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return (
    dispositivoIOS &&
    /Safari/i.test(agente) &&
    !/(CriOS|FxiOS|EdgiOS|OPiOS)/i.test(agente)
  );
}

interface AvisoActualizacionProps {
  hayActualizacion: boolean;
  error: string | null;
  alActualizar: () => void;
}

function AvisoActualizacion({
  hayActualizacion,
  error,
  alActualizar,
}: AvisoActualizacionProps) {
  if (!hayActualizacion && !error) return null;
  return (
    <aside className="aviso-version-pwa" role={error ? 'alert' : 'status'}>
      <span>{error ?? 'Hay una versión nueva.'}</span>
      {hayActualizacion && (
        <button type="button" onClick={alActualizar}>
          Actualizar ahora
        </button>
      )}
    </aside>
  );
}

function esElementoDeTexto(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function snapshotPartidoActual(ahora: number): DocumentoPartidoV1 | null {
  const estado = useTiendaPartido.getState();
  if (estado.partidoCreadoEn === null) return null;
  return {
    version: 1,
    id: estado.partido.id,
    creadoEn: estado.partidoCreadoEn,
    actualizadoEn: ahora,
    estado: estado.partidoActivo ? 'en_juego' : 'finalizado',
    partido: estado.partido,
    eventos: estado.eventos,
    reloj: {
      config: estado.reloj.config,
      periodo: estado.reloj.periodo,
      restanteMs: obtenerRestanteMs(estado.reloj, ahora),
      estabaCorriendo: estado.reloj.corriendo,
    },
    modoRegistro: estado.modoSoloMiEquipo
      ? 'solo_mi_equipo'
      : 'ambos_equipos',
    metadataInterfaz: {
      coloresEquipos: estado.coloresEquipos,
      equipoVisibleId: estado.equipoSeleccionadoId,
    },
  };
}

export function App() {
  const [navegacion, navegar] = useReducer(
    reducirNavegacion,
    ESTADO_NAVEGACION_INICIAL,
  );
  const pantalla = navegacion.pantalla;
  const [instalacionPendiente, setInstalacionPendiente] =
    useState<EventoAntesDeInstalar | null>(null);
  const [appInstalada, setAppInstalada] = useState(appYaInstalada);
  const [errorInstalacion, setErrorInstalacion] = useState<string | null>(null);
  const [avisoAlmacenamiento, setAvisoAlmacenamiento] = useState<string | null>(
    null,
  );
  const [hayActualizacion, setHayActualizacion] = useState(false);
  const [errorActualizacion, setErrorActualizacion] = useState<string | null>(
    null,
  );
  const [edicion, setEdicion] = useState<ContextoPantallaEdicion | null>(null);
  const actualizarServiceWorker = useRef<(() => Promise<void>) | null>(null);
  const registroIniciado = useRef(false);
  const iniciarPartido = useTiendaPartido((s) => s.iniciarPartido);
  const cargarUltimoPartidoEnJuego = useTiendaPartido(
    (s) => s.cargarUltimoPartidoEnJuego,
  );
  const retomarPartido = useTiendaPartido((s) => s.retomarPartido);
  const retomarPartidoGuardado = useTiendaPartido(
    (s) => s.retomarPartidoGuardado,
  );
  const guardarAhora = useTiendaPartido((s) => s.guardarAhora);
  const finalizarPartido = useTiendaPartido((s) => s.finalizarPartido);
  const partidoActivo = useTiendaPartido((s) => s.partidoActivo);
  const relojCorriendo = useTiendaPartido((s) => s.reloj.corriendo);
  const alternarReloj = useTiendaPartido((s) => s.alternarReloj);
  const ajustarReloj = useTiendaPartido((s) => s.ajustarReloj);
  const deshacer = useTiendaPartido((s) => s.deshacer);
  const cerrarEventoActivo = useTiendaPartido((s) => s.cerrarEventoActivo);
  const pausarReloj = useTiendaPartido((s) => s.pausarReloj);
  const reemplazarEventosPartidoActivo = useTiendaPartido(
    (s) => s.reemplazarEventosPartidoActivo,
  );

  useEffect(() => {
    void cargarUltimoPartidoEnJuego();
  }, [cargarUltimoPartidoEnJuego]);

  useEffect(() => {
    void solicitarAlmacenamientoPersistente().then((resultado) => {
      if (resultado !== 'aceptado') {
        setAvisoAlmacenamiento(
          'No se pudo garantizar el almacenamiento persistente. Exportá respaldos con frecuencia desde Mis partidos.',
        );
      }
    });
  }, []);

  useEffect(() => {
    const antesDeInstalar = (evento: Event) => {
      evento.preventDefault();
      setInstalacionPendiente(evento as EventoAntesDeInstalar);
    };
    const instalada = () => {
      setAppInstalada(true);
      setInstalacionPendiente(null);
    };

    window.addEventListener('beforeinstallprompt', antesDeInstalar);
    window.addEventListener('appinstalled', instalada);
    return () => {
      window.removeEventListener('beforeinstallprompt', antesDeInstalar);
      window.removeEventListener('appinstalled', instalada);
    };
  }, []);

  useEffect(() => {
    if (registroIniciado.current) return;
    registroIniciado.current = true;

    void prepararActualizaciones({
      nuevaVersion: () => setHayActualizacion(true),
      error: (error) =>
        setErrorActualizacion(
          `No se pudo comprobar si hay actualizaciones: ${String(error)}`,
        ),
    })
      .then((actualizar) => {
        actualizarServiceWorker.current = actualizar;
      })
      .catch((error: unknown) => {
        setErrorActualizacion(
          `No se pudo registrar el servicio sin conexión: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
  }, []);

  useEffect(() => {
    if (pantalla !== 'partido') return;
    const navegador = navigator as Navigator & { wakeLock?: APIWakeLock };
    return mantenerPantallaEncendida(document, navegador.wakeLock);
  }, [pantalla]);

  useEffect(() => {
    if (pantalla !== 'partido') return;
    document.documentElement.classList.add('partido-activo');
    document.body.classList.add('partido-activo');
    return () => {
      document.documentElement.classList.remove('partido-activo');
      document.body.classList.remove('partido-activo');
    };
  }, [pantalla]);

  useEffect(() => {
    const mostrandoPartidoActivo =
      !edicion &&
      (pantalla === 'partido' ||
        (pantalla === 'resumen' && navegacion.documentoResumen === null));
    if (!mostrandoPartidoActivo || !partidoActivo) return;

    const guardarSiOculta = () => {
      if (document.visibilityState === 'hidden') {
        void guardarAhora(Date.now());
      }
    };
    const guardarAlSalir = () => {
      void guardarAhora(Date.now());
    };

    document.addEventListener('visibilitychange', guardarSiOculta);
    window.addEventListener('pagehide', guardarAlSalir);
    return () => {
      document.removeEventListener('visibilitychange', guardarSiOculta);
      window.removeEventListener('pagehide', guardarAlSalir);
    };
  }, [edicion, pantalla, navegacion.documentoResumen, partidoActivo, guardarAhora]);

  useEffect(() => {
    const mostrandoPartidoActivo =
      !edicion &&
      (pantalla === 'partido' ||
        (pantalla === 'resumen' && navegacion.documentoResumen === null));
    if (
      !mostrandoPartidoActivo ||
      !partidoActivo ||
      !relojCorriendo
    ) {
      return;
    }

    const id = window.setInterval(() => {
      void guardarAhora(Date.now());
    }, 5_000);
    return () => window.clearInterval(id);
  }, [
    pantalla,
    edicion,
    navegacion.documentoResumen,
    partidoActivo,
    relojCorriendo,
    guardarAhora,
  ]);

  useEffect(() => {
    if (edicion || pantalla !== 'partido') return;

    const manejarTecla = (e: KeyboardEvent) => {
      if (esElementoDeTexto(e.target)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        alternarReloj(Date.now());
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        ajustarReloj(e.shiftKey ? -5_000 : -1_000, Date.now());
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        ajustarReloj(e.shiftKey ? 5_000 : 1_000, Date.now());
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        deshacer();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        cerrarEventoActivo();
      }
    };

    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, [
    pantalla,
    edicion,
    alternarReloj,
    ajustarReloj,
    deshacer,
    cerrarEventoActivo,
  ]);

  const comenzarPartido = (
    configuracion: ConfiguracionPartido,
    ahora: number,
  ) => {
    iniciarPartido(configuracion, ahora);
    navegar({ tipo: 'ir', pantalla: 'partido' });
  };

  const retomarUltimoPartido = () => {
    if (retomarPartido(Date.now())) {
      navegar({ tipo: 'ir', pantalla: 'partido' });
    }
  };

  const volverAConfiguracion = async () => {
    await guardarAhora(Date.now());
    navegar({ tipo: 'ir', pantalla: 'configuracion' });
  };

  const abrirMisPartidos = async () => {
    if (pantalla === 'partido') await guardarAhora(Date.now());
    navegar({ tipo: 'ir', pantalla: 'mis-partidos' });
  };

  const retomarPartidoDeLista = async (id: string) => {
    if (await retomarPartidoGuardado(id, Date.now())) {
      navegar({ tipo: 'ir', pantalla: 'partido' });
    }
  };

  const terminarPartido = async () => {
    await finalizarPartido(Date.now());
    navegar({ tipo: 'abrir-resumen-finalizado' });
  };

  const abrirEdicion = (
    documento: DocumentoPartidoV1,
    soloPendientes = false,
    soloTirosIncompatibles = false,
  ) => {
    const estado = useTiendaPartido.getState();
    const esActivo =
      estado.partidoActivo && estado.partido.id === documento.id;
    setEdicion(
      abrirPantallaEdicion(
        documento,
        soloPendientes,
        esActivo ? documento.id : null,
        soloTirosIncompatibles,
      ),
    );
  };

  const instalarApp = async () => {
    if (!instalacionPendiente) return;
    try {
      await instalacionPendiente.prompt();
      const resultado = await instalacionPendiente.userChoice;
      if (resultado.outcome === 'accepted') setAppInstalada(true);
      setInstalacionPendiente(null);
      setErrorInstalacion(null);
    } catch (error) {
      setErrorInstalacion(
        `No se pudo iniciar la instalación: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  };

  const actualizarApp = () => {
    const actualizar = actualizarServiceWorker.current;
    if (!actualizar) return;
    setErrorActualizacion(null);
    void actualizar().catch((error: unknown) => {
      setErrorActualizacion(
        `No se pudo actualizar la app: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    });
  };

  const avisoDeVersion =
    (pantalla === 'configuracion' || pantalla === 'mis-partidos') &&
    (hayActualizacion || errorActualizacion) ? (
      <AvisoActualizacion
        hayActualizacion={hayActualizacion}
        error={errorActualizacion}
        alActualizar={actualizarApp}
      />
    ) : null;

  if (edicion) {
    return (
      <PantallaEdicion
        key={edicion.documento.id}
        documento={edicion.documento}
        soloPendientesInicial={edicion.soloPendientes}
        soloTirosIncompatiblesInicial={edicion.soloTirosIncompatibles}
        esPartidoActivo={edicion.partidoActivoId === edicion.documento.id}
        repositorio={repositorioPartidosApp}
        alVolver={() => setEdicion(cerrarPantallaEdicion())}
        alAplicarEventos={async (eventos: readonly Evento[]) => {
          reemplazarEventosPartidoActivo(eventos);
        }}
        alPausarReloj={() => pausarReloj(Date.now())}
      />
    );
  }

  if (pantalla === 'configuracion') {
    return (
      <>
        {avisoDeVersion}
        <PantallaConfiguracion
          onIniciar={comenzarPartido}
          onRetomar={retomarUltimoPartido}
          onMisPartidos={() =>
            navegar({ tipo: 'ir', pantalla: 'mis-partidos' })
          }
          mostrarBotonInstalar={!appInstalada && instalacionPendiente !== null}
          mostrarAyudaSafari={
            !appInstalada && instalacionPendiente === null && esSafariEnIOS()
          }
          onInstalar={() => void instalarApp()}
          errorInstalacion={errorInstalacion}
          avisoAlmacenamiento={avisoAlmacenamiento}
          cerrarAvisoAlmacenamiento={() => setAvisoAlmacenamiento(null)}
        />
      </>
    );
  }

  if (pantalla === 'mis-partidos') {
    return (
      <>
        {avisoDeVersion}
        <PantallaMisPartidos
          onVolver={() =>
            navegar({ tipo: 'ir', pantalla: 'configuracion' })
          }
          onRetomar={(id) => void retomarPartidoDeLista(id)}
          onResumen={(documento) =>
            navegar({ tipo: 'abrir-resumen-guardado', documento })
          }
          onEditar={(documento) => abrirEdicion(documento)}
        />
      </>
    );
  }

  if (pantalla === 'resumen') {
    return (
      <>
        {avisoDeVersion}
        <PantallaResumen
          documento={navegacion.documentoResumen ?? undefined}
          onVolver={() => navegar({ tipo: 'volver-resumen' })}
          onEditar={(soloPendientes, soloTirosIncompatibles) => {
            const documento =
              navegacion.documentoResumen ?? snapshotPartidoActual(Date.now());
            if (documento) {
              abrirEdicion(
                documento,
                soloPendientes,
                soloTirosIncompatibles,
              );
            }
          }}
        />
      </>
    );
  }

  return (
    <div className="app-contenedor">
      <BarraReloj
        onNuevoPartido={volverAConfiguracion}
        onFinalizarPartido={terminarPartido}
        onMisPartidos={abrirMisPartidos}
        onResumen={() => navegar({ tipo: 'abrir-resumen-activo' })}
      />
      <CanchaZonas />
      <ColaPendientes />
      <main className="zona-principal">
        <div className="layout-ancho">
          <TablaJugadores equipoFijoId={EQUIPO_PROPIO_ID} />
          <TablaJugadores equipoFijoId={EQUIPO_RIVAL_ID} />
        </div>
        <div className="layout-pestanas">
          <TablaJugadores />
        </div>
        <div className="historial-compacto">
          <HistorialEventos />
        </div>
      </main>
      <details className="historial-ancho">
        <summary>Historial</summary>
        <HistorialEventos />
      </details>
      <VentanitaSeguimiento />
    </div>
  );
}
