import React from 'react';

interface MiniSparklineProps {
  seed: string;
  change24h: number;
  width?: number;
  height?: number;
}

export const MiniSparkline: React.FC<MiniSparklineProps> = ({
  seed,
  change24h,
  width = 76,
  height = 24,
}) => {
  const isPositive = change24h >= 0;
  const strokeColor = isPositive ? '#10B981' : '#F43F5E';

  // Deterministic smooth curve points derived from symbol & 24h delta
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }

  const pts: number[] = [];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    const wave = Math.sin(hash * 0.37 + i * 1.45) * 0.22 + Math.cos(hash * 0.13 + i * 0.9) * 0.12;
    const trend = isPositive ? progress * 0.55 : (1 - progress) * 0.55;
    pts.push(Math.max(0.12, Math.min(0.88, 0.2 + trend * 0.7 + wave)));
  }

  // Force final point direction to match 24h delta cleanly
  if (isPositive) {
    pts[0] = Math.min(pts[0], 0.35);
    pts[count - 1] = Math.max(pts[count - 1], 0.78);
  } else {
    pts[0] = Math.max(pts[0], 0.72);
    pts[count - 1] = Math.min(pts[count - 1], 0.22);
  }

  const coords = pts.map((val, idx) => {
    const x = (idx / (count - 1)) * width;
    const y = height - val * (height - 4) - 2;
    return [x, y] as const;
  });

  const linePath = coords
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const gradId = `spark-${seed.replace(/[^a-zA-Z0-9]/g, '')}-${isPositive ? 'up' : 'dn'}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
