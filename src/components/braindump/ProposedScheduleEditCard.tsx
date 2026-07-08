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
import { DraftScheduleEdit } from '@/stores/brainDumpSessionStore';

interface ProposedScheduleEditCardProps {
  edit: DraftScheduleEdit;
  onToggle: () => void;
  onUpdate: (updates: Partial<DraftScheduleEdit>) => void;
}

const SIZE_OPTIONS: OutcomeSize[] = ['XS', 'S', 'M', 'L'];

export function ProposedScheduleEditCard({
  edit,
  onToggle,
  onUpdate,
}: ProposedScheduleEditCardProps) {
  const [newChecklistItem, setNewChecklistItem] = useState('');
  const isRejected = edit.status === 'discarded';

  const handleDateChange = (value: string) => {
    if (!value) return;
    onUpdate({ proposedDate: value });
  };

  const handleSizeChange = (size: OutcomeSize) => {
    onUpdate({ proposedSize: size });
  };

  const handleAddChecklistItem = () => {
    if (!newChecklistItem.trim()) return;
    const updated = [...(edit.proposedChecklist || []), newChecklistItem.trim()];
    onUpdate({ proposedChecklist: updated });
    setNewChecklistItem('');
  };

  const handleRemoveChecklistItem = (index: number) => {
    const updated = (edit.proposedChecklist || []).filter((_, i) => i !== index);
    onUpdate({ proposedChecklist: updated });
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

      <div className="flex-1 min-w-0 space-y-2">
        <div>
          <p className="font-medium text-sm md:text-base">{edit.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>
              {format(new Date(edit.currentDate + 'T00:00:00'), 'EEE, MMM d')}
            </span>
            <span>→</span>
            <span>
              {format(new Date(edit.proposedDate + 'T00:00:00'), 'EEE, MMM d')}
            </span>
          </div>
        </div>

        {!isRejected && (
          <div className="grid gap-2 md:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">New date</label>
              <Input
                type="date"
                value={edit.proposedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="h-10 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">New bucket</label>
              <Input
                value={edit.proposedBucket ?? ''}
                onChange={(e) => onUpdate({ proposedBucket: e.target.value })}
                className="h-10 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">New size</label>
              <Select
                value={edit.proposedSize}
                onValueChange={(v) => handleSizeChange(v as OutcomeSize)}
              >
                <SelectTrigger className="h-10 w-full gap-1 border-0 bg-secondary/50 px-2 py-0 text-xs">
                  <SelectValue placeholder="Keep size" />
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
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Notes</label>
              <Input
                value={edit.proposedNotes ?? ''}
                onChange={(e) => onUpdate({ proposedNotes: e.target.value })}
                className="h-10 text-xs"
              />
            </div>
          </div>
        )}

        {!isRejected && (
          <div className="mt-2 space-y-1">
            {(edit.proposedChecklist || []).map((item, j) => (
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
      </div>
    </div>
  );
}
