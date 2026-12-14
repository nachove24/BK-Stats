export interface SesionWakeLock {
  readonly released: boolean;
  release: () => Promise<void>;
}

export interface APIWakeLock {
  request: (tipo: 'screen') => Promise<SesionWakeLock>;
}

export interface DocumentoWakeLock {
  readonly visibilityState: string;
  addEventListener: (
    tipo: 'visibilitychange',
    listener: EventListener,
  ) => void;
  removeEventListener: (
    tipo: 'visibilitychange',
    listener: EventListener,
  ) => void;
}

export function mantenerPantallaEncendida(
  documento: DocumentoWakeLock,
  wakeLock: APIWakeLock | null | undefined,
): () => void {
  if (!wakeLock || typeof wakeLock.request !== 'function') {
    return () => {};
  }

  let sesion: SesionWakeLock | null = null;
  let solicitando = false;
  let finalizado = false;

  const solicitar = async () => {
    if (
      finalizado ||
      solicitando ||
      documento.visibilityState !== 'visible' ||
      (sesion !== null && !sesion.released)
    ) {
      return;
    }

    solicitando = true;
    try {
      const nuevaSesion = await wakeLock.request('screen');
      if (finalizado || documento.visibilityState !== 'visible') {
        await nuevaSesion.release();
      } else {
        sesion = nuevaSesion;
      }
    } catch {
      // Wake Lock puede rechazarse por permisos o por estado del dispositivo.
    } finally {
      solicitando = false;
    }
  };

  const alCambiarVisibilidad: EventListener = () => {
    if (documento.visibilityState === 'visible') {
      void solicitar();
      return;
    }

    const sesionALiberar = sesion;
    sesion = null;
    if (sesionALiberar && !sesionALiberar.released) {
      void sesionALiberar.release().catch(() => {
        // El navegador puede haber liberado el lock al ocultar la pestaña.
      });
    }
  };

  documento.addEventListener('visibilitychange', alCambiarVisibilidad);
  void solicitar();

  return () => {
    finalizado = true;
    documento.removeEventListener('visibilitychange', alCambiarVisibilidad);
    const sesionALiberar = sesion;
    sesion = null;
    if (sesionALiberar && !sesionALiberar.released) {
      void sesionALiberar.release().catch(() => {
        // La sesión puede haberse liberado ya por el navegador.
      });
    }
  };
}
