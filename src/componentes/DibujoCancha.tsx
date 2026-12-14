import type { ReactNode } from 'react';

interface DibujoCanchaProps {
  className: string;
  ariaLabel: string;
  role?: 'img' | 'group';
  viewBox?: string;
  zonas?: ReactNode;
  children?: ReactNode;
}

export function DibujoCancha({
  className,
  ariaLabel,
  role = 'img',
  viewBox = '0 0 900 420',
  zonas,
  children,
}: DibujoCanchaProps) {
  return (
    <svg
      className={className}
      viewBox={viewBox}
      role={role}
      aria-label={ariaLabel}
      preserveAspectRatio="none"
    >
      {zonas}
      <g className="cancha-lineas" aria-hidden="true">
        <rect x="30" y="24" width="840" height="372" />
        <line x1="450" y1="24" x2="450" y2="396" />
        <circle cx="450" cy="210" r="52" />
        <rect x="30" y="125" width="125" height="170" />
        <rect x="745" y="125" width="125" height="170" />
        <circle cx="155" cy="210" r="55" />
        <circle cx="745" cy="210" r="55" />
        <path d="M30 95 Q250 95 315 210 Q250 325 30 325" />
        <path d="M870 95 Q650 95 585 210 Q650 325 870 325" />
        <circle cx="60" cy="210" r="10" />
        <circle cx="840" cy="210" r="10" />
      </g>
      {children}
    </svg>
  );
}
