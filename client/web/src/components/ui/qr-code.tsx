// qr-code.tsx — SVG renderer for the zero-dependency QR matrix.
import React from 'react';
import { qrMatrix } from '@/lib/qr';

export function QrCode({
  value,
  size = 160,
  label = 'QR code',
  className = '',
}: {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}) {
  let matrix: boolean[][] = [];
  try {
    matrix = qrMatrix(value || ' ');
  } catch {
    matrix = [];
  }
  if (matrix.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-lumina-muted text-xs text-[#5C6579] ${className}`}
        style={{ width: size, height: size }}
      >
        QR unavailable
      </div>
    );
  }
  const quiet = 4;
  const n = matrix.length + quiet * 2;
  const rects: React.ReactNode[] = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) rects.push(<rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} />);
    }
  }
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${n} ${n}`}
      width={size}
      height={size}
      className={className}
      shapeRendering="crispEdges"
    >
      <rect width={n} height={n} fill="#FFFFFF" />
      <g fill="#0F1B3D">{rects}</g>
    </svg>
  );
}
