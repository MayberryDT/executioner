import { cn } from '@/lib/utils';

interface OutcomeTagsProps {
  isDaily?: boolean;
  isSequential?: boolean;
  className?: string;
}

export function OutcomeTags({ isDaily, isSequential, className }: OutcomeTagsProps) {
  if (!isDaily && !isSequential) return null;

  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      {isDaily && (
        <span className="rounded border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          DAILY
        </span>
      )}
      {isSequential && (
        <span className="rounded border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          SEQUENTIAL
        </span>
      )}
    </div>
  );
}
