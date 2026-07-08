import { useMemo, useState } from 'react';
import { format, addDays, parseISO } from 'date-fns';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Outcome, OutcomeSize, ConstraintMarker, SIZE_CAPACITY } from '@/types';
import { calculateDaySlot, canScheduleOnDay, findEarliestAvailableDate } from '@/lib/scheduling';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';

interface RescheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outcome: { title: string; size: OutcomeSize; currentDate: string; id?: string };
  allOutcomes: Outcome[];
  constraintMarkers: ConstraintMarker[];
  onConfirm: (newDate: string) => void;
}

export function RescheduleDialog({
  open,
  onOpenChange,
  outcome,
  allOutcomes,
  constraintMarkers,
  onConfirm,
}: RescheduleDialogProps) {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    parseISO(outcome.currentDate)
  );
  const [showConflict, setShowConflict] = useState(false);

  // Exclude the current outcome from calculations when rescheduling
  const outcomesWithoutCurrent = useMemo(() => {
    if (!outcome.id) return allOutcomes;
    return allOutcomes.filter((o) => o.id !== outcome.id);
  }, [allOutcomes, outcome.id]);

  const selectedDateStr = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : '';

  const selectedSlot = useMemo(() => {
    if (!selectedDateStr) return null;
    return calculateDaySlot(selectedDateStr, outcomesWithoutCurrent, constraintMarkers);
  }, [selectedDateStr, outcomesWithoutCurrent, constraintMarkers]);

  const canSchedule = useMemo(() => {
    if (!selectedSlot) return { allowed: false, reason: 'No date selected' };
    return canScheduleOnDay(selectedSlot, outcome.size);
  }, [selectedSlot, outcome.size]);

  const isBlocked = selectedSlot?.effectiveCapacity === 0;

  const handleConfirm = () => {
    if (!selectedDateStr) return;

    if (isBlocked) {
      setShowConflict(true);
      return;
    }

    if (!canSchedule.allowed) {
      setShowConflict(true);
      return;
    }

    onConfirm(selectedDateStr);
    onOpenChange(false);
  };

  const handleAutoFind = () => {
    // Start searching from the day AFTER the reference date
    // If selectedDate is set, use that (user might be looking at a date in the future)
    // Otherwise use current outcome date
    const baseDate = selectedDate || parseISO(outcome.currentDate);
    const startFrom = addDays(baseDate, 1);

    const nextDate = findEarliestAvailableDate(
      outcome.size,
      startFrom,
      outcomesWithoutCurrent,
      constraintMarkers,
      {
        maxDaysToSearch: 60, // Reduced from 365 to start - deep searches can be slow
        excludeDates: [outcome.currentDate], // Never return to source date
      }
    );

    if (nextDate) {
      onConfirm(nextDate);
      onOpenChange(false);
    } else {
      // No valid day found - show a clear message
      toast({
        title: 'No available day found',
        description: `Could not find a slot for size '${outcome.size}' in the next 60 days.`,
        variant: 'destructive',
      });
    }
  };

  const handlePickAnother = () => {
    setShowConflict(false);
  };

  // Day renderer for capacity indication
  const modifiers = useMemo(() => {
    const blocked: Date[] = [];
    const tight: Date[] = [];
    const available: Date[] = [];

    const today = new Date();
    for (let i = 0; i < 60; i++) {
      const date = addDays(today, i);
      const dateStr = format(date, 'yyyy-MM-dd');
      const slot = calculateDaySlot(dateStr, outcomesWithoutCurrent, constraintMarkers);

      if (slot.effectiveCapacity === 0) {
        blocked.push(date);
      } else if (slot.remainingCapacity < SIZE_CAPACITY[outcome.size]) {
        tight.push(date);
      } else {
        available.push(date);
      }
    }

    return { blocked, tight, available };
  }, [outcomesWithoutCurrent, constraintMarkers, outcome.size]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal={true}>
      <DialogContent
        className="sm:max-w-[425px]"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Reschedule "{outcome.title}"</DialogTitle>
          <DialogDescription>
            Pick a new date. {outcome.size} outcome uses {SIZE_CAPACITY[outcome.size]}% execution load.
          </DialogDescription>
        </DialogHeader>

        {!showConflict ? (
          <>
            <div className="py-4">
              <div className="flex justify-center w-full">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                  modifiers={modifiers}
                  modifiersClassNames={{
                    blocked: 'bg-destructive/20 text-destructive',
                    tight: 'bg-warning/20',
                    available: '',
                  }}
                  className={cn("p-3 pointer-events-auto mx-auto")}
                />
              </div>

              {selectedSlot && (
                <div className="mt-4 rounded-md bg-muted p-3 text-sm">
                  <p className="font-medium">
                    {format(selectedDate!, 'EEEE, MMM d')}
                  </p>
                  <p className="text-muted-foreground">
                    Execution load: {selectedSlot.usedCapacity}% used
                  </p>
                  {isBlocked && (
                    <p className="text-destructive mt-1">
                      ⚠ This day is blocked (0% execution load)
                    </p>
                  )}
                  {!isBlocked && !canSchedule.allowed && (
                    <p className="text-warning mt-1">
                      ⚠ {canSchedule.reason}
                    </p>
                  )}
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button variant="ghost" className="mr-auto" onClick={handleAutoFind}>
                Find Next Available
              </Button>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleConfirm} disabled={!selectedDate}>
                Reschedule
              </Button>
            </DialogFooter>
          </>
        ) : (
          <div className="py-4">
            <div className="rounded-md bg-destructive/10 border border-destructive/30 p-4 mb-4">
              <p className="font-medium text-destructive mb-2">
                {isBlocked
                  ? 'This day is blocked (0% execution load)'
                  : `Cannot fit on this day: ${canSchedule.reason}`}
              </p>
              <p className="text-sm text-muted-foreground">
                Choose an option:
              </p>
            </div>

            <p className="text-xs text-muted-foreground mb-3">
              "Next available" will move it forward in time and will not keep it on the original day.
            </p>

            <div className="space-y-2">
              <Button
                variant="default"
                className="w-full justify-start h-12"
                onClick={handleAutoFind}
              >
                Next available day (after {selectedDate ? format(selectedDate, 'MMM d') : 'selected'})
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start h-12"
                onClick={handlePickAnother}
              >
                Pick a different date
              </Button>
              <Button
                variant="ghost"
                className="w-full justify-start h-12"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
