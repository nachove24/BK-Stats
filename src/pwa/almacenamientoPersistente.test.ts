import { describe, expect, it, vi } from 'vitest';
import { solicitarAlmacenamientoPersistente } from './almacenamientoPersistente.ts';

describe('solicitarAlmacenamientoPersistente', () => {
  it('devuelve aceptado cuando el navegador concede persistencia', async () => {
    const persist = vi.fn().mockResolvedValue(true);

    await expect(
      solicitarAlmacenamientoPersistente({ persist }),
    ).resolves.toBe('aceptado');
    expect(persist).toHaveBeenCalledOnce();
  });

  it('devuelve denegado cuando el navegador la rechaza o falla', async () => {
    await expect(
      solicitarAlmacenamientoPersistente({
        persist: vi.fn().mockResolvedValue(false),
      }),
    ).resolves.toBe('denegado');
    await expect(
      solicitarAlmacenamientoPersistente({
        persist: vi.fn().mockRejectedValue(new Error('denegado')),
      }),
    ).resolves.toBe('denegado');
  });

  it('indica cuando la API no está disponible', async () => {
    await expect(solicitarAlmacenamientoPersistente(undefined)).resolves.toBe(
      'no-soportado',
    );
    await expect(solicitarAlmacenamientoPersistente({})).resolves.toBe(
      'no-soportado',
    );
  });
});
