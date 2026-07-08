import { useState } from 'react';
import { format } from 'date-fns';
import { Check, X, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ProposedConstraint {
  title: string;
  start_date: string;
  end_date?: string;
  capacity_percent: number;
  recurrence_type?: 'weekly' | null;
  recurrence_weekdays?: number[] | null;
}

interface ProposedConstraintCardProps {
  constraint: ProposedConstraint;
  isRejected: boolean;
  onToggle: () => void;
  onUpdate: (updates: Partial<ProposedConstraint>) => void;
  onDelete: () => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const AVAILABILITY_OPTIONS = [0, 25, 50, 75, 100];

export function ProposedConstraintCard({
  constraint,
  isRejected,
  onToggle,
  onUpdate,
  onDelete,
}: ProposedConstraintCardProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(constraint.title);

  const handleTitleBlur = () => {
    setIsEditingTitle(false);
    if (titleDraft.trim() && titleDraft !== constraint.title) {
      onUpdate({ title: titleDraft.trim() });
    } else {
      setTitleDraft(constraint.title);
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleTitleBlur();
    } else if (e.key === 'Escape') {
      setTitleDraft(constraint.title);
      setIsEditingTitle(false);
    }
  };

  const toggleWeekday = (day: number) => {
    const currentDays = constraint.recurrence_weekdays || [];
    let newDays: number[];
    
    if (currentDays.includes(day)) {
      newDays = currentDays.filter(d => d !== day);
    } else {
      newDays = [...currentDays, day].sort((a, b) => a - b);
    }
    
    // If we have weekdays, set recurrence type to weekly
    if (newDays.length > 0) {
      onUpdate({ 
        recurrence_type: 'weekly', 
        recurrence_weekdays: newDays 
      });
    } else {
      // If no weekdays selected, make it a continuous constraint
      onUpdate({ 
        recurrence_type: null, 
        recurrence_weekdays: null 
      });
    }
  };

  const handleEndDateChange = (date: Date | undefined) => {
    if (date) {
      onUpdate({ end_date: format(date, 'yyyy-MM-dd') });
    }
  };

  const handleAvailabilityChange = (value: string) => {
    onUpdate({ capacity_percent: parseInt(value, 10) });
  };

  const isWeekly = constraint.recurrence_type === 'weekly';
  const weekdays = constraint.recurrence_weekdays || [];

  return (
    <div
      className={cn(
        'flex items-start gap-3 border border-dashed p-3 transition-[border-color,opacity] duration-150 ease-out motion-reduce:transition-none',
        isRejected
          ? 'border-border/30 opacity-40'
          : 'border-muted bg-muted/10'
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
        {/* Editable title */}
        {isEditingTitle && !isRejected ? (
          <Input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={handleTitleKeyDown}
            className="h-10 text-sm font-medium md:text-base"
            autoFocus
          />
        ) : (
          <p
            className={cn(
              'font-medium text-sm md:text-base',
              !isRejected && 'cursor-text hover:bg-secondary/30 -mx-1 px-1 rounded'
            )}
            onClick={() => !isRejected && setIsEditingTitle(true)}
          >
            {constraint.title}
          </p>
        )}

        {/* Date range and availability */}
        {!isRejected && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {format(new Date(constraint.start_date + 'T00:00:00'), 'MMM d')}
              {' → '}
            </span>
            
            {/* End date picker */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-10 px-2 text-xs font-normal hover:bg-secondary/50"
                >
                  {constraint.end_date 
                    ? format(new Date(constraint.end_date + 'T00:00:00'), 'MMM d, yyyy')
                    : 'Set end date'
                  }
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={constraint.end_date ? new Date(constraint.end_date + 'T00:00:00') : undefined}
                  onSelect={handleEndDateChange}
                  disabled={(date) => date < new Date(constraint.start_date + 'T00:00:00')}
                  initialFocus
                />
              </PopoverContent>
            </Popover>

            <span className="mx-1">·</span>

            {/* Availability selector */}
            <Select
              value={String(constraint.capacity_percent)}
              onValueChange={handleAvailabilityChange}
            >
              <SelectTrigger className="h-10 w-auto gap-1 border-0 bg-secondary/50 px-2 py-0 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AVAILABILITY_OPTIONS.map((pct) => (
                  <SelectItem key={pct} value={String(pct)}>
                    {pct}% available
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Weekday toggles */}
        {!isRejected && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-xs text-muted-foreground mr-1">Days:</span>
            {WEEKDAY_LABELS.map((label, idx) => {
              const isActive = weekdays.includes(idx);
              return (
                <button
                  key={idx}
                  onClick={() => toggleWeekday(idx)}
                  className={cn(
                    'h-10 w-10 rounded border text-xs transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none',
                    isActive
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-secondary/30 text-muted-foreground border-border/50 hover:bg-secondary/50'
                  )}
                >
                  {label}
                </button>
              );
            })}
            {!isWeekly && weekdays.length === 0 && (
              <span className="text-xs text-muted-foreground/70 ml-1">(all days)</span>
            )}
          </div>
        )}

        {/* Read-only display when rejected */}
        {isRejected && (
          <p className="text-xs text-muted-foreground">
            {format(new Date(constraint.start_date + 'T00:00:00'), 'MMM d')}
            {constraint.end_date &&
              constraint.end_date !== constraint.start_date &&
              ` - ${format(new Date(constraint.end_date + 'T00:00:00'), 'MMM d')}`}
            {' · '}
            {constraint.capacity_percent}% available
            {isWeekly && weekdays.length > 0 && (
              <> · {weekdays.map(d => WEEKDAY_LABELS[d]).join(', ')}</>
            )}
          </p>
        )}
      </div>

      {/* Delete button */}
      {!isRejected && (
        <button
          onClick={onDelete}
          className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-destructive motion-reduce:transition-none"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
