import readline from 'node:readline';
import {
  ajustar,
  alternar,
  crearReloj,
  obtenerRestanteMs,
  pausar,
  periodoTerminado,
  siguientePeriodo,
  type Reloj,
} from '../src/dominio/reloj.ts';

function formatearTiempo(ms: number): string {
  const decimasTotales = Math.floor(ms / 100);
  const decimas = decimasTotales % 10;
  const segundosTotales = Math.floor(decimasTotales / 10);
  const minutos = Math.floor(segundosTotales / 60);
  const segundos = segundosTotales % 60;

  return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}.${decimas}`;
}

function etiquetaPeriodo(reloj: Reloj): string {
  if (reloj.periodo <= reloj.config.periodosRegulares) {
    return `Q${reloj.periodo}`;
  }
  return `PR${reloj.periodo - reloj.config.periodosRegulares}`;
}

let reloj = crearReloj();

function renderizar(): void {
  const ahora = Date.now();
  if (reloj.corriendo && periodoTerminado(reloj, ahora)) {
    reloj = pausar(reloj, ahora);
  }

  const restante = obtenerRestanteMs(reloj, ahora);
  const estado =
    restante === 0
      ? 'FINALIZADO'
      : reloj.corriendo
        ? 'CORRIENDO '
        : 'PAUSADO   ';

  const linea = `[${etiquetaPeriodo(reloj)}] ${formatearTiempo(restante)}  |  ${estado}`;
  process.stdout.write(`\r${linea}   `);
}

console.clear();
console.log('=== BK-Stats | Demo Reloj del Partido ===');
console.log('Controles:');
console.log('  Espacio       : Pausar / Reanudar');
console.log('  Flecha Izq/Der: -1s / +1s');
console.log('  Shift + Flecha: -5s / +5s');
console.log('  N             : Siguiente período');
console.log('  Q             : Salir\n');

readline.emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();

const timer = setInterval(renderizar, 50);
renderizar();

function salir(): void {
  clearInterval(timer);
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(false);
  }
  process.stdin.pause();
  process.stdout.write('\n\nDemo finalizado.\n');
  process.exit(0);
}

process.stdin.on('keypress', (_str: string, key: readline.Key) => {
  const ahora = Date.now();

  if (key.name === 'q' || (key.ctrl && key.name === 'c')) {
    salir();
    return;
  }

  if (key.name === 'space') {
    reloj = alternar(reloj, ahora);
  } else if (key.name === 'left') {
    reloj = ajustar(reloj, key.shift ? -5_000 : -1_000, ahora);
  } else if (key.name === 'right') {
    reloj = ajustar(reloj, key.shift ? 5_000 : 1_000, ahora);
  } else if (key.name === 'n') {
    reloj = siguientePeriodo(reloj);
  }

  renderizar();
});
