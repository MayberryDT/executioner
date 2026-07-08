import { Outcome, ConstraintMarker, SIZE_CAPACITY } from '@/types';
import { useDraggable } from '@dnd-kit/core';
import { cn } from '@/lib/utils';
import { Check, X } from 'lucide-react';
import { OutcomeQuickMenu } from './OutcomeQuickMenu';
import { OutcomeTags } from './OutcomeTags';

interface OutcomeCardProps {
  outcome: Outcome;
  onClick?: () => void;
  allOutcomes?: Outcome[];
  constraintMarkers?: ConstraintMarker[];
  showQuickMenu?: boolean;
}

export function OutcomeCard({
  outcome,
  onClick,
  allOutcomes = [],
  constraintMarkers = [],
  showQuickMenu = true,
  isOverlay = false
}: OutcomeCardProps & { isOverlay?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: outcome.id,
    data: { outcome },
    disabled: outcome.status !== 'active'
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
    opacity: isDragging ? 0.3 : 1, // Visually fade original
    touchAction: 'none', // Critical for touch dragging
    zIndex: isDragging ? 50 : 1,
  } : undefined;

  const isExecuted = outcome.status === 'executed';
  const isAbandoned = outcome.status === 'abandoned';
  const isActive = outcome.status === 'active';
  const hasDependents = allOutcomes.some((item) => item.dependency_ids?.includes(outcome.id));
  const isSequential = (outcome.dependency_ids?.length ?? 0) > 0 || hasDependents;

  const handleClick = () => {
    // Prevent click when dragging (if dnd-kit doesn't handle it, usually checking distance helps)
    if (typeof document !== 'undefined' && document.documentElement.dataset.modalOpen === 'true') {
      return;
    }
    // Simple check: if dragging, onClick shouldn't fire? 
    // dnd-kit pointer sensor usually suppresses click if drag occurred.
    onClick?.();
  };

  if (isOverlay) {
    return (
      <div
        className={cn(
          "flex flex-col gap-1.5 rounded-lg border p-3 shadow-md bg-card scale-105 rotate-2 cursor-grabbing",
          isExecuted && "bg-secondary/50 border-secondary",
          "border-l-4",
          isExecuted
            ? "border-l-muted-foreground/30"
            : isAbandoned
              ? "border-l-destructive/30"
              : "border-l-primary"
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-sm">{outcome.title}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={onClick ? handleClick : undefined}
      className={cn(
        'group flex min-h-[52px] cursor-grab touch-none items-center gap-3 border border-border/50 bg-card p-3 transition-[background-color,border-color,opacity] duration-150 ease-out hover:bg-card/80 motion-reduce:transition-none active:cursor-grabbing',
        isExecuted && 'opacity-60',
        isAbandoned && 'opacity-40 line-through'
      )}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="break-words whitespace-normal text-sm font-medium text-card-foreground cursor-pointer"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {outcome.title}
          </span>
          <OutcomeTags isDaily={outcome.is_daily} isSequential={isSequential} />
          {isExecuted && <Check className="h-4 w-4 text-primary shrink-0" />}
          {isAbandoned && <X className="h-4 w-4 text-muted shrink-0" />}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="rounded bg-secondary/50 px-1.5 py-0.5">{outcome.bucket}</span>
          <span className="text-muted">{outcome.size} ({SIZE_CAPACITY[outcome.size]}%)</span>
          {outcome.checklist_items && outcome.checklist_items.length > 0 && (
            <span className="text-muted">
              {outcome.checklist_items.filter(i => i.status === 'executed').length}/
              {outcome.checklist_items.length}
            </span>
          )}
        </div>
      </div>
      {showQuickMenu && isActive && allOutcomes.length > 0 && (
        <OutcomeQuickMenu
          outcome={outcome}
          allOutcomes={allOutcomes}
          constraintMarkers={constraintMarkers}
        />
      )}
    </div>
  );
}
