export function sanearNombreImagen(nombre: string): string {
  const saneado = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return saneado || 'grafico';
}

export function serializarSVGParaPNG(
  contenidoSVG: string,
  ancho: number,
  alto: number,
  estilos: string,
): string {
  const apertura = contenidoSVG.match(/<svg\b[^>]*>/i)?.[0];
  if (!apertura) throw new Error('El contenido no es un SVG válido.');
  const atributos = apertura
    .replace(/\s(width|height)="[^"]*"/gi, '')
    .replace(/\sxmlns="[^"]*"/gi, '');
  const aperturaCompleta = atributos.replace(
    /\/?>$/,
    ` xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}">`,
  );
  const estilo = `<style><![CDATA[${estilos}]]></style>`;
  return contenidoSVG.replace(
    apertura,
    `${aperturaCompleta}${estilo}`,
  );
}

export async function descargarSVGComoPNG(
  svg: SVGSVGElement,
  nombre: string,
  estilos: string,
): Promise<void> {
  const caja = svg.viewBox.baseVal;
  const ancho = Math.max(1, Math.round(caja.width || svg.clientWidth));
  const alto = Math.max(1, Math.round(caja.height || svg.clientHeight));
  if (ancho <= 1 || alto <= 1) {
    throw new Error('No se pudieron determinar las dimensiones del gráfico.');
  }
  const contenido = serializarSVGParaPNG(
    new XMLSerializer().serializeToString(svg),
    ancho,
    alto,
    estilos,
  );
  const imagen = new Image();
  const fuente = URL.createObjectURL(
    new Blob([contenido], { type: 'image/svg+xml;charset=utf-8' }),
  );
  try {
    await new Promise<void>((resolver, rechazar) => {
      imagen.onload = () => resolver();
      imagen.onerror = () => rechazar(new Error('No se pudo procesar el SVG.'));
      imagen.src = fuente;
    });
    const canvas = document.createElement('canvas');
    canvas.width = ancho * 2;
    canvas.height = alto * 2;
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('No se pudo crear el lienzo de imagen.');
    contexto.fillStyle = '#fff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob>((resolver, rechazar) => {
      canvas.toBlob((resultado) => {
        if (resultado) resolver(resultado);
        else rechazar(new Error('No se pudo codificar el PNG.'));
      }, 'image/png');
    });
    const url = URL.createObjectURL(png);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `${sanearNombreImagen(nombre)}.png`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  } finally {
    URL.revokeObjectURL(fuente);
  }
}
