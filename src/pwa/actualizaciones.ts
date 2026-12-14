import { normalizarBase, rutaBase } from './basePath.ts';

export interface CallbacksActualizacion {
  nuevaVersion: () => void;
  error: (error: unknown) => void;
}

export async function prepararActualizaciones(
  callbacks: CallbacksActualizacion,
  base = import.meta.env.BASE_URL,
): Promise<() => Promise<void>> {
  if (!('serviceWorker' in navigator)) {
    return async () => {};
  }

  const registro = await navigator.serviceWorker.register(
    rutaBase(base, 'sw.js'),
    { scope: normalizarBase(base) },
  );
  let versionNotificada: ServiceWorker | null = null;
  const notificarSiEsActualizacion = (worker: ServiceWorker | null) => {
    if (
      worker &&
      registro.active &&
      navigator.serviceWorker.controller &&
      worker.state === 'installed' &&
      versionNotificada !== worker
    ) {
      versionNotificada = worker;
      callbacks.nuevaVersion();
    }
  };

  const detectarInstalacion = () => {
    const worker = registro.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      notificarSiEsActualizacion(worker);
    });
  };

  registro.addEventListener('updatefound', detectarInstalacion);
  notificarSiEsActualizacion(registro.waiting);

  const comprobarActualizacion = () => {
    void registro.update().catch(callbacks.error);
  };
  window.addEventListener('online', comprobarActualizacion);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') comprobarActualizacion();
  });
  comprobarActualizacion();

  return async () => {
    const esperando = registro.waiting;
    if (!esperando) {
      throw new Error('No hay una actualización esperando para instalar.');
    }

    await new Promise<void>((resolve) => {
      const recargarCuandoControle: EventListener = () => {
        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          recargarCuandoControle,
        );
        window.location.reload();
        resolve();
      };
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        recargarCuandoControle,
        { once: true },
      );
      esperando.postMessage({ type: 'SKIP_WAITING' });
    });
  };
}
