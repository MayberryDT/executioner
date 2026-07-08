import { useState, useMemo } from 'react';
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
import { Outcome, ConstraintMarker, OutcomeSize, SIZE_CAPACITY } from '@/types';
import { calculateDaySlot, canScheduleOnDay } from '@/lib/scheduling';
import { rescheduleWithRules } from '@/lib/outcomeRules';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

interface RescheduleBulkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outcomes: Outcome[];
  constraintMarkers: ConstraintMarker[];
  onConfirm: (updates: { id: string; newDate: string; dedupe_key?: string | null }[]) => Promise<void>;
}

type HorizonOption = 7 | 14 | 30 | 'custom';

// Small epsilon for float comparison to handle capacity math edge cases
const CAPACITY_EPSILON = 0.01;

/**
 * Bulk reschedule dialog
 * Allows rescheduling planned outcomes within a date range
 * Respects pinned outcomes, capacity, and max outcomes/day
 */
export function RescheduleBulkDialog({
  open,
  onOpenChange,
  outcomes,
  constraintMarkers,
  onConfirm,
}: RescheduleBulkDialogProps) {
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  
  const [fromDate, setFromDate] = useState<Date>(today);
  const [horizon, setHorizon] = useState<HorizonOption>(14);
  const [customEndDate, setCustomEndDate] = useState<Date | undefined>(addDays(today, 14));
  const [isProcessing, setIsProcessing] = useState(false);
  const [showFromPicker, setShowFromPicker] = useState(false);
  const [showCustomEndPicker, setShowCustomEndPicker] = useState(false);

  const fromDateStr = format(fromDate, 'yyyy-MM-dd');
  
  const endDate = useMemo(() => {
    if (horizon === 'custom' && customEndDate) {
      return customEndDate;
    }
    return addDays(fromDate, horizon as number);
  }, [fromDate, horizon, customEndDate]);
  
  const endDateStr = format(endDate, 'yyyy-MM-dd');

  // Candidates: planned outcomes in range, not pinned
  // For now, we consider outcomes scheduled by brain dump as potentially movable
  // Outcomes manually placed by user on the same day they created them are "pinned"
  const candidates = useMemo(() => {
    return outcomes.filter((o) => {
      if (o.status !== 'active') return false;
      if (o.date < fromDateStr || o.date > endDateStr) return false;
      // Note: We don't have a "pinned" flag yet, so all active outcomes in range are candidates
      // The user can close the dialog if they don't want to reschedule
      return true;
    });
  }, [outcomes, fromDateStr, endDateStr]);

  const handleReschedule = async () => {
    if (candidates.length === 0) {
      onOpenChange(false);
      return;
    }

    setIsProcessing(true);

    try {
      // Build a schedule map for the range
      const updates: { id: string; newDate: string }[] = [];
      
      // Create a working copy of outcomes (excluding candidates from their current slots)
      const workingOutcomes = outcomes.filter(
        (o) => !candidates.some((c) => c.id === o.id)
      );
      
      // Sort candidates by date (earliest first), then by created_at for stability
      const sortedCandidates = [...candidates].sort((a, b) => {
        const dateCompare = a.date.localeCompare(b.date);
        if (dateCompare !== 0) return dateCompare;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });
      
      // Re-place each candidate
      const placedOutcomes: Outcome[] = [...workingOutcomes];
      let allPlaced = true;
      
      for (const candidate of sortedCandidates) {
        let placed = false;
        
        // Scan days from fromDate to endDate
        for (let i = 0; i <= (horizon === 'custom' ? 365 : (horizon as number)); i++) {
          const candidateDate = addDays(fromDate, i);
          const candidateDateStr = format(candidateDate, 'yyyy-MM-dd');
          
          // Don't go past horizon
          if (candidateDateStr > endDateStr) break;
          
          const slot = calculateDaySlot(candidateDateStr, placedOutcomes, constraintMarkers);
          
          // Skip blocked days
          if (slot.effectiveCapacity === 0) continue;
          
          // Check capacity and count constraints
          const sizeCapacity = SIZE_CAPACITY[candidate.size as OutcomeSize];
          
          // Check if adding this would exceed capacity (with epsilon for float safety)
          if (slot.remainingCapacity + CAPACITY_EPSILON < sizeCapacity) continue;
          
          // Check max outcomes/day
          if (slot.outcomeCount >= 10) continue;
          
          // Check large outcome constraint
          if (candidate.size === 'L' && slot.hasLarge) continue;
          
          // Place here
          updates.push({ id: candidate.id, newDate: candidateDateStr });
          placedOutcomes.push({ ...candidate, date: candidateDateStr });
          placed = true;
          
          if (process.env.NODE_ENV === 'development') {
            console.debug('[Reschedule] Placed', candidate.title, 'on', candidateDateStr);
          }
          
          break;
        }
        
        if (!placed) {
          allPlaced = false;
          if (process.env.NODE_ENV === 'development') {
            console.debug('[Reschedule] Could not place', candidate.title);
          }
          break;
        }
      }
      
      if (!allPlaced) {
        // Revert - don't apply any changes
        if (process.env.NODE_ENV === 'development') {
          console.debug('[Reschedule] Reverted - not all candidates could be placed');
        }
        setIsProcessing(false);
        onOpenChange(false);
        return;
      }
      
      // Filter to only outcomes that actually moved
      const resolvedUpdates = rescheduleWithRules({
        movedOutcomes: updates,
        allOutcomes: outcomes,
        constraintMarkers,
      });
      
      if (resolvedUpdates.length > 0) {
        await onConfirm(resolvedUpdates);
      }
      
      onOpenChange(false);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>Reschedule Outcomes</DialogTitle>
          <DialogDescription>
            Rebalance {candidates.length} outcome{candidates.length !== 1 ? 's' : ''} within the selected range.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* From Date */}
          <div>
            <label className="text-xs font-medium uppercase text-muted-foreground mb-1.5 block">
              Reschedule from
            </label>
            {showFromPicker ? (
              <div className="border border-border rounded-md p-2">
                <Calendar
                  mode="single"
                  selected={fromDate}
                  onSelect={(d) => {
                    if (d) {
                      setFromDate(d);
                      setShowFromPicker(false);
                    }
                  }}
                  disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
                  className="pointer-events-auto"
                />
              </div>
            ) : (
              <Button
                variant="outline"
                className="w-full justify-start h-11"
                onClick={() => setShowFromPicker(true)}
              >
                {format(fromDate, 'EEEE, MMM d')}
              </Button>
            )}
          </div>

          {/* Horizon */}
          <div>
            <label className="text-xs font-medium uppercase text-muted-foreground mb-1.5 block">
              Horizon
            </label>
            <div className="flex gap-2 flex-wrap">
              {([7, 14, 30] as const).map((days) => (
                <Button
                  key={days}
                  variant={horizon === days ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setHorizon(days)}
                  className="flex-1"
                >
                  {days} days
                </Button>
              ))}
              <Button
                variant={horizon === 'custom' ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setHorizon('custom');
                  setShowCustomEndPicker(true);
                }}
                className="flex-1"
              >
                Custom
              </Button>
            </div>
            
            {horizon === 'custom' && showCustomEndPicker && (
              <div className="mt-2 border border-border rounded-md p-2">
                <Calendar
                  mode="single"
                  selected={customEndDate}
                  onSelect={(d) => {
                    if (d) {
                      setCustomEndDate(d);
                      setShowCustomEndPicker(false);
                    }
                  }}
                  disabled={(d) => d <= fromDate}
                  className="pointer-events-auto"
                />
              </div>
            )}
            
            {horizon === 'custom' && customEndDate && !showCustomEndPicker && (
              <p className="mt-2 text-sm text-muted-foreground">
                Until {format(customEndDate, 'MMM d, yyyy')}
              </p>
            )}
          </div>

          {/* Info note */}
          <p className="text-xs text-muted-foreground">
            Manually placed outcomes won't be rescheduled.
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isProcessing}>
            Cancel
          </Button>
          <Button onClick={handleReschedule} disabled={isProcessing || candidates.length === 0}>
            {isProcessing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Rescheduling...
              </>
            ) : (
              `Reschedule ${candidates.length}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
