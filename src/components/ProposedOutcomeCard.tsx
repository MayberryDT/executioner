import { useState } from 'react';
import { format } from 'date-fns';
import { Check, X, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { OutcomeSize, SIZE_CAPACITY } from '@/types';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { OutcomeTags } from '@/components/OutcomeTags';

interface ProposedOutcome {
  title: string;
  date: string;
  bucket: string;
  size: OutcomeSize;
  notes?: string;
  checklist?: string[];
  isPinned?: boolean;
  is_daily?: boolean;
  dependency_ids?: string[];
  hasDependents?: boolean;
}

interface ProposedOutcomeCardProps {
  outcome: ProposedOutcome;
  isRejected: boolean;
  onToggle: () => void;
  onUpdate: (updates: Partial<ProposedOutcome>) => void;
}

const SIZE_OPTIONS: OutcomeSize[] = ['XS', 'S', 'M', 'L'];

export function ProposedOutcomeCard({
  outcome,
  isRejected,
  onToggle,
  onUpdate,
}: ProposedOutcomeCardProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(outcome.title);
  const [newChecklistItem, setNewChecklistItem] = useState('');

  const handleTitleBlur = () => {
    setIsEditingTitle(false);
    if (titleDraft.trim() && titleDraft !== outcome.title) {
      onUpdate({ title: titleDraft.trim() });
    } else {
      setTitleDraft(outcome.title);
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleTitleBlur();
    } else if (e.key === 'Escape') {
      setTitleDraft(outcome.title);
      setIsEditingTitle(false);
    }
  };

  const handleSizeChange = (size: OutcomeSize) => {
    onUpdate({ size });
  };

  const handleAddChecklistItem = () => {
    if (!newChecklistItem.trim()) return;
    const updated = [...(outcome.checklist || []), newChecklistItem.trim()];
    onUpdate({ checklist: updated });
    setNewChecklistItem('');
  };

  const handleRemoveChecklistItem = (index: number) => {
    const updated = (outcome.checklist || []).filter((_, i) => i !== index);
    onUpdate({ checklist: updated });
  };

  const handleChecklistKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddChecklistItem();
    }
  };

  return (
    <div
      className={cn(
        'flex items-start gap-3 border p-3 transition-[border-color,opacity] duration-150 ease-out motion-reduce:transition-none',
        isRejected
          ? 'border-border/30 opacity-40'
          : 'border-border/50 bg-card'
      )}
    >
      <button
        onClick={onToggle}
        className={cn(
          'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center border transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none',
          isRejected
            ? 'border-destructive bg-destructive/10'
            : 'border-primary bg-primary text-primary-foreground'
        )}
      >
        {isRejected ? (
          <X className="h-4 w-4 md:h-3 md:w-3" />
        ) : (
          <Check className="h-4 w-4 md:h-3 md:w-3" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        {/* Editable title */}
        {isEditingTitle ? (
          <Input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={handleTitleKeyDown}
            className="h-10 text-sm font-medium md:text-base"
            autoFocus
            disabled={isRejected}
          />
        ) : (
          <p
            className={cn(
              'font-medium text-sm md:text-base cursor-text',
              !isRejected && 'hover:bg-secondary/30 -mx-1 px-1 rounded'
            )}
            onClick={() => !isRejected && setIsEditingTitle(true)}
          >
            {outcome.title}
          </p>
        )}
        <OutcomeTags
          isDaily={outcome.is_daily}
          isSequential={(outcome.dependency_ids?.length ?? 0) > 0 || !!outcome.hasDependents}
          className="mt-1"
        />

        {/* Metadata row with editable size */}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground md:gap-2">
          <span>
            {format(new Date(outcome.date + 'T00:00:00'), 'EEE, MMM d')}
          </span>
          <span className="rounded bg-secondary/50 px-1.5 py-0.5">
            {outcome.bucket}
          </span>
          
          {/* Size selector */}
          <Select
            value={outcome.size}
            onValueChange={(v) => handleSizeChange(v as OutcomeSize)}
            disabled={isRejected}
          >
            <SelectTrigger className="h-10 w-auto gap-1 border-0 bg-secondary/50 px-2 py-0 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SIZE_OPTIONS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s} ({SIZE_CAPACITY[s]}%)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Editable checklist */}
        {!isRejected && (
          <div className="mt-2 space-y-1">
            {(outcome.checklist || []).map((item, j) => (
              <div key={j} className="group flex items-center gap-2 text-sm text-muted-foreground">
                <span className="h-1 w-1 rounded-full bg-muted shrink-0" />
                <span className="flex-1">{item}</span>
                <button
                  onClick={() => handleRemoveChecklistItem(j)}
                  className="flex h-10 w-10 items-center justify-center text-muted-foreground opacity-0 transition-[color,opacity] duration-150 ease-out hover:text-destructive group-hover:opacity-100 motion-reduce:transition-none"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
            
            {/* Add new checklist item */}
            <div className="flex items-center gap-2 mt-1">
              <Plus className="h-3 w-3 text-muted-foreground shrink-0" />
              <Input
                value={newChecklistItem}
                onChange={(e) => setNewChecklistItem(e.target.value)}
                onKeyDown={handleChecklistKeyDown}
                placeholder="Add step..."
                className="h-10 flex-1 border-0 bg-transparent p-0 text-xs placeholder:text-muted-foreground/50 focus-visible:ring-0"
              />
              {newChecklistItem.trim() && (
                <button
                  onClick={handleAddChecklistItem}
                  className="min-h-10 px-2 text-xs text-primary transition-[color,text-decoration-color] duration-150 ease-out hover:underline motion-reduce:transition-none"
                >
                  Add
                </button>
              )}
            </div>
          </div>
        )}

        {/* Read-only checklist when rejected */}
        {isRejected && outcome.checklist && outcome.checklist.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            {outcome.checklist.map((item, j) => (
              <li key={j} className="flex items-center gap-2">
                <span className="h-1 w-1 rounded-full bg-muted" />
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
