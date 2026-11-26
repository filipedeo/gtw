import type { ReactNode, SVGProps } from 'react';
import './neckView.css';

const LANDMARKS = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);

export function NeckToolbar({ instrument, detail, children }: {
  instrument: 'guitar' | 'bass';
  detail: string;
  children?: ReactNode;
}) {
  return <div className="neck-toolbar">
    <div className="neck-identity"><span aria-hidden="true" />{instrument === 'bass' ? 'Bass neck' : 'Guitar neck'} <small>{detail}</small></div>
    {children}
  </div>;
}

interface NeckGridProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  width: number;
  height: number;
  left: number;
  right: number;
  firstFret: number;
  lastFret: number;
  strings: readonly string[];
  xAt: (fret: number) => number;
  noteX: (fret: number) => number;
  rowY: (row: number) => number;
  activeRows?: readonly number[];
  underlay?: ReactNode;
}

/** Visual rows run high to low. Each workspace maps its own musical positions onto them. */
export function NeckGrid({ width, height, left, right, firstFret, lastFret, strings,
  xAt, noteX, rowY, activeRows, underlay, children, className, ...svgProps }: NeckGridProps) {
  const top = rowY(0);
  const bottom = rowY(strings.length - 1);
  const center = (top + bottom) / 2;
  return <svg {...svgProps} className={`neck-svg${className ? ` ${className}` : ''}`} viewBox={`0 0 ${width} ${height}`}
    height={height}>
    <rect x={left} y={top - 12} width={right - left} height={bottom - top + 24} rx="10" className="neck-surface" />
    {underlay}
    {Array.from({ length: lastFret - firstFret + 1 }, (_, index) => {
      const fret = firstFret + index;
      return <g key={fret} aria-hidden="true">
        <line x1={xAt(fret)} y1={top - 10} x2={xAt(fret)} y2={bottom + 10} className={fret === 0 ? 'neck-nut' : 'neck-fret'} />
        <text x={noteX(fret)} y={top - 21} className="neck-fret-number">{fret}</text>
        {LANDMARKS.has(fret) && (fret % 12 === 0
          ? <><circle cx={noteX(fret)} cy={center - 11} r="3" className="neck-inlay" /><circle cx={noteX(fret)} cy={center + 11} r="3" className="neck-inlay" /></>
          : <circle cx={noteX(fret)} cy={center} r="3" className="neck-inlay" />)}
      </g>;
    })}
    {strings.map((label, row) => <g key={row} aria-hidden="true" opacity={activeRows && !activeRows.includes(row) ? .4 : undefined}>
      <line x1={left} y1={rowY(row)} x2={right} y2={rowY(row)} className="neck-string" strokeWidth={1 + row * .38} />
      {label && <text x={left * .42} y={rowY(row)} className="neck-tuning">{label}</text>}
    </g>)}
    {children}
  </svg>;
}
