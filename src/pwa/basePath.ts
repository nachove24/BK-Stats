export function normalizarBase(base: string | undefined): string {
  const limpia = base?.trim().replace(/^\/+|\/+$/g, '') ?? '';
  return limpia ? `/${limpia}/` : '/';
}

export function rutaBase(base: string | undefined, ruta: string): string {
  return `${normalizarBase(base)}${ruta.replace(/^\/+/, '')}`;
}
