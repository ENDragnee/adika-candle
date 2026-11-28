import { MOTION } from "@/components/motion/motion-tokens";
import type { Tone } from "@/components/ui/tone-badge";
import { ToneColor } from "@/components/ui/tone-badge";
import {
  RUNWAY_CRITICAL_DAYS,
  RUNWAY_WARN_DAYS,
  RunwayFraction,
  type RunwayStatus,
} from "./material-chart-math";

export const RUNWAY_TONE: Record<RunwayStatus, Tone> = {
  critical: "critical",
  warning: "warning",
  good: "good",
  idle: "neutral",
};

// Days left as a meter on a shared scale: the fill carries the status
// color, the track is a lighter step of it, and hairline ticks mark the
// critical and warning thresholds. Idle (nothing used) draws an empty
// track — it doesn't run out.
export function RunwayBar({
  daysLeft,
  status,
  scaleDays,
}: {
  daysLeft: number | null;
  status: RunwayStatus;
  scaleDays: number;
}) {
  const color = ToneColor(RUNWAY_TONE[status]);
  const fraction = daysLeft === null ? 0 : RunwayFraction(daysLeft, scaleDays);
  return (
    <div
      className="relative h-2.5 w-full overflow-hidden rounded-full"
      style={{
        backgroundColor: `color-mix(in oklab, ${color} 16%, transparent)`,
      }}
      aria-hidden="true"
    >
      <div
        className="h-full rounded-full"
        style={{
          width: `${fraction * 100}%`,
          backgroundColor: color,
          transition: `width ${MOTION.updateMs}ms ${MOTION.easeOut}`,
        }}
      />
      {[RUNWAY_CRITICAL_DAYS, RUNWAY_WARN_DAYS].map((days) =>
        days < scaleDays ? (
          <span
            key={days}
            className="absolute inset-y-0 w-px bg-card"
            style={{ left: `${(days / scaleDays) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}
