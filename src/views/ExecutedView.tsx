import { useState } from "react";
import { format, parseISO } from "date-fns";
import { useExecutedOutcomes, useUpdateOutcome, useOutcomes } from "@/hooks/useOutcomes";
import { useConstraintMarkers } from "@/hooks/useConstraintMarkers";
import { Outcome } from "@/types";
import { Button } from "@/components/ui/button";
import { Undo2, ChevronRight } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { AppHeader } from "@/components/AppHeader";
import { RescheduleDialog } from "@/components/RescheduleDialog";
import { rescheduleWithRules } from "@/lib/outcomeRules";
import { OutcomeTags } from "@/components/OutcomeTags";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface ExecutedViewProps {
  currentView: View;
  onViewChange: (view: View) => void;
}

export function ExecutedView({ currentView, onViewChange }: ExecutedViewProps) {
  const { data: executedOutcomes = [], isLoading } = useExecutedOutcomes();
  const { data: allOutcomes = [] } = useOutcomes();
  const { data: constraintMarkers = [] } = useConstraintMarkers();
  const updateOutcome = useUpdateOutcome();
  const [restoring, setRestoring] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<Outcome | null>(null);
  const [showReschedule, setShowReschedule] = useState(false);
  const [selectedOutcome, setSelectedOutcome] = useState<Outcome | null>(null);
  const hasDependents = (id: string) =>
    allOutcomes.some((outcome) => outcome.dependency_ids?.includes(id));

  // Group outcomes by executed_at date
  const groupedByDate = executedOutcomes.reduce(
    (acc, outcome) => {
      const dateKey = outcome.executed_at ? format(parseISO(outcome.executed_at), "yyyy-MM-dd") : outcome.date; // fallback to scheduled date if no executed_at
      if (!acc[dateKey]) acc[dateKey] = [];
      acc[dateKey].push(outcome);
      return acc;
    },
    {} as Record<string, Outcome[]>,
  );

  // Sort dates descending (most recent first)
  const sortedDates = Object.keys(groupedByDate).sort((a, b) => b.localeCompare(a));

  const handleRestoreClick = (outcome: Outcome) => {
    setConfirmRestore(outcome);
  };

  const handleConfirmRestore = () => {
    if (!confirmRestore) return;
    setSelectedOutcome(confirmRestore);
    setConfirmRestore(null);
    setShowReschedule(true);
  };

  const handleReschedule = async (newDate: string) => {
    if (!selectedOutcome) return;
    setRestoring(selectedOutcome.id);

    try {
      const workingOutcomes = [
        ...allOutcomes.filter(o => o.id !== selectedOutcome.id),
        { ...selectedOutcome, status: 'active' as const },
      ];

      const updates = rescheduleWithRules({
        movedOutcomes: [{ id: selectedOutcome.id, newDate }],
        allOutcomes: workingOutcomes,
        constraintMarkers,
      });

      const resolvedDate =
        updates.find(u => u.id === selectedOutcome.id)?.newDate ?? newDate;

      await updateOutcome.mutateAsync({
        id: selectedOutcome.id,
        status: 'active',
        date: resolvedDate,
        executed_at: null,
        dedupe_key: updates.find(u => u.id === selectedOutcome.id)?.dedupe_key,
      });

      for (const update of updates) {
        if (update.id === selectedOutcome.id) continue;
        await updateOutcome.mutateAsync({
          id: update.id,
          date: update.newDate,
          dedupe_key: update.dedupe_key,
        });
      }

      const dependentCount = updates.filter(u => u.id !== selectedOutcome.id).length;
      toast({
        title: dependentCount > 0
          ? `Outcome restored + moved ${dependentCount} dependent item(s)`
          : "Outcome restored",
        description: `Rescheduled to ${format(parseISO(resolvedDate), "MMM d")}`,
      });
      setSelectedOutcome(null);
    } catch (error) {
      console.error('Failed to restore outcome:', error);
    } finally {
      setRestoring(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20 md:pb-4">
      <AppHeader currentView={currentView} onViewChange={onViewChange} />

      <main className="flex-1 p-3 md:p-6 mx-auto w-full max-w-5xl">
        {isLoading ? (
          <p className="text-center text-muted-foreground">Loading...</p>
        ) : executedOutcomes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <p className="text-muted-foreground">Nothing executed yet</p>
            <p className="text-sm text-muted-foreground/60">Execute outcomes to see them here</p>
          </div>
        ) : (
          <div className="space-y-6">
            {sortedDates.map((dateKey) => (
              <section key={dateKey}>
                <h2 className="mb-2 text-xs font-medium text-muted-foreground">
                  {format(parseISO(dateKey), "EEEE, MMM d")}
                </h2>
                <div className="space-y-1.5">
                  {groupedByDate[dateKey].map((outcome) => (
                    <div
                      key={outcome.id}
                      className="flex items-center gap-3 border border-border/50 bg-card p-2.5 min-h-[48px]"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-card-foreground text-sm truncate">{outcome.title}</p>
                          <OutcomeTags
                            isDaily={outcome.is_daily}
                            isSequential={
                              (outcome.dependency_ids?.length ?? 0) > 0 || hasDependents(outcome.id)
                            }
                          />
                          <span className="text-xs text-muted shrink-0">{outcome.size}</span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                          <span className="bg-secondary/50 px-1.5 py-0.5">{outcome.bucket}</span>
                          {outcome.checklist_items && outcome.checklist_items.length > 0 && (
                            <span className="text-muted">
                              {outcome.checklist_items.filter((i) => i.status === "executed").length}/
                              {outcome.checklist_items.length} steps
                            </span>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRestoreClick(outcome)}
                        disabled={restoring === outcome.id}
                        className="h-10 gap-1.5 shrink-0"
                      >
                        <Undo2 className="h-4 w-4" />
                        <span className="hidden sm:inline">Restore</span>
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Confirm Restore Dialog */}
      <AlertDialog open={!!confirmRestore} onOpenChange={() => setConfirmRestore(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore to Active?</AlertDialogTitle>
            <AlertDialogDescription>
              This will restore "{confirmRestore?.title}" to active scheduling. You'll choose a new date for it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRestore}>
              Choose Date
              <ChevronRight className="ml-1 h-4 w-4" />
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reschedule Dialog */}
      {selectedOutcome && (
        <RescheduleDialog
          open={showReschedule}
          onOpenChange={setShowReschedule}
          outcome={{
            title: selectedOutcome.title,
            size: selectedOutcome.size,
            currentDate: selectedOutcome.date,
            id: selectedOutcome.id,
          }}
          allOutcomes={allOutcomes.filter((o) => o.id !== selectedOutcome.id)}
          constraintMarkers={constraintMarkers}
          onConfirm={handleReschedule}
        />
      )}
    </div>
  );
}
