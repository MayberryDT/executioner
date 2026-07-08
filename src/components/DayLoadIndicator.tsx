import { Outcome, SIZE_CAPACITY, OutcomeSize } from '@/types';
import { cn } from '@/lib/utils';

interface DayLoadIndicatorProps {
  outcomes: Outcome[];
  baseCapacity: number; // Effective max after constraints (0-100)
  className?: string;
}

/**
 * Execution Load Indicator
 * Shows a clear 0-100% capacity bar with:
 * - Limit marker when baseCapacity < 100
 * - Overflow visualization when scheduled > baseCapacity
 * - Overbooked label when overbooked
 */
export function DayLoadIndicator({ outcomes, baseCapacity, className }: DayLoadIndicatorProps) {
  const activeOutcomes = outcomes.filter(o => o.status === 'active');
  const usedCapacity = activeOutcomes.reduce(
    (sum, o) => sum + SIZE_CAPACITY[o.size as OutcomeSize],
    0
  );

  const effectiveMax = baseCapacity; // 0-100
  const isBlocked = effectiveMax === 0;
  const isOverbooked = usedCapacity > effectiveMax;
  const overbookedPercent = Math.max(0, usedCapacity - effectiveMax);

  // Calculate utilization relative to effective max (constraint-adjusted)
  // This determines bar color thresholds
  const utilizationPercent = effectiveMax <= 0
    ? (usedCapacity > 0 ? 100 : 0) // Blocked day: any load = 100% utilization
    : (usedCapacity / effectiveMax) * 100;

  // Color classification based on utilization thresholds
  // >= 90% = red, 70-89% = yellow, <70% = white/primary
  const getUtilizationColor = () => {
    if (usedCapacity === 0) return 'bg-primary/70';
    if (utilizationPercent >= 90) return 'bg-destructive/80';
    if (utilizationPercent >= 70) return 'bg-amber-500/80';
    return 'bg-primary/70';
  };

  const withinLimitColor = getUtilizationColor();

  // Calculate segments with overflow handling
  let cumulative = 0;

  return (
    <div className={cn('flex flex-col gap-0.5', className)}>
      {/* Execution Load Bar (0-100%) - Clear load visualization */}
      <div className="relative h-2.5 w-full rounded-sm bg-muted/40 overflow-visible">
        {/* 100% capacity track (full bar background) */}
        <div className="absolute inset-0 rounded-sm border border-border/30" />

        {/* Outcome segments */}
        {activeOutcomes.map((outcome, idx) => {
          const segmentWidth = SIZE_CAPACITY[outcome.size as OutcomeSize];
          const left = cumulative;
          cumulative += segmentWidth;

          // Determine if this segment is within limit, partially overflow, or fully overflow
          const segmentEnd = left + segmentWidth;
          const isPartialOverflow = left < effectiveMax && segmentEnd > effectiveMax;
          const isFullOverflow = left >= effectiveMax;

          // For partially overflowing segments, we render two parts
          if (isPartialOverflow && effectiveMax > 0) {
            const withinWidth = effectiveMax - left;
            const overflowWidth = segmentEnd - effectiveMax;
            return (
              <div key={outcome.id}>
                {/* Within-limit part - uses utilization-based color */}
                <div
                  className={cn(
                    'absolute top-0.5 bottom-0.5 transition-[background-color,left,width] duration-300 ease-out motion-reduce:transition-none',
                    withinLimitColor,
                    idx === 0 && 'rounded-l-sm'
                  )}
                  style={{
                    left: `${left}%`,
                    width: `${withinWidth}%`,
                  }}
                  title={`${outcome.title} (${outcome.size}: ${segmentWidth}%)`}
                />
                {/* Overflow part - always red */}
                <div
                  className="absolute top-0.5 bottom-0.5 bg-destructive/80 transition-[left,width] duration-300 ease-out motion-reduce:transition-none"
                  style={{
                    left: `${effectiveMax}%`,
                    width: `${Math.min(overflowWidth, 100 - effectiveMax)}%`,
                  }}
                  title={`${outcome.title} (${outcome.size}: ${segmentWidth}%) - OVERFLOW`}
                />
              </div>
            );
          }

          return (
            <div
              key={outcome.id}
              className={cn(
                'absolute top-0.5 bottom-0.5 transition-[background-color,left,width] duration-300 ease-out motion-reduce:transition-none',
                // Full overflow or blocked = always red, otherwise use utilization color
                isFullOverflow || isBlocked
                  ? 'bg-destructive/80'
                  : withinLimitColor,
                idx === 0 && 'rounded-l-sm',
                idx === activeOutcomes.length - 1 && cumulative <= 100 && 'rounded-r-sm'
              )}
              style={{
                left: `${Math.min(left, 100)}%`,
                width: `${Math.min(segmentWidth, Math.max(0, 100 - left))}%`,
              }}
              title={`${outcome.title} (${outcome.size}: ${segmentWidth}%)${isFullOverflow ? ' - OVERFLOW' : ''}`}
            />
          );
        })}

        {/* Effective limit marker (vertical line at constraint-adjusted max) */}
        {effectiveMax < 100 && effectiveMax > 0 && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-amber-500 z-10"
            style={{ left: `${effectiveMax}%` }}
          />
        )}

        {/* 100% end marker */}
        <div className="absolute right-0 top-0 bottom-0 w-0.5 bg-muted-foreground/50 rounded-r-sm" />
      </div>

      {/* Labels row */}
      <div className="flex justify-between items-center text-[10px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <span>{Math.round(usedCapacity)}% used</span>
          {isOverbooked && (
            <span className="text-destructive font-medium">
              Overbooked: +{Math.round(overbookedPercent)}%
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {effectiveMax < 100 && (
            <span className="text-amber-600">Max: {effectiveMax}%</span>
          )}
          {activeOutcomes.length > 0 && (
            <span>{activeOutcomes.length} outcome{activeOutcomes.length !== 1 ? 's' : ''}</span>
          )}
        </div>
      </div>
    </div>
  );
}
