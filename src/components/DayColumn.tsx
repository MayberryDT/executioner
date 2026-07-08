import { useState } from 'react';
import { format, isToday, isTomorrow, addDays } from 'date-fns';
import { DayCapacity, SIZE_CAPACITY, Outcome, ConstraintMarker } from '@/types';
import { useDroppable } from '@dnd-kit/core';
import { DayLoadIndicator } from './DayLoadIndicator';
import { OutcomeCard } from './OutcomeCard';
import { UnifiedConstraintDialog } from './UnifiedConstraintDialog';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';
import { AlertTriangle, Pencil } from 'lucide-react';
import { useUpdateOutcome, useOutcomes } from '@/hooks/useOutcomes';
import { useConstraintMarkers } from '@/hooks/useConstraintMarkers';
import { rescheduleWithRules } from '@/lib/outcomeRules';
import { getEffectiveCapacity, getUsedCapacity } from '@/lib/capacity';
import { toast } from '@/hooks/use-toast';
import { OutcomeTags } from './OutcomeTags';

interface DayColumnProps {
  dayCapacity: DayCapacity;
  onOutcomeClick: (id: string) => void;
}

export function DayColumn({ dayCapacity, onOutcomeClick }: DayColumnProps) {
  const [constraintDialogState, setConstraintDialogState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    defaultDate?: string;
    existingConstraint?: ConstraintMarker;
  }>({ open: false, mode: 'create' });

  const { setNodeRef, isOver } = useDroppable({
    id: dayCapacity.date,
  });

  const date = new Date(dayCapacity.date + 'T00:00:00');
  const today = isToday(date);
  const tomorrow = isTomorrow(date);
  const isBlocked = dayCapacity.baseCapacity === 0;
  const hasConflict = isBlocked && dayCapacity.outcomes.length > 0;
  const hasConstraints = dayCapacity.constraintMarkers.length > 0;

  const updateOutcome = useUpdateOutcome();
  const { data: allOutcomes = [] } = useOutcomes();
  const { data: allConstraints = [] } = useConstraintMarkers({
    start: dayCapacity.date,
    end: format(addDays(date, 60), 'yyyy-MM-dd'),
  });
  const hasDependents = (id: string) =>
    allOutcomes.some((outcome) => outcome.dependency_ids?.includes(id));

  const label = today
    ? 'Today'
    : tomorrow
      ? 'Tomorrow'
      : format(date, 'EEEE');

  // Find next available day for moving outcomes off blocked days
  const findNextAvailableDate = (outcomes: Outcome[]): string | null => {
    const totalNeeded = outcomes.reduce(
      (sum, o) => sum + SIZE_CAPACITY[o.size as keyof typeof SIZE_CAPACITY],
      0
    );

    for (let i = 1; i <= 60; i++) {
      const candidateDate = addDays(date, i);
      const candidateStr = format(candidateDate, 'yyyy-MM-dd');
      const capacity = getEffectiveCapacity(candidateDate, allConstraints);

      if (capacity > 0 && capacity >= totalNeeded) {
        return candidateStr;
      }
    }
    return null;
  };

  const handleOutcomeClick = (id: string) => {
    if (typeof document !== 'undefined' && document.documentElement.dataset.modalOpen === 'true') {
      return;
    }
    onOutcomeClick(id);
  };

  const handleMoveAllToNextDay = async () => {
    const nextDate = findNextAvailableDate(dayCapacity.outcomes);
    if (!nextDate) {
      toast({
        title: 'No available day found',
        description: 'Could not find a day with enough Execution Load availability in the next 60 days.',
        variant: 'destructive',
      });
      return;
    }

    const movedCount = dayCapacity.outcomes.length;

    const updates = rescheduleWithRules({
      movedOutcomes: dayCapacity.outcomes.map(outcome => ({
        id: outcome.id,
        newDate: nextDate,
      })),
      allOutcomes,
      constraintMarkers: allConstraints,
    });

    for (const update of updates) {
      await updateOutcome.mutateAsync({
        id: update.id,
        date: update.newDate,
        dedupe_key: update.dedupe_key,
      });
    }

    toast({
      title: `Moved ${movedCount} outcome${movedCount > 1 ? 's' : ''} to ${format(new Date(nextDate + 'T00:00:00'), 'MMM d')}`,
    });
  };

  // Display execution load string
  const capacityDisplay = hasConflict
    ? '(conflict)'
    : `Execution Load: ${dayCapacity.usedCapacity}%`;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-1 flex-col transition-[background-color,box-shadow] duration-150 ease-out motion-reduce:transition-none",
        isOver && "bg-primary/5 ring-1 ring-primary/20"
      )}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className={cn('text-base font-semibold', today && 'text-primary')}>
            {label}
          </h2>
          <span className="text-xs text-muted-foreground">{format(date, 'MMM d')}</span>
        </div>
        <span className={cn(
          "text-xs",
          hasConflict ? "text-destructive font-medium" : "text-muted-foreground"
        )}>
          {capacityDisplay}
        </span>
      </div>

      <DayLoadIndicator
        outcomes={dayCapacity.outcomes}
        baseCapacity={dayCapacity.baseCapacity}
        className="mb-2"
      />

      {hasConstraints && !isBlocked && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3 -mx-1.5 px-1.5">
          {dayCapacity.constraintMarkers.map((c) => (
            <button
              key={c.id}
              onClick={() => setConstraintDialogState({
                open: true,
                mode: 'edit',
                existingConstraint: c,
                defaultDate: dayCapacity.date
              })}
              className="inline-flex min-h-10 items-center gap-1 border border-border/50 bg-muted/50 px-2 py-1 text-left text-xs transition-[background-color,border-color,color] duration-150 ease-out hover:bg-muted motion-reduce:transition-none"
            >
              <span className="text-muted-foreground">⊘</span>
              <span className="truncate max-w-[100px]">{c.title}</span>
              <span className="text-muted-foreground">{100 - c.capacity_percent}%</span>
            </button>
          ))}
        </div>
      )}

      {isBlocked ? (
        hasConflict ? (
          // Show conflict state with outcomes that shouldn't be here
          <div className="flex flex-1 flex-col border border-destructive/50 bg-destructive/5 p-3">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="h-4 w-4 text-destructive shrink-0" />
              <p className="text-sm font-medium text-destructive">
                Blocked Day. {dayCapacity.outcomes.length} outcome{dayCapacity.outcomes.length > 1 ? 's' : ''} conflict
              </p>
            </div>

            <div className="flex flex-col gap-2 mb-3">
              {dayCapacity.outcomes.map((outcome) => (
                <button
                  key={outcome.id}
                  onClick={() => handleOutcomeClick(outcome.id)}
                  className="text-left text-sm p-3 bg-background/80 border border-destructive/30 rounded hover:bg-background min-h-[44px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex-1 truncate">{outcome.title}</span>
                    <OutcomeTags
                      isDaily={outcome.is_daily}
                      isSequential={
                        (outcome.dependency_ids?.length ?? 0) > 0 || hasDependents(outcome.id)
                      }
                    />
                  </div>
                </button>
              ))}
            </div>

            <Button
              size="default"
              variant="destructive"
              onClick={handleMoveAllToNextDay}
              disabled={updateOutcome.isPending}
              className="h-11 md:h-10"
            >
              {updateOutcome.isPending ? 'Pushing...' : 'Push to Next Available'}
            </Button>
          </div>
        ) : (
          // Normal blocked state with no outcomes - make it clickable to edit constraints
          <button
            onClick={() => setConstraintDialogState({
              open: true,
              mode: 'edit',
              existingConstraint: dayCapacity.constraintMarkers[0],
              defaultDate: dayCapacity.date
            })}
            className="flex flex-1 items-center justify-center border border-dashed border-border/30 p-4 transition-[background-color,border-color] duration-150 ease-out hover:bg-secondary/20 motion-reduce:transition-none"
          >
            <p className="text-center text-sm text-muted-foreground">
              Execution blocked
              {dayCapacity.constraintMarkers.length > 0 && (
                <span className="block text-xs mt-1">
                  {dayCapacity.constraintMarkers[0].title}
                  {dayCapacity.constraintMarkers.length > 1 && ` +${dayCapacity.constraintMarkers.length - 1}`}
                </span>
              )}
            </p>
          </button>
        )
      ) : dayCapacity.outcomes.length === 0 ? (
        <div className="flex flex-1 items-center justify-center border border-dashed border-border/30 p-4">
          <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {dayCapacity.outcomes.map((outcome) => (
            <OutcomeCard
              key={outcome.id}
              outcome={outcome}
              onClick={() => handleOutcomeClick(outcome.id)}
              allOutcomes={allOutcomes}
              constraintMarkers={allConstraints}
            />
          ))}
        </div>
      )}

      <UnifiedConstraintDialog
        open={constraintDialogState.open}
        onOpenChange={(open) => setConstraintDialogState(prev => ({ ...prev, open }))}
        mode={constraintDialogState.mode}
        defaultDate={constraintDialogState.defaultDate}
        existingConstraint={constraintDialogState.existingConstraint}
      />
    </div>
  );
}
