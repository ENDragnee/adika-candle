import { SparkPath } from "./material-chart-math";

const WIDTH = 96;
const HEIGHT = 24;

// Stat-tile trend: the series in the de-emphasis ink, the current
// (last) point as a dot in the accent. Decorative — the tile's value and
// delta say the same in text.
export function Sparkline({
  values,
  color = "var(--color-chart-series-1)",
  className,
}: {
  values: number[];
  color?: string;
  className?: string;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const last = values[values.length - 1];
  const lastY =
    max === min ? HEIGHT / 2 : HEIGHT - ((last - min) / (max - min)) * HEIGHT;

  return (
    <svg
      viewBox={`-3 -3 ${WIDTH + 6} ${HEIGHT + 6}`}
      width={WIDTH}
      height={HEIGHT}
      className={className}
      aria-hidden="true"
    >
      <path
        d={SparkPath(values, WIDTH, HEIGHT)}
        fill="none"
        stroke="var(--color-muted-foreground)"
        strokeOpacity={0.6}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={WIDTH}
        cy={lastY}
        r={3}
        fill={color}
        stroke="var(--color-card)"
        strokeWidth={1.5}
      />
    </svg>
  );
}
