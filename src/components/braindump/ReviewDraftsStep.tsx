import { useMemo, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ProposedConstraintCard } from '@/components/ProposedConstraintCard';
import { DraftOutcome, DraftConstraint, DraftScheduleEdit } from '@/stores/brainDumpSessionStore';
import { ProposedScheduleEditCard } from '@/components/braindump/ProposedScheduleEditCard';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { OutcomeTags } from '@/components/OutcomeTags';
import { OutcomeSize, SIZE_CAPACITY, normalizeOutcomeSize } from '@/types';
import { cn } from '@/lib/utils';
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ReviewDraftsEditor } from './ReviewDraftsEditor';

interface ReviewDraftsStepProps {
  outcomes: DraftOutcome[];
  constraints: DraftConstraint[];
  scheduleEdits: DraftScheduleEdit[];
  onUpdateOutcome: (id: string, updates: Partial<DraftOutcome>) => void;
  onUpdateConstraint: (id: string, updates: Partial<DraftConstraint>) => void;
  onUpdateScheduleEdit: (id: string, updates: Partial<DraftScheduleEdit>) => void;
  onToggleConstraint: (id: string) => void;
  onToggleScheduleEdit: (id: string) => void;
  onDeleteConstraint: (id: string) => void;
  onDiscard: () => void;
  onProceed: () => void;
}

export function ReviewDraftsStep({
  outcomes,
  constraints,
  scheduleEdits,
  onUpdateOutcome,
  onUpdateConstraint,
  onUpdateScheduleEdit,
  onToggleConstraint,
  onToggleScheduleEdit,
  onDeleteConstraint,
  onDiscard,
  onProceed,
}: ReviewDraftsStepProps) {
  const visibleConstraints = constraints.filter(c => c.status !== 'deleted');
  const visibleEdits = scheduleEdits;
  const isMobile = useIsMobile();

  const acceptedOutcomeCount = outcomes.filter(o => o.status === 'accepted').length;
  const acceptedConstraintCount = visibleConstraints.filter(c => c.status === 'accepted').length;
  const acceptedEditCount = visibleEdits.filter(e => e.status === 'accepted').length;
  const pendingCount = acceptedOutcomeCount + acceptedConstraintCount + acceptedEditCount;

  const [expandedOutcomeId, setExpandedOutcomeId] = useState<string | null>(null);

  useEffect(() => {
    if (expandedOutcomeId && !outcomes.some((o) => o.id === expandedOutcomeId)) {
      setExpandedOutcomeId(null);
    }
  }, [expandedOutcomeId, outcomes]);

  const hasInvalidOutcomes = useMemo(() => {
    return outcomes.some(o => o.status === 'accepted' && !o.title.trim());
  }, [outcomes]);

  const dependentsById = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const outcome of outcomes) {
      for (const depId of outcome.dependency_ids || []) {
        if (!map.has(depId)) map.set(depId, []);
        map.get(depId)!.push(outcome.id);
      }
    }
    return map;
  }, [outcomes]);

  const hasDependents = (id: string) => (dependentsById.get(id) ?? []).length > 0;

  const getChainPreview = (startId: string) => {
    const visited = new Set<string>();
    const chain: DraftOutcome[] = [];
    const getById = (id: string) => outcomes.find(o => o.id === id) ?? null;

    const canExtend = (id: string) => {
      const outcome = getById(id);
      if (!outcome) return false;
      const deps = outcome.dependency_ids || [];
      const dependents = dependentsById.get(id) ?? [];
      return deps.length <= 1 && dependents.length <= 1;
    };

    let current = getById(startId);
    if (!current || !canExtend(startId)) return null;

    while (current && (current.dependency_ids?.length ?? 0) === 1) {
      const parentId = current.dependency_ids![0];
      if (visited.has(parentId) || !canExtend(parentId)) break;
      const parent = getById(parentId);
      if (!parent) break;
      visited.add(parentId);
      current = parent;
    }

    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      chain.push(current);
      const children = dependentsById.get(current.id) ?? [];
      if (children.length !== 1) break;
      const childId = children[0];
      if (visited.has(childId) || !canExtend(childId)) break;
      current = getById(childId);
    }

    if (chain.length <= 1) return null;
    return chain.map(item => item.title || 'Untitled').join(' → ');
  };

  const handleSetAllOutcomes = (status: DraftOutcome['status']) => {
    for (const outcome of outcomes) {
      onUpdateOutcome(outcome.id, { status });
    }
  };

  const updateChecklistItem = (outcome: DraftOutcome, index: number, value: string) => {
    const checklist = [...(outcome.checklist ?? [])];
    checklist[index] = value;
    onUpdateOutcome(outcome.id, { checklist });
  };

  const moveChecklistItem = (outcome: DraftOutcome, index: number, direction: -1 | 1) => {
    const checklist = [...(outcome.checklist ?? [])];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= checklist.length) return;
    [checklist[index], checklist[targetIndex]] = [checklist[targetIndex], checklist[index]];
    onUpdateOutcome(outcome.id, { checklist });
  };

  const addChecklistItem = (outcome: DraftOutcome) => {
    const checklist = [...(outcome.checklist ?? []), ''];
    onUpdateOutcome(outcome.id, { checklist });
  };

  const removeChecklistItem = (outcome: DraftOutcome, index: number) => {
    const checklist = (outcome.checklist ?? []).filter((_, i) => i !== index);
    onUpdateOutcome(outcome.id, { checklist });
  };

  const isInvalidDependency = (currentOutcome: DraftOutcome, candidateId: string) => {
    if (candidateId === currentOutcome.id) return true;
    const stack = [candidateId];
    const visited = new Set<string>();
    while (stack.length > 0) {
      const currentId = stack.pop()!;
      if (visited.has(currentId)) continue;
      visited.add(currentId);
      if (currentId === currentOutcome.id) return true;
      const deps = outcomes.find(o => o.id === currentId)?.dependency_ids ?? [];
      deps.forEach(dep => stack.push(dep));
    }
    return false;
  };

  // State for master-detail selection
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<string | null>(null);
  const [isMobileEditorOpen, setIsMobileEditorOpen] = useState(false);

  // Auto-select first outcome if none selected and outcomes exist (Desktop only)
  useEffect(() => {
    if (!isMobile && !selectedOutcomeId && outcomes.length > 0) {
      setSelectedOutcomeId(outcomes[0].id);
    }
  }, [outcomes.length, selectedOutcomeId, isMobile]);

  const selectedOutcome = outcomes.find(o => o.id === selectedOutcomeId) ?? null; // undefined -> null for Editor component

  const handleOutcomeClick = (id: string) => {
    setSelectedOutcomeId(id);
    if (isMobile) {
      setIsMobileEditorOpen(true);
    }
  };

  return (
    <div className="flex flex-1 flex-col max-w-7xl mx-auto w-full px-4 md:px-6 py-6 h-full overflow-hidden">
      {/* Header */}
      <div className="flex flex-none items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Review Drafts</h2>
          <p className="text-sm text-muted-foreground">
            {outcomes.length} items to review. {isMobile ? 'Tap item to edit.' : 'Select an item to edit details.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleSetAllOutcomes('accepted')}
          >
            Accept all
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleSetAllOutcomes('discarded')}
          >
            Discard all
          </Button>
        </div>
      </div>

      <div className="flex-1 grid md:grid-cols-[1fr_400px] gap-6 min-h-0">
        {/* LEFT COLUMN: List */}
        <div className="flex flex-col gap-4 overflow-y-auto min-h-0 pr-2">
          {outcomes.length === 0 && (
            <div className="border border-dashed border-border/50 p-8 text-center text-muted-foreground">
              No draft outcomes found.
            </div>
          )}

          <div className="space-y-1">
            {outcomes.map((outcome) => {
              const isSequential =
                (outcome.dependency_ids?.length ?? 0) > 0 || hasDependents(outcome.id);
              const isSelected = selectedOutcomeId === outcome.id;

              return (
                <div
                  key={outcome.id}
                  onClick={() => handleOutcomeClick(outcome.id)}
                  className={cn(
                    "group flex cursor-pointer items-center justify-between rounded-none border p-3 text-left transition-[background-color,border-color,box-shadow,filter,opacity] duration-150 ease-out motion-reduce:transition-none",
                    isSelected
                      ? "bg-secondary border-primary/20 shadow-sm"
                      : "bg-card border-border/50 hover:bg-secondary/50",
                    outcome.status === 'discarded' && "opacity-50 grayscale"
                  )}
                >
                  <div className="flex-1 min-w-0 mr-4">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "font-medium text-sm truncate",
                        isSelected ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
                      )}>
                        {outcome.title || 'Untitled'}
                      </span>
                      {outcome.status === 'accepted' && (
                        <Check className="h-3 w-3 text-primary shrink-0" />
                      )}
                      {outcome.status === 'discarded' && (
                        <X className="h-3 w-3 text-muted-foreground shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs bg-background/50 border border-border/50 px-1.5 py-0.5 rounded-none text-muted-foreground">
                        {normalizeOutcomeSize(outcome.size)}
                      </span>
                      <span className="text-xs text-muted-foreground/70 truncate">
                        {outcome.bucket || 'No bucket'}
                      </span>
                      {isSequential && (
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border/50 px-1">
                          SEQ
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 px-2 opacity-100 transition-[opacity] duration-150 ease-out focus-within:opacity-100 motion-reduce:transition-none md:opacity-0 md:group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="icon"
                      variant={outcome.status === 'accepted' ? 'default' : 'ghost'}
                      className="h-10 w-10"
                      onClick={() => onUpdateOutcome(outcome.id, { status: outcome.status === 'accepted' ? 'pending' : 'accepted' })}
                      title="Accept"
                    >
                      <Check className="h-3 w-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant={outcome.status === 'discarded' ? 'destructive' : 'ghost'}
                      className="h-10 w-10"
                      onClick={() => onUpdateOutcome(outcome.id, { status: outcome.status === 'discarded' ? 'pending' : 'discarded' })}
                      title="Discard"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className={cn(
                    "w-1 h-8 bg-primary/20 hidden md:block",
                    isSelected ? "opacity-100" : "opacity-0"
                  )} />
                </div>
              );
            })}
          </div>

          {/* Other lists (Edits, Constraints) could go here or be tabs */}
          {visibleEdits.length > 0 && (
            <div className="mt-6">
              <h3 className="text-xs font-medium text-muted-foreground mb-3 uppercase tracking-wider">Schedule Edits</h3>
              <div className="space-y-2">
                {visibleEdits.map((edit) => (
                  <ProposedScheduleEditCard
                    key={edit.id}
                    edit={edit}
                    onToggle={() => onToggleScheduleEdit(edit.id)}
                    onUpdate={(updates) => onUpdateScheduleEdit(edit.id, updates as Partial<DraftScheduleEdit>)}
                  />
                ))}
              </div>
            </div>
          )}

          {visibleConstraints.length > 0 && (
            <div className="mt-6">
              <h3 className="text-xs font-medium text-muted-foreground mb-3 uppercase tracking-wider">Constraints</h3>
              <div className="space-y-2">
                {visibleConstraints.map((constraint) => (
                  <ProposedConstraintCard
                    key={constraint.id}
                    constraint={{
                      title: constraint.title,
                      start_date: constraint.start_date,
                      end_date: constraint.end_date,
                      capacity_percent: constraint.capacity_percent,
                      recurrence_type: constraint.recurrence_type,
                      recurrence_weekdays: constraint.recurrence_weekdays,
                    }}
                    isRejected={constraint.status === 'discarded'}
                    onToggle={() => onToggleConstraint(constraint.id)}
                    onUpdate={(updates) => onUpdateConstraint(constraint.id, updates as Partial<DraftConstraint>)}
                    onDelete={() => onDeleteConstraint(constraint.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Desktop Editor */}
        <div className="hidden md:flex flex-col min-h-0">
          <div className="sticky top-0 h-full overflow-y-auto border border-border bg-card/50 p-6 shadow-sm">
            <ReviewDraftsEditor
              selectedOutcome={selectedOutcome || undefined}
              outcomes={outcomes}
              onUpdateOutcome={onUpdateOutcome}
            />
          </div>
        </div>
      </div>

      {/* MOBILE SHEET: Editor */}
      <Sheet open={isMobileEditorOpen} onOpenChange={setIsMobileEditorOpen}>
        <SheetContent side="bottom" className="h-[90vh] p-6 focus-visible:outline-none">
          <SheetHeader className="mb-4">
            <SheetTitle className="text-left">Edit Draft</SheetTitle>
          </SheetHeader>
          <ReviewDraftsEditor
            selectedOutcome={selectedOutcome || undefined}
            outcomes={outcomes}
            onUpdateOutcome={onUpdateOutcome}
          />
        </SheetContent>
      </Sheet>

      <div className="flex-none mt-6 pt-4 border-t border-border flex gap-4">
        <Button
          variant="ghost"
          className="flex-1 h-12"
          onClick={onDiscard}
        >
          Discard All
        </Button>
        <Button
          className="flex-1 h-12"
          onClick={onProceed}
          disabled={pendingCount === 0 || hasInvalidOutcomes}
        >
          Plan {pendingCount} Items
        </Button>
      </div>
    </div>
  );
}
