import { useState, useRef, useEffect, useCallback } from 'react';
import { Outcome, ABANDON_REASONS, AbandonReason, SIZE_CAPACITY, OutcomeSize, ConstraintMarker } from '@/types';
import { useUpdateOutcome, useOutcomes } from '@/hooks/useOutcomes';
import { useBuckets } from '@/hooks/useBuckets';
import { useCreateChecklistItem, useUpdateChecklistItem, useDeleteChecklistItem } from '@/hooks/useChecklistItems';
import { useConstraintMarkers } from '@/hooks/useConstraintMarkers';
import { rescheduleWithRules, normalizeDedupeKey } from '@/lib/outcomeRules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { X, Check, Plus, ArrowLeft, Pencil, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, addDays, parseISO } from 'date-fns';
import { toast } from '@/hooks/use-toast';
import { RescheduleDialog } from './RescheduleDialog';
import { calculateDaySlot, canScheduleOnDay, findEarliestAvailableDate } from '@/lib/scheduling';
import { playExecuteSound } from '@/lib/executeSound';
import { OutcomeTags } from '@/components/OutcomeTags';

const SIZE_LABELS: Record<string, string> = {
  S: 'Small (5-30 min)',
  M: 'Medium (30-90 min)',
  L: 'Large (2-4 hours)',
};

interface OutcomeDetailProps {
  outcome: Outcome;
  onClose: () => void;
}

export function OutcomeDetail({ outcome, onClose }: OutcomeDetailProps) {
  const [newItemTitle, setNewItemTitle] = useState('');
  const [abandonReason, setAbandonReason] = useState<AbandonReason | 'Other' | ''>('');
  const [showAbandonDialog, setShowAbandonDialog] = useState(false);
  const [customAbandonReason, setCustomAbandonReason] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Track which step is currently animating (two-phase execution) - ONLY for animation class
  const [executingStepId, setExecutingStepId] = useState<string | null>(null);

  // Local UI override state for checklist items - prevents flicker during mutations
  // This is the source of truth for visual status until props catch up
  const [uiStatusById, setUiStatusById] = useState<Record<string, 'todo' | 'executed' | 'abandoned'>>({});

  // Ref-based guard to dedupe toggles (sync, not state-based)
  const inFlightStepIdsRef = useRef<Set<string>>(new Set());

  // Clear UI overrides only when props have caught up
  useEffect(() => {
    if (!outcome.checklist_items) return;

    setUiStatusById(prev => {
      const next = { ...prev };
      let changed = false;

      for (const item of outcome.checklist_items!) {
        if (next[item.id] !== undefined && item.status === next[item.id]) {
          delete next[item.id];
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [outcome.checklist_items]);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(outcome.title);
  const [editBucket, setEditBucket] = useState(outcome.bucket);
  const [editSize, setEditSize] = useState<OutcomeSize>(outcome.size as OutcomeSize);
  const [editNotes, setEditNotes] = useState(outcome.notes || '');
  const [editIsDaily, setEditIsDaily] = useState(outcome.is_daily);
  const [editDedupeKey, setEditDedupeKey] = useState(outcome.dedupe_key || '');
  const [editDependencyIds, setEditDependencyIds] = useState<string[]>(outcome.dependency_ids || []);
  const [editRecurrenceWeekdays, setEditRecurrenceWeekdays] = useState<number[]>(outcome.recurrence_weekdays || []);
  const [showReschedule, setShowReschedule] = useState(false);

  // Execution step editing
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemTitle, setEditingItemTitle] = useState('');

  const updateOutcome = useUpdateOutcome();
  const createChecklistItem = useCreateChecklistItem();
  const updateChecklistItem = useUpdateChecklistItem();
  const deleteChecklistItem = useDeleteChecklistItem();

  const { data: allOutcomes = [] } = useOutcomes();
  const { data: constraintMarkers = [] } = useConstraintMarkers();
  const { data: buckets = [] } = useBuckets();
  const hasDependents = allOutcomes.some((item) => item.dependency_ids?.includes(outcome.id));
  const isSequential = (outcome.dependency_ids?.length ?? 0) > 0 || hasDependents;

  // Play execution sound using the imported audio file
  const playExecutionSound = () => {
    playExecuteSound();
  };

  const handleExecute = () => {
    // Already executing - prevent double-clicks
    if (isExecuting) return;

    // PHASE 1: EXECUTION FEEDBACK (UI-OWNED)
    // Play sound IMMEDIATELY on click (same tick)
    playExecutionSound();

    // Lock card and start animation immediately
    setIsExecuting(true);

    // PHASE 2: COMMIT (DATA-OWNED)
    // Wait for animation to complete before state mutation
    setTimeout(() => {
      updateOutcome.mutate(
        {
          id: outcome.id,
          status: 'executed',
          executed_at: new Date().toISOString(),
        },
        {
          onSuccess: () => {
            // Show undo toast with 8-second window
            toast({
              title: 'Executed.',
              description: outcome.title,
              action: (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleUndoExecute()}
                  className="h-10 gap-1"
                >
                  <Undo2 className="h-3 w-3" />
                  Undo
                </Button>
              ),
              duration: 8000,
            });
            // Only close after mutation succeeds - component stayed mounted during animation
            onClose();
          },
          onError: () => {
            setIsExecuting(false);
          },
        }
      );
    }, 650); // Slightly longer than animation (600ms) to ensure it completes
  };

  const handleUndoExecute = () => {
    updateOutcome.mutate(
      {
        id: outcome.id,
        status: 'active',
        executed_at: null,
      },
      {
        onSuccess: () => {
          toast({ title: 'Outcome restored.' });
        },
      }
    );
  };


  const executeAbandon = (reason: string) => {
    updateOutcome.mutate(
      { id: outcome.id, status: 'abandoned', kill_reason: reason },
      {
        onSuccess: () => {
          toast({ title: 'Abandoned.' });
          onClose();
        },
      }
    );
  };

  const handleAbandon = () => {
    const finalReason = abandonReason === 'Other' ? customAbandonReason.trim() : abandonReason;

    if (!finalReason) {
      toast({ title: 'Reason required.', variant: 'destructive' });
      return;
    }

    executeAbandon(finalReason);
  };

  const handleAddItem = () => {
    if (!newItemTitle.trim()) return;
    if ((outcome.checklist_items?.length ?? 0) >= 9) {
      toast({ title: 'Maximum 9 steps', variant: 'destructive' });
      return;
    }
    createChecklistItem.mutate(
      { outcome_id: outcome.id, title: newItemTitle.trim(), status: 'todo' },
      {
        onSuccess: () => {
          setNewItemTitle('');

          // Retroactive sync: Add to future instances of this daily outcome
          if (outcome.is_daily) {
            const dedupeKey = outcome.dedupe_key || normalizeDedupeKey(outcome.title);

            // Find related outcomes in local cache (heuristic)
            const futureDailies = allOutcomes.filter(o =>
              o.is_daily &&
              o.status === 'active' &&
              o.date > outcome.date &&
              (o.dedupe_key === dedupeKey || normalizeDedupeKey(o.title) === dedupeKey)
            );

            // Fire and forget mutations for future instances to keep UI snappy
            futureDailies.forEach(o => {
              // Avoid duplicates (checking title client-side, DB might allow duplicates)
              const hasItem = o.checklist_items?.some(i => i.title === newItemTitle.trim());
              if (!hasItem) {
                createChecklistItem.mutate({
                  outcome_id: o.id,
                  title: newItemTitle.trim(),
                  status: 'todo'
                });
              }
            });

            if (futureDailies.length > 0) {
              toast({ title: `Added to today + ${futureDailies.length} future day(s)` });
            }
          }
        },
      }
    );
  };

  // Two-phase step execution with local UI override to prevent flicker
  const toggleItemStatus = (itemId: string, currentStatus: string) => {
    // Sync guard: if already in-flight for this item, ignore
    if (inFlightStepIdsRef.current.has(itemId)) return;
    // If already animating this step, ignore
    if (executingStepId === itemId) return;

    // Mark as in-flight immediately (sync)
    inFlightStepIdsRef.current.add(itemId);

    const newStatus = currentStatus === 'executed' ? 'todo' : 'executed';

    // Set UI override immediately to prevent flicker - this is now the visual source of truth
    setUiStatusById(prev => ({ ...prev, [itemId]: newStatus }));

    const clearInFlight = () => {
      inFlightStepIdsRef.current.delete(itemId);
    };

    if (newStatus === 'executed') {
      // PHASE 1: UI FEEDBACK - Start animation immediately
      setExecutingStepId(itemId);

      // PHASE 2: COMMIT - After animation completes (~250ms)
      setTimeout(() => {
        updateChecklistItem.mutate(
          { id: itemId, status: newStatus, outcome_id: outcome.id },
          {
            onSuccess: () => {
              // Clear animation state - UI override stays until props catch up via useEffect
              setExecutingStepId(null);
              clearInFlight();

              // Check if this was the last step - auto-execute the outcome
              const remainingTodo = outcome.checklist_items?.filter(
                i => i.id !== itemId && i.status === 'todo'
              );
              if (remainingTodo?.length === 0) {
                // All steps executed - trigger outcome execution after brief delay
                setTimeout(() => {
                  handleExecute();
                }, 150);
              }
            },
            onError: () => {
              // Clear animation state
              setExecutingStepId(null);
              clearInFlight();
              // Revert UI override on error
              setUiStatusById(prev => {
                const next = { ...prev };
                delete next[itemId];
                return next;
              });
            },
          }
        );
      }, 250);
    } else {
      // Un-executing - apply UI override immediately, then mutate
      updateChecklistItem.mutate(
        { id: itemId, status: newStatus, outcome_id: outcome.id },
        {
          onSuccess: () => {
            clearInFlight();
          },
          onError: () => {
            clearInFlight();
            // Revert UI override on error
            setUiStatusById(prev => {
              const next = { ...prev };
              delete next[itemId];
              return next;
            });
          },
        }
      );
    }
  };

  const abandonItem = (itemId: string) => {
    updateChecklistItem.mutate({ id: itemId, status: 'abandoned', outcome_id: outcome.id });
  };

  const restoreItem = (itemId: string) => {
    updateChecklistItem.mutate({ id: itemId, status: 'todo', outcome_id: outcome.id });
  };

  const startEditingItem = (itemId: string, currentTitle: string) => {
    setEditingItemId(itemId);
    setEditingItemTitle(currentTitle);
  };

  const saveEditingItem = () => {
    if (!editingItemId || !editingItemTitle.trim()) return;
    updateChecklistItem.mutate(
      { id: editingItemId, title: editingItemTitle.trim(), outcome_id: outcome.id },
      {
        onSuccess: () => {
          setEditingItemId(null);
          setEditingItemTitle('');
        },
      }
    );
  };

  const cancelEditingItem = () => {
    setEditingItemId(null);
    setEditingItemTitle('');
  };

  // Edit mode handlers
  const startEditing = () => {
    setEditTitle(outcome.title);
    setEditBucket(outcome.bucket);
    setEditSize(outcome.size as OutcomeSize);
    setEditNotes(outcome.notes || '');
    setEditIsDaily(outcome.is_daily);
    setEditDedupeKey(outcome.dedupe_key || '');
    setEditDependencyIds(outcome.dependency_ids || []);
    setEditRecurrenceWeekdays(outcome.recurrence_weekdays || []);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
  };

  const handleSaveEdit = (force: boolean = false) => {
    const hasChanges =
      editTitle !== outcome.title ||
      editBucket !== outcome.bucket ||
      editSize !== outcome.size ||
      editNotes !== (outcome.notes || '') ||
      editIsDaily !== outcome.is_daily ||
      editDedupeKey !== (outcome.dedupe_key || '') ||
      JSON.stringify(editDependencyIds) !== JSON.stringify(outcome.dependency_ids || []) ||
      JSON.stringify(editRecurrenceWeekdays) !== JSON.stringify(outcome.recurrence_weekdays || []);

    if (!hasChanges) {
      setIsEditing(false);
      return;
    }

    // Check capacity if size changed
    if (editSize !== outcome.size && !force) {
      const outcomesWithoutCurrent = allOutcomes.filter((o) => o.id !== outcome.id);
      const slot = calculateDaySlot(outcome.date, outcomesWithoutCurrent, constraintMarkers);
      const { allowed, reason } = canScheduleOnDay(slot, editSize);

      if (!allowed) {
        toast({
          title: 'Capacity Warning',
          description: `New size doesn't fit: ${reason}.`,
          variant: 'destructive',
          action: (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSaveEdit(true)}
              className="bg-destructive/10 hover:bg-destructive/20 text-destructive border-destructive/20"
            >
              Save Anyway
            </Button>
          ),
          duration: 5000,
        });
        return;
      }
    }

    updateOutcome.mutate(
      {
        id: outcome.id,
        title: editTitle.trim(),
        bucket: editBucket,
        size: editSize,
        notes: editNotes.trim() || null,
        is_daily: editIsDaily,
        dedupe_key: editIsDaily
          ? (editDedupeKey.trim() || normalizeDedupeKey(editTitle))
          : null,
        dependency_ids: editDependencyIds,
        recurrence_weekdays: editIsDaily ? editRecurrenceWeekdays : null,
      },
      {
        onSuccess: () => {
          toast({ title: 'Changes saved' });
          setIsEditing(false);
        },
      }
    );
  };

  const handleReschedule = async (newDate: string) => {
    try {
      const updates = rescheduleWithRules({
        movedOutcomes: [{ id: outcome.id, newDate }],
        allOutcomes,
        constraintMarkers,
      });

      if (updates.length === 0) {
        toast({ title: 'Rescheduled.' });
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
        toast({ title: 'Rescheduled.' });
      }
    } catch (error) {
      console.error('Reschedule error:', error);
      toast({
        title: 'Failed to reschedule',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    }
  };

  return (
    <div
      ref={cardRef}
      className={cn(
        "fixed inset-0 z-50 flex flex-col bg-background transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none",
        isExecuting && "animate-execute-out"
      )}
    >
      {/* Slice line overlay */}
      {isExecuting && (
        <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
          <div className="animate-slice-line absolute h-[2px] w-[200%] bg-gradient-to-r from-transparent via-foreground/40 to-transparent -rotate-45 -translate-x-full" />
        </div>
      )}

      <header className="flex items-center gap-3 border-b border-border px-3 py-3 md:px-6">
        <div className="mx-auto w-full max-w-2xl flex items-center gap-3">
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-foreground motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50"
            disabled={isExecuting}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="font-semibold text-base"
                  placeholder="Outcome title..."
                />
                <OutcomeTags
                  isDaily={outcome.is_daily}
                  isSequential={isSequential}
                  className="mt-1"
                />
              </>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-semibold text-base truncate">{outcome.title}</h1>
                <OutcomeTags isDaily={outcome.is_daily} isSequential={isSequential} />
              </div>
            )}
            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <span>{format(new Date(outcome.date + 'T00:00:00'), 'EEEE, MMM d')}</span>
              <span>·</span>
              <span>{outcome.bucket}</span>
              <span>·</span>
              <span className="rounded bg-secondary/50 px-1.5 py-0.5">
                {outcome.size} ({SIZE_CAPACITY[outcome.size]}%)
              </span>
            </div>
          </div>
          {outcome.status === 'active' && !isEditing && (
            <Button variant="ghost" size="icon" onClick={startEditing}>
              <Pencil className="h-4 w-4" />
            </Button>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-auto p-3 md:p-6 pb-24 md:pb-6">
        <div className="mx-auto w-full max-w-2xl">
          {/* Edit Mode Fields */}
          {isEditing && (
            <div className="mb-6 space-y-4 border border-border rounded-md p-4 bg-card">
              <div>
                <label className="text-xs font-medium uppercase text-muted-foreground mb-1 block">
                  Date
                </label>
                <Button
                  variant="outline"
                  className="w-full justify-start h-11"
                  onClick={() => setShowReschedule(true)}
                >
                  {format(new Date(outcome.date + 'T00:00:00'), 'EEEE, MMM d, yyyy')}
                </Button>
                {/* Reschedule Dialog with Next Available */}
                <RescheduleDialog
                  open={showReschedule}
                  onOpenChange={setShowReschedule}
                  onConfirm={handleReschedule}
                  outcome={{
                    title: outcome.title,
                    size: outcome.size as OutcomeSize,
                    currentDate: outcome.date,
                    id: outcome.id
                  }}
                  allOutcomes={allOutcomes}
                  constraintMarkers={constraintMarkers}
                />
              </div>

              <div>
                <label className="text-xs font-medium uppercase text-muted-foreground mb-1 block">
                  Bucket
                </label>
                <Select value={editBucket} onValueChange={setEditBucket}>
                  <SelectTrigger className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {/* Show current bucket if it's not in the list (orphaned/missing) */}
                    {!buckets.some(b => b.name === editBucket) && editBucket && (
                      <SelectItem key={editBucket} value={editBucket}>
                        {editBucket} (missing bucket)
                      </SelectItem>
                    )}
                    {buckets.map((bucket) => (
                      <SelectItem key={bucket.id} value={bucket.name}>
                        {bucket.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-medium uppercase text-muted-foreground mb-1 block">
                  Size
                </label>
                <Select value={editSize} onValueChange={(v) => setEditSize(v as OutcomeSize)}>
                  <SelectTrigger className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(['S', 'M', 'L'] as OutcomeSize[]).map((size) => (
                      <SelectItem key={size} value={size}>
                        {size} — {SIZE_LABELS[size]} ({SIZE_CAPACITY[size]}%)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-medium uppercase text-muted-foreground mb-1 block">
                  Notes
                </label>
                <Textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Add notes..."
                  className="min-h-[100px]"
                />
              </div>

              {/* Daily + Dependencies section */}
              <div className="border-t border-border pt-4 mt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium uppercase text-muted-foreground">
                    Daily Outcome
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditIsDaily(!editIsDaily)}
                    className={cn(
                      'relative h-6 w-11 rounded-full transition-[background-color,box-shadow] duration-150 ease-out after:absolute after:left-1/2 after:top-1/2 after:h-10 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 motion-reduce:transition-none',
                      editIsDaily ? 'bg-primary' : 'bg-secondary'
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-1 h-4 w-4 rounded-full bg-background transition-transform duration-150 ease-out motion-reduce:transition-none',
                        editIsDaily ? 'translate-x-6' : 'translate-x-1'
                      )}
                    />
                  </button>
                </div>

                {editIsDaily && (
                  <>
                    <div>
                      <label className="text-xs font-medium uppercase text-muted-foreground mb-1 block">
                        Dedupe Key
                      </label>
                      <Input
                        value={editDedupeKey}
                        onChange={(e) => setEditDedupeKey(e.target.value)}
                        placeholder="e.g. daily_x_post (optional)"
                        className="h-10"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium uppercase text-muted-foreground mb-1 block">
                        Recurrence Days
                      </label>
                      <div className="flex flex-wrap gap-1">
                        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, idx) => {
                          const isSelected = editRecurrenceWeekdays.includes(idx);
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  setEditRecurrenceWeekdays(prev => prev.filter(d => d !== idx));
                                } else {
                                  setEditRecurrenceWeekdays(prev => [...prev, idx].sort((a, b) => a - b));
                                }
                              }}
                              className={cn(
                                "h-10 w-10 rounded border text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none",
                                isSelected
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-background text-muted-foreground border-border hover:bg-secondary"
                              )}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {editRecurrenceWeekdays.length === 0 ? "Daily (all days)" : "Specific days only"}
                      </p>
                    </div>
                  </>
                )}

                <div>
                  <label className="text-xs font-medium uppercase text-muted-foreground mb-1 block">
                    Dependencies
                  </label>
                  <Select
                    value=""
                    onValueChange={(id) => {
                      if (id && !editDependencyIds.includes(id)) {
                        setEditDependencyIds([...editDependencyIds, id]);
                      }
                    }}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue placeholder="Add dependency..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allOutcomes
                        .filter(o =>
                          o.id !== outcome.id &&
                          o.status === 'active' &&
                          !editDependencyIds.includes(o.id)
                        )
                        .slice(0, 20)
                        .map((o) => (
                          <SelectItem key={o.id} value={o.id}>
                            {o.title}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>

                  {editDependencyIds.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {editDependencyIds.map((depId) => {
                        const dep = allOutcomes.find(o => o.id === depId);
                        return (
                          <div key={depId} className="flex items-center gap-2 text-sm">
                            <button
                              type="button"
                              onClick={() => setEditDependencyIds(editDependencyIds.filter(id => id !== depId))}
                              className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-destructive motion-reduce:transition-none"
                            >
                              <X className="h-3 w-3" />
                            </button>
                            <span className="truncate text-muted-foreground">
                              {dep?.title || 'Unknown outcome'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Notes Display (non-edit mode) */}
          {!isEditing && outcome.notes && (
            <div className="mb-6">
              <h3 className="mb-2 text-xs font-medium uppercase text-muted-foreground">Notes</h3>
              <p className="text-sm text-foreground">{outcome.notes}</p>
            </div>
          )}

          {/* Execution Steps - Single list, styled in-place */}
          <div className="mb-6">
            <h3 className="mb-3 text-xs font-medium uppercase text-muted-foreground">
              Execution Steps ({outcome.checklist_items?.length ?? 0}/9)
            </h3>

            <div className="space-y-2">
              {outcome.checklist_items?.map((item) => {
                const isAnimatingExecution = executingStepId === item.id;
                // Use local UI override first, then fall back to prop status
                const effectiveStatus = uiStatusById[item.id] ?? item.status;
                // isExecuted is based ONLY on effectiveStatus, NOT executingStepId
                const isExecuted = effectiveStatus === 'executed';

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center gap-3 border border-border/50 bg-card p-3 min-h-[48px]',
                      'transition-[background-color,border-color,opacity] duration-150 ease-out motion-reduce:transition-none',
                      effectiveStatus === 'abandoned' && 'opacity-40',
                      // Two-phase animation: Phase 1 (confirming) then Phase 2 (settling)
                      isAnimatingExecution && 'pointer-events-none'
                    )}
                  >
                    {editingItemId === item.id ? (
                      <>
                        <Input
                          value={editingItemTitle}
                          onChange={(e) => setEditingItemTitle(e.target.value)}
                          className="flex-1 h-10"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEditingItem();
                            if (e.key === 'Escape') cancelEditingItem();
                          }}
                        />
                        <Button size="icon" variant="ghost" onClick={saveEditingItem}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={cancelEditingItem}>
                          <X className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => toggleItemStatus(item.id, effectiveStatus)}
                          disabled={isAnimatingExecution}
                          className={cn(
                            'flex h-10 w-10 shrink-0 items-center justify-center border transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none',
                            isExecuted
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border'
                          )}
                        >
                          {isExecuted && <Check className="h-4 w-4" />}
                        </button>
                        <span
                          className={cn(
                            'checklist-title flex-1 cursor-pointer text-sm transition-[color,text-decoration-color] duration-150 hover:text-primary motion-reduce:transition-none',
                            isExecuted && 'checklist-title--executed text-muted-foreground',
                            effectiveStatus === 'abandoned' && 'line-through'
                          )}
                          onClick={() => !isAnimatingExecution && startEditingItem(item.id, item.title)}
                        >
                          <span className="checklist-title-text">{item.title}</span>
                        </span>
                        {effectiveStatus === 'abandoned' ? (
                          <button
                            onClick={() => restoreItem(item.id)}
                            className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-foreground motion-reduce:transition-none"
                            title="Restore step"
                          >
                            <Undo2 className="h-5 w-5 md:h-4 md:w-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => abandonItem(item.id)}
                            disabled={isAnimatingExecution}
                            className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-destructive motion-reduce:transition-none disabled:opacity-50"
                            title="Abandon step"
                          >
                            <X className="h-5 w-5 md:h-4 md:w-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {(outcome.checklist_items?.length ?? 0) < 9 && (
                <div className="flex gap-2">
                  <Input
                    value={newItemTitle}
                    onChange={(e) => setNewItemTitle(e.target.value)}
                    placeholder="Add step..."
                    className="flex-1 h-11 text-base md:h-10 md:text-sm"
                    onKeyDown={(e) => e.key === 'Enter' && handleAddItem()}
                  />
                  <Button size="icon" variant="secondary" onClick={handleAddItem} className="h-11 w-11 md:h-10 md:w-10">
                    <Plus className="h-5 w-5 md:h-4 md:w-4" />
                  </Button>
                </div>
              )}
            </div>
          </div>

          {showAbandonDialog && (
            <div className="mb-6 border border-destructive/30 bg-destructive/5 p-4 rounded-md">
              <h3 className="mb-2 text-sm font-medium">Abandon execution?</h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Abandoned outcomes are not executed.
              </p>
              <Select value={abandonReason} onValueChange={(v) => setAbandonReason(v as AbandonReason)}>
                <SelectTrigger className="h-11 text-base md:h-10 md:text-sm">
                  <SelectValue placeholder="Select reason..." />
                </SelectTrigger>
                <SelectContent>
                  {ABANDON_REASONS.map((reason) => (
                    <SelectItem key={reason} value={reason}>
                      {reason}
                    </SelectItem>
                  ))}
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
              {abandonReason === 'Other' && (
                <Input
                  value={customAbandonReason}
                  onChange={(e) => setCustomAbandonReason(e.target.value)}
                  placeholder="Why specifically?"
                  className="mt-2 h-10"
                  autoFocus
                />
              )}
              <div className="mt-3 flex gap-2">
                <Button variant="destructive" onClick={handleAbandon} disabled={!abandonReason} className="h-11 md:h-10">
                  Abandon
                </Button>
                <Button variant="ghost" onClick={() => setShowAbandonDialog(false)} className="h-11 md:h-10">
                  Back
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="fixed bottom-0 left-0 right-0 flex gap-3 border-t border-border bg-background p-3 md:p-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:relative md:pb-4">
        <div className="mx-auto w-full max-w-2xl flex gap-3">
          {isEditing ? (
            <>
              <Button
                className="flex-1 h-12 md:h-10"
                variant="secondary"
                onClick={cancelEditing}
              >
                Cancel
              </Button>
              <Button className="flex-1 h-12 md:h-10" onClick={() => handleSaveEdit(false)}>
                <Check className="mr-2 h-4 w-4" />
                Save Changes
              </Button>
            </>
          ) : outcome.status === 'active' ? (
            <>
              <Button
                className="flex-1 h-12 md:h-10"
                variant="secondary"
                onClick={() => setShowAbandonDialog(true)}
                disabled={isExecuting}
              >
                ABANDON
              </Button>
              <Button
                className="flex-1 h-12 md:h-10 font-semibold"
                onClick={handleExecute}
                disabled={isExecuting}
              >
                EXECUTE
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={onClose} className="flex-1 h-12 md:h-10">
              Close
            </Button>
          )}
        </div>
      </footer>

      <RescheduleDialog
        open={showReschedule}
        onOpenChange={setShowReschedule}
        outcome={{
          title: outcome.title,
          size: editSize,
          currentDate: outcome.date,
          id: outcome.id,
        }}
        allOutcomes={allOutcomes}
        constraintMarkers={constraintMarkers}
        onConfirm={handleReschedule}
      />
    </div>
  );
}
