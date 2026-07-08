import { useState } from 'react';
import { MoreHorizontal, Calendar, Type, Maximize2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Outcome, OutcomeSize, ConstraintMarker, SIZE_CAPACITY } from '@/types';
import { RescheduleDialog } from './RescheduleDialog';
import { useUpdateOutcome } from '@/hooks/useOutcomes';
import { toast } from '@/hooks/use-toast';
import { calculateDaySlot, canScheduleOnDay, findEarliestAvailableDate } from '@/lib/scheduling';
import { rescheduleWithRules } from '@/lib/outcomeRules';
import { addDays, parseISO } from 'date-fns';

interface OutcomeQuickMenuProps {
  outcome: Outcome;
  allOutcomes: Outcome[];
  constraintMarkers: ConstraintMarker[];
}

export function OutcomeQuickMenu({ 
  outcome, 
  allOutcomes, 
  constraintMarkers 
}: OutcomeQuickMenuProps) {
  const [showReschedule, setShowReschedule] = useState(false);
  const [showRename, setShowRename] = useState(false);
  const [showResize, setShowResize] = useState(false);
  const [newTitle, setNewTitle] = useState(outcome.title);

  const updateOutcome = useUpdateOutcome();

  const handleReschedule = async (newDate: string) => {
    try {
      const updates = rescheduleWithRules({
        movedOutcomes: [{ id: outcome.id, newDate }],
        allOutcomes,
        constraintMarkers,
      });

      if (updates.length === 0) {
        toast({ title: 'Outcome rescheduled' });
        return;
      }

      for (const update of updates) {
        await updateOutcome.mutateAsync({
          id: update.id,
          date: update.newDate,
          dedupe_key: update.dedupe_key,
        });
      }

      const dependentCount = updates.filter(u => u.id !== outcome.id).length;
      if (dependentCount > 0) {
        toast({ title: `Rescheduled + moved ${dependentCount} dependent item(s)` });
      } else {
        toast({ title: 'Outcome rescheduled' });
      }
    } catch (error) {
      console.error('Failed to reschedule outcome:', error);
      toast({
        title: 'Failed to reschedule',
        variant: 'destructive',
      });
    }
  };

  const handleRename = () => {
    if (!newTitle.trim()) return;
    updateOutcome.mutate(
      { id: outcome.id, title: newTitle.trim() },
      {
        onSuccess: () => {
          toast({ title: 'Outcome renamed' });
          setShowRename(false);
        },
      }
    );
  };

  const handleResize = (newSize: OutcomeSize) => {
    // Check capacity constraints
    const outcomesWithoutCurrent = allOutcomes.filter((o) => o.id !== outcome.id);
    const slot = calculateDaySlot(outcome.date, outcomesWithoutCurrent, constraintMarkers);
    const { allowed, reason } = canScheduleOnDay(slot, newSize);

    if (!allowed) {
      // Find next available date
      const nextDate = findEarliestAvailableDate(
        newSize,
        addDays(parseISO(outcome.date), 0),
        outcomesWithoutCurrent,
        constraintMarkers
      );

      if (nextDate && nextDate !== outcome.date) {
        // Auto-reschedule
        updateOutcome.mutate(
          { id: outcome.id, size: newSize, date: nextDate },
          {
            onSuccess: () => {
              toast({ 
                title: 'Outcome resized and moved',
                description: `Moved to ${nextDate} due to capacity constraints.`
              });
              setShowResize(false);
            },
            onError: (error) => {
              console.error('Failed to resize outcome:', error);
              toast({ 
                title: 'Failed to resize', 
                description: error.message,
                variant: 'destructive' 
              });
            },
          }
        );
      } else {
        toast({ 
          title: 'Cannot resize', 
          description: reason,
          variant: 'destructive' 
        });
      }
      return;
    }

    updateOutcome.mutate(
      { id: outcome.id, size: newSize },
      {
        onSuccess: () => {
          toast({ title: 'Outcome resized' });
          setShowResize(false);
        },
        onError: (error) => {
          console.error('Failed to resize outcome:', error);
          toast({ 
            title: 'Failed to resize', 
            description: error.message,
            variant: 'destructive' 
          });
        },
      }
    );
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button 
            className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-[background-color,color] duration-150 ease-out hover:bg-secondary/50 hover:text-foreground motion-reduce:transition-none"
            aria-label="Open outcome quick actions"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem onClick={() => setShowReschedule(true)}>
            <Calendar className="mr-2 h-4 w-4" />
            Reschedule
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setShowRename(true)}>
            <Type className="mr-2 h-4 w-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setShowResize(true)}>
            <Maximize2 className="mr-2 h-4 w-4" />
            Change Size
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <RescheduleDialog
        open={showReschedule}
        onOpenChange={setShowReschedule}
        outcome={{ 
          title: outcome.title, 
          size: outcome.size as OutcomeSize, 
          currentDate: outcome.date,
          id: outcome.id 
        }}
        allOutcomes={allOutcomes}
        constraintMarkers={constraintMarkers}
        onConfirm={handleReschedule}
      />

      {/* Rename Dialog */}
      <Dialog open={showRename} onOpenChange={setShowRename}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Rename Outcome</DialogTitle>
            <DialogDescription>
              Update this outcome title.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Outcome title..."
              className="h-12 text-base"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRename(false)}>
              Cancel
            </Button>
            <Button onClick={handleRename} disabled={!newTitle.trim()}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Resize Dialog */}
      <Dialog open={showResize} onOpenChange={setShowResize}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Change Size</DialogTitle>
            <DialogDescription>
              Change this outcome execution load.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-2">
            {(['XS', 'S', 'M', 'L'] as OutcomeSize[]).map((size) => (
              <Button
                key={size}
                variant={outcome.size === size ? 'default' : 'outline'}
                className="w-full justify-start h-12"
                onClick={() => handleResize(size)}
              >
                <span className="font-medium mr-2">{size}</span>
                <span className="text-muted-foreground">
                  ({SIZE_CAPACITY[size]}% capacity)
                </span>
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
