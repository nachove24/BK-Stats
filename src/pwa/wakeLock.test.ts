import { describe, expect, it, vi } from 'vitest';
import {
  mantenerPantallaEncendida,
  type DocumentoWakeLock,
  type SesionWakeLock,
} from './wakeLock.ts';

class DocumentoSimulado implements DocumentoWakeLock {
  visibilityState = 'visible';
  private readonly listeners = new Set<EventListener>();

  addEventListener(_tipo: 'visibilitychange', listener: EventListener): void {
    this.listeners.add(listener);
  }

  removeEventListener(
    _tipo: 'visibilitychange',
    listener: EventListener,
  ): void {
    this.listeners.delete(listener);
  }

  cambiarVisibilidad(estado: string): void {
    this.visibilityState = estado;
    for (const listener of this.listeners) listener(new Event('visibilitychange'));
  }
}

function crearSesion(): SesionWakeLock & { liberar: ReturnType<typeof vi.fn> } {
  let released = false;
  const liberar = vi.fn(async () => {
    released = true;
  });
  return {
    get released() {
      return released;
    },
    release: liberar,
    liberar,
  };
}

describe('mantenerPantallaEncendida', () => {
  it('solicita un lock de pantalla y lo libera al salir', async () => {
    const documento = new DocumentoSimulado();
    const sesion = crearSesion();
    const request = vi.fn().mockResolvedValue(sesion);
    const limpiar = mantenerPantallaEncendida(documento, { request });
    await Promise.resolve();

    expect(request).toHaveBeenCalledWith('screen');
    limpiar();
    await Promise.resolve();
    expect(sesion.liberar).toHaveBeenCalledOnce();
  });

  it('vuelve a solicitarlo cuando la pestaña vuelve a ser visible', async () => {
    const documento = new DocumentoSimulado();
    const primera = crearSesion();
    const segunda = crearSesion();
    const request = vi
      .fn()
      .mockResolvedValueOnce(primera)
      .mockResolvedValueOnce(segunda);
    const limpiar = mantenerPantallaEncendida(documento, { request });
    await Promise.resolve();

    documento.cambiarVisibilidad('hidden');
    await Promise.resolve();
    documento.cambiarVisibilidad('visible');
    await Promise.resolve();

    expect(request).toHaveBeenCalledTimes(2);
    expect(primera.liberar).toHaveBeenCalledOnce();
    limpiar();
  });

  it('degrada sin error cuando la API no existe', () => {
    const documento = new DocumentoSimulado();

    expect(() => mantenerPantallaEncendida(documento, undefined)).not.toThrow();
    expect(() => mantenerPantallaEncendida(documento, null)).not.toThrow();
  });
});
