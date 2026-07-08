import { cn } from '@/lib/utils';

interface CapacityBarProps {
  baseCapacity: number;
  usedCapacity: number;
  className?: string;
}

export function CapacityBar({ baseCapacity, usedCapacity, className }: CapacityBarProps) {
  const percentage = baseCapacity > 0 ? (usedCapacity / baseCapacity) * 100 : 0;
  const isOverCapacity = usedCapacity > baseCapacity;
  const isBlocked = baseCapacity === 0;

  return (
    <div className={cn('h-1 w-full rounded-full bg-muted/30', className)}>
      <div
        className={cn(
          'h-full rounded-full transition-[background-color,width] duration-300 ease-out motion-reduce:transition-none',
          isBlocked
            ? 'bg-muted/50'
            : isOverCapacity
            ? 'bg-destructive'
            : percentage > 80
            ? 'bg-chart-3'
            : 'bg-primary/50'
        )}
        style={{ width: `${Math.min(percentage, 100)}%` }}
      />
    </div>
  );
}
