import { useMemo, useState, useEffect } from 'react';
import { format, isValid } from 'date-fns';
import { ArrowLeft, AlertTriangle, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { PlanPreviewEditor } from './PlanPreviewEditor';
import { PlanPreview, PlanPreviewOutcome, PlanPreviewEditedOutcome } from '@/stores/brainDumpSessionStore';
import { SIZE_CAPACITY, OutcomeSize, Outcome, ConstraintMarker, normalizeOutcomeSize } from '@/types';
import { getEffectiveCapacity } from '@/lib/scheduling';
import { useIsMobile } from '@/hooks/use-mobile';

interface PlanPreviewStepProps {
  preview: PlanPreview;
  existingOutcomes: Outcome[];
  existingConstraints: ConstraintMarker[];
  draftConstraints: { capacity_percent: number; start_date: string; end_date?: string; recurrence_type?: 'weekly' | null; recurrence_weekdays?: number[] | null }[];
  onUpdateOutcomeDate: (id: string, newDate: string) => void;
  onUpdateEditedOutcomeDate: (id: string, newDate: string) => void;
  onBack: () => void;
  onCommit: () => void;
  isCommitting: boolean;
}

export function PlanPreviewStep({
  preview,
  existingOutcomes,
  existingConstraints,
  draftConstraints,
  onUpdateOutcomeDate,
  onUpdateEditedOutcomeDate,
  onBack,
  onCommit,
  isCommitting,
}: PlanPreviewStepProps) {
  const isMobile = useIsMobile();
  const combinedConstraints = useMemo(() => {
    const now = new Date().toISOString();
    const draftAsMarkers: ConstraintMarker[] = draftConstraints.map((constraint, index) => ({
      id: `draft-${index}`,
      created_at: now,
      title: 'Draft constraint',
      start_date: constraint.start_date,
      end_date: constraint.end_date ?? null,
      capacity_percent: constraint.capacity_percent,
      recurrence_type: constraint.recurrence_type ?? null,
      recurrence_weekdays: constraint.recurrence_weekdays ?? null,
    }));
    return [...existingConstraints, ...draftAsMarkers];
  }, [existingConstraints, draftConstraints]);

  // Calculate execution load per day including preview outcomes
  const dayLoads = useMemo(() => {
    const loads: Record<string, { used: number; effective: number }> = {};

    // Get unique dates from preview
    const dates = [...new Set(preview.outcomes.map(o => o.scheduledDate))];

    // Also include dates from existing outcomes
    existingOutcomes
      .filter(o => o.status === 'active')
      .forEach(o => {
        if (!dates.includes(o.date)) dates.push(o.date);
      });

    // Also include reflow dates
    preview.outcomesToReflow.forEach(r => {
      if (!dates.includes(r.newDate)) dates.push(r.newDate);
    });

    preview.editedOutcomes.forEach(r => {
      if (!dates.includes(r.scheduledDate)) dates.push(r.scheduledDate);
    });

    dates.sort();

    for (const date of dates) {
      // Calculate effective capacity considering both existing and draft constraints
      const effective = getEffectiveCapacity(date, combinedConstraints);

      // Calculate used capacity
      let used = 0;

      // Add existing outcomes (that aren't being reflowed or edited)
      const reflowIds = new Set(preview.outcomesToReflow.map(r => r.id));
      const editIds = new Set(preview.editedOutcomes.map(r => r.id));
      existingOutcomes
        .filter(o => o.status === 'active' && o.date === date && !reflowIds.has(o.id) && !editIds.has(o.id))
        .forEach(o => {
          used += SIZE_CAPACITY[o.size as OutcomeSize];
        });

      // Add reflowed outcomes at their new dates
      preview.outcomesToReflow
        .filter(r => r.newDate === date)
        .forEach(() => {
          // Find original outcome to get size
          const original = existingOutcomes.find(o => preview.outcomesToReflow.some(r => r.id === o.id && r.newDate === date));
          if (original) {
            used += SIZE_CAPACITY[original.size as OutcomeSize];
          }
        });

      // Add preview outcomes
      preview.outcomes
        .filter(o => o.scheduledDate === date)
        .forEach(o => {
          used += SIZE_CAPACITY[o.size];
        });

      preview.editedOutcomes
        .filter(o => o.scheduledDate === date)
        .forEach(o => {
          used += SIZE_CAPACITY[o.size];
        });

      loads[date] = { used, effective };
    }

    return loads;
  }, [preview, existingOutcomes, combinedConstraints]);

  // Group outcomes by scheduled date
  const outcomesByDate = useMemo(() => {
    const grouped: Record<string, PlanPreviewOutcome[]> = {};
    for (const outcome of preview.outcomes) {
      if (!grouped[outcome.scheduledDate]) {
        grouped[outcome.scheduledDate] = [];
      }
      grouped[outcome.scheduledDate].push(outcome);
    }
    return grouped;
  }, [preview.outcomes]);

  const editedByDate = useMemo(() => {
    const map: Record<string, PlanPreviewEditedOutcome[]> = {};
    for (const outcome of preview.editedOutcomes) {
      if (!map[outcome.proposedDate]) map[outcome.proposedDate] = [];
      map[outcome.proposedDate].push(outcome);
    }
    return map;
  }, [preview.editedOutcomes]);

  const sortedDates = useMemo(() => Array.from(
    new Set([
      ...Object.keys(outcomesByDate),
      ...Object.keys(editedByDate),
    ])
  ).sort(), [outcomesByDate, editedByDate]);

  // State for master-detail selection
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<string | null>(null);
  const [isMobileEditorOpen, setIsMobileEditorOpen] = useState(false);

  // Auto-select first edit or outcome (Desktop only)
  useEffect(() => {
    if (isMobile || selectedOutcomeId) return;

    // Try finding first item
    for (const date of sortedDates) {
      const edits = editedByDate[date];
      if (edits && edits.length > 0) {
        setSelectedOutcomeId(edits[0].id);
        return;
      }
      const outcomes = outcomesByDate[date];
      if (outcomes && outcomes.length > 0) {
        setSelectedOutcomeId(outcomes[0].id);
        return;
      }
    }
  }, [sortedDates, editedByDate, outcomesByDate, selectedOutcomeId, isMobile]);

  // Find selected item data (could be in edited or new outcomes)
  const selectedOutcome = (() => {
    if (!selectedOutcomeId) return null;
    let found = preview.outcomes.find(o => o.id === selectedOutcomeId);
    if (!found) {
      // Search in edited outcomes
      found = preview.editedOutcomes.find(o => o.id === selectedOutcomeId) as any;
    }
    return found;
  })();

  const handleOutcomeClick = (id: string) => {
    setSelectedOutcomeId(id);
    if (isMobile) {
      setIsMobileEditorOpen(true);
    }
  };

  const isSelectedEdited = !!preview.editedOutcomes.find(o => o.id === selectedOutcomeId);
  const effectiveSelectedOutcome = selectedOutcome as PlanPreviewOutcome | PlanPreviewEditedOutcome | null;

  return (
    <div className="flex flex-1 flex-col max-w-7xl mx-auto w-full px-4 md:px-6 py-6 h-full overflow-hidden">
      {/* Header */}
      <div className="flex flex-none items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Preview Schedule</h2>
            <p className="text-sm text-muted-foreground">
              Adjust dates if needed before committing.
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 grid md:grid-cols-[1fr_400px] gap-6 min-h-0">
        {/* LEFT COLUMN: Schedule List */}
        <div className="flex flex-col gap-6 overflow-y-auto min-h-0 pr-2">

          {/* Warnings/Info */}
          {preview.outcomesToReflow.length > 0 && (
            <div className="border border-amber-500/30 bg-amber-500/10 p-3">
              <p className="text-xs font-medium text-amber-500 mb-2">
                {preview.outcomesToReflow.length} existing item(s) will be moved:
              </p>
              <ul className="space-y-1">
                {preview.outcomesToReflow.map((r) => (
                  <li key={r.id} className="text-xs text-muted-foreground flex items-center gap-1">
                    <span className="truncate">{r.title}</span>
                    <ArrowRight className="h-3 w-3 shrink-0" />
                    <span>{(() => {
                      const d = new Date(r.newDate + 'T00:00:00');
                      return isValid(d) ? format(d, 'EEE, MMM d') : 'Invalid date';
                    })()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Schedule Loop */}
          {sortedDates.map((date) => {
            const outcomes = outcomesByDate[date] || [];
            const edited = editedByDate[date] || [];
            const load = dayLoads[date] || { used: 0, effective: 100 };
            const isOverloaded = load.used > load.effective;
            const utilization = load.effective > 0 ? Math.round((load.used / load.effective) * 100) : 0;

            return (
              <div key={date} className="space-y-2">
                <div className="flex items-center gap-2 border-b border-border/50 pb-1">
                  <h3 className="text-sm font-semibold">
                    {(() => {
                      const d = new Date(date + 'T00:00:00');
                      return isValid(d) ? format(d, 'EEEE, MMM d') : 'Invalid date';
                    })()}
                  </h3>
                  <span className={cn(
                    "text-xs px-1.5 py-0.5 font-mono border",
                    isOverloaded
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : "border-border/50 bg-secondary/30 text-muted-foreground"
                  )}>
                    {load.used}/{load.effective}%
                  </span>
                </div>

                <div className="space-y-1">
                  {edited.map(edit => (
                    <div
                      key={edit.id}
                      onClick={() => handleOutcomeClick(edit.id)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between rounded-none border p-3 text-left transition-[background-color,border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none",
                        selectedOutcomeId === edit.id
                          ? "bg-secondary border-primary/20 shadow-sm"
                          : "bg-card border-border/50 hover:bg-secondary/50"
                      )}
                    >
                      <div className="flex-1 min-w-0 mr-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm truncate">{edit.title}</span>
                          <span className="text-[10px] bg-primary/10 text-primary px-1 uppercase">Moved</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {edit.currentDate} → {edit.proposedDate}
                        </div>
                      </div>
                      <div className={cn("w-1 h-8 bg-primary/20", selectedOutcomeId === edit.id ? "opacity-100" : "opacity-0")} />
                    </div>
                  ))}

                  {outcomes.map(outcome => (
                    <div
                      key={outcome.id}
                      onClick={() => handleOutcomeClick(outcome.id)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between rounded-none border p-3 text-left transition-[background-color,border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none",
                        selectedOutcomeId === outcome.id
                          ? "bg-secondary border-primary/20 shadow-sm"
                          : "bg-card border-border/50 hover:bg-secondary/50"
                      )}
                    >
                      <div className="flex-1 min-w-0 mr-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm truncate">{outcome.title}</span>
                          <span className="text-[10px] bg-secondary text-muted-foreground px-1 uppercase tracking-wider">New</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                          <span>
                            {normalizeOutcomeSize(outcome.size)}
                          </span>
                          <span>·</span>
                          <span className="truncate">{outcome.bucket}</span>
                        </div>
                      </div>
                      <div className={cn("w-1 h-8 bg-primary/20", selectedOutcomeId === outcome.id ? "opacity-100" : "opacity-0")} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* RIGHT COLUMN: Desktop Editor */}
        <div className="hidden md:flex flex-col min-h-0">
          <div className="sticky top-0 border border-border bg-card/50 p-6 shadow-sm">
            <PlanPreviewEditor
              selectedOutcome={effectiveSelectedOutcome}
              isEdited={isSelectedEdited}
              onUpdateOutcomeDate={onUpdateOutcomeDate}
              onUpdateEditedOutcomeDate={onUpdateEditedOutcomeDate}
            />
          </div>
        </div>
      </div>

      {/* MOBILE SHEET: Editor */}
      <Sheet open={isMobileEditorOpen} onOpenChange={setIsMobileEditorOpen}>
        <SheetContent side="bottom" className="h-auto max-h-[90vh] p-6 focus-visible:outline-none overflow-y-auto">
          <SheetHeader className="mb-4">
            <SheetTitle className="text-left">Details</SheetTitle>
          </SheetHeader>
          <PlanPreviewEditor
            selectedOutcome={effectiveSelectedOutcome}
            isEdited={isSelectedEdited}
            onUpdateOutcomeDate={onUpdateOutcomeDate}
            onUpdateEditedOutcomeDate={onUpdateEditedOutcomeDate}
          />
        </SheetContent>
      </Sheet>

      {/* Action buttons */}
      <div className="flex-none mt-6 pt-4 border-t border-border flex gap-4">
        <Button
          variant="secondary"
          className="flex-1 h-12"
          onClick={onBack}
          disabled={isCommitting}
        >
          Back to Review
        </Button>
        <Button
          className="flex-1 h-12"
          onClick={onCommit}
          disabled={isCommitting || (preview.outcomes.length === 0 && preview.editedOutcomes.length === 0 && draftConstraints.length === 0)}
        >
          {isCommitting ? 'Committing...' : `Commit ${preview.outcomes.length + preview.editedOutcomes.length + draftConstraints.length} Items`}
        </Button>
      </div>
    </div>
  );
}
