import { useState, useEffect } from 'react';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  startOfWeek,
  endOfWeek,
} from 'date-fns';
import { useOutcomes } from '@/hooks/useOutcomes';
import { useConstraintMarkers, useCreateConstraintMarker } from '@/hooks/useConstraintMarkers';
import { useCreateOutcome } from '@/hooks/useOutcomes';
import { useBuckets, useCreateBucket } from '@/hooks/useBuckets';
import { calculateDayCapacity } from '@/lib/capacity';
import { OutcomeDetail } from '@/components/OutcomeDetail';
import { CapacityBar } from '@/components/CapacityBar';
import { Outcome, OutcomeSize, SIZE_CAPACITY, ConstraintMarker } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ChevronLeft, ChevronRight, Plus, List, Calendar, AlertTriangle, Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { useIsMobile } from '@/hooks/use-mobile';
import { AppHeader } from '@/components/AppHeader';
import { UnifiedConstraintDialog } from '@/components/UnifiedConstraintDialog';
import { OutcomeTags } from '@/components/OutcomeTags';

type ViewMode = 'calendar' | 'list';

type ViewType = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface PlanViewProps {
  currentView: ViewType;
  onViewChange: (view: ViewType) => void;
}

export function PlanView({ currentView, onViewChange }: PlanViewProps) {
  const isMobile = useIsMobile();
  const [viewMode, setViewMode] = useState<ViewMode>('list'); // Default to list
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<string | null>(null);
  const [showAddOutcome, setShowAddOutcome] = useState(false);
  const [showDayDetail, setShowDayDetail] = useState(false);

  // Constraint Dialog State
  const [constraintDialogState, setConstraintDialogState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    defaultDate?: string;
    existingConstraint?: ConstraintMarker;
  }>({ open: false, mode: 'create' });

  // Form state
  const [newTitle, setNewTitle] = useState('');
  const [newBucket, setNewBucket] = useState('');
  const [newSize, setNewSize] = useState<OutcomeSize>('M');

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calendarStart = startOfWeek(monthStart);
  const calendarEnd = endOfWeek(monthEnd);

  const dateRange = {
    start: format(calendarStart, 'yyyy-MM-dd'),
    end: format(addMonths(monthEnd, 11), 'yyyy-MM-dd'),
  };

  const { data: outcomes = [] } = useOutcomes(dateRange);
  const { data: constraints = [] } = useConstraintMarkers(dateRange);
  const { data: buckets = [] } = useBuckets();

  const createOutcome = useCreateOutcome();
  const createConstraint = useCreateConstraintMarker();
  const createBucket = useCreateBucket();

  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  const weekdayLabels = [
    { short: 'S', label: 'Sunday' },
    { short: 'M', label: 'Monday' },
    { short: 'T', label: 'Tuesday' },
    { short: 'W', label: 'Wednesday' },
    { short: 'T', label: 'Thursday' },
    { short: 'F', label: 'Friday' },
    { short: 'S', label: 'Saturday' },
  ];

  const selectedOutcome = outcomes.find((o) => o.id === selectedOutcomeId);

  const [showBlockedWarning, setShowBlockedWarning] = useState(false);
  const [pendingOutcome, setPendingOutcome] = useState<{
    title: string;
    date: string;
    bucket: string;
    size: OutcomeSize;
  } | null>(null);

  const handleAddOutcome = (forceOverride = false) => {
    if (!newTitle.trim() || !selectedDate || !newBucket) {
      toast({ title: 'Missing fields.', variant: 'destructive' });
      return;
    }

    // Check if day is blocked (0% capacity)
    const dayData = getDayData(new Date(selectedDate + 'T00:00:00'));
    if (dayData.baseCapacity === 0 && !forceOverride) {
      setPendingOutcome({
        title: newTitle.trim(),
        date: selectedDate,
        bucket: newBucket,
        size: newSize,
      });
      setShowBlockedWarning(true);
      return;
    }

    // Create bucket if it's custom
    const existingBucket = buckets.find((b) => b.name === newBucket);
    if (!existingBucket) {
      createBucket.mutate(newBucket);
    }

    createOutcome.mutate(
      {
        title: newTitle.trim(),
        date: selectedDate,
        bucket: newBucket,
        size: newSize,
      },
      {
        onSuccess: () => {
          setShowAddOutcome(false);
          setNewTitle('');
          setNewBucket('');
          setNewSize('M');
          toast({ title: 'Committed.' });
        },
      }
    );
  };

  const handleBlockedOverride = () => {
    if (!pendingOutcome) return;

    const existingBucket = buckets.find((b) => b.name === pendingOutcome.bucket);
    if (!existingBucket) {
      createBucket.mutate(pendingOutcome.bucket);
    }

    createOutcome.mutate(
      {
        title: pendingOutcome.title,
        date: pendingOutcome.date,
        bucket: pendingOutcome.bucket,
        size: pendingOutcome.size,
      },
      {
        onSuccess: () => {
          setShowBlockedWarning(false);
          setShowAddOutcome(false);
          setPendingOutcome(null);
          setNewTitle('');
          setNewBucket('');
          setNewSize('M');
          toast({ title: 'Outcome created (on blocked day)', variant: 'destructive' });
        },
      }
    );
  };

  const getDayData = (date: Date) => {
    return calculateDayCapacity(date, outcomes, constraints);
  };

  const hasDependents = (id: string) =>
    outcomes.some((outcome) => outcome.dependency_ids?.includes(id));

  // Handle date selection
  const handleDateSelect = (dateStr: string) => {
    if (selectedDate === dateStr) {
      setSelectedDate(null);
      setShowDayDetail(false);
    } else {
      setSelectedDate(dateStr);
      if (isMobile) {
        setShowDayDetail(true);
      }
    }
  };

  // Day detail content (shared between inline and sheet)
  const renderDayDetailContent = () => {
    if (!selectedDate) return null;
    const dayData = getDayData(new Date(selectedDate + 'T00:00:00'));

    return (
      <>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="font-medium">
              {format(new Date(selectedDate + 'T00:00:00'), 'EEEE, MMM d')}
            </h3>
            <p className="text-xs text-muted-foreground">
              Execution Load: {dayData.usedCapacity}/{dayData.baseCapacity}%
              {dayData.remainingCapacity > 0 && (
                <span className="ml-1">({dayData.remainingCapacity}% available)</span>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <Dialog open={showAddOutcome} onOpenChange={setShowAddOutcome}>
              <DialogTrigger asChild>
                <Button size="sm" variant="secondary" className="h-10">
                  <Plus className="mr-1 h-3 w-3" /> Commit
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Commit Outcome</DialogTitle>
                  <DialogDescription>
                    Create an outcome on the selected schedule date.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <Input
                    placeholder="Define outcome."
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="h-11 text-base md:h-10 md:text-sm"
                  />
                  <Select value={newBucket} onValueChange={setNewBucket}>
                    <SelectTrigger className="h-11 text-base md:h-10 md:text-sm">
                      <SelectValue placeholder="Select bucket..." />
                    </SelectTrigger>
                    <SelectContent>
                      {buckets.map((b) => (
                        <SelectItem key={b.id} value={b.name}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    placeholder="Or type custom bucket..."
                    value={!buckets.some((b) => b.name === newBucket) ? newBucket : ''}
                    onChange={(e) => setNewBucket(e.target.value)}
                    className="h-11 text-base md:h-10 md:text-sm"
                  />
                  <Select value={newSize} onValueChange={(v) => setNewSize(v as OutcomeSize)}>
                    <SelectTrigger className="h-11 text-base md:h-10 md:text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="XS">XS — Extra Small (5%)</SelectItem>
                      <SelectItem value="S">S — Small (10%)</SelectItem>
                      <SelectItem value="M">M — Medium (25%)</SelectItem>
                      <SelectItem value="L">L — Large (50%)</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button className="w-full h-11 md:h-10" onClick={() => handleAddOutcome()}>
                    Commit
                  </Button>

                  {/* Blocked day warning dialog */}
                  <AlertDialog open={showBlockedWarning} onOpenChange={setShowBlockedWarning}>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                          <AlertTriangle className="h-5 w-5 text-destructive" />
                          Day Blocked
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          Day blocked. Scheduling not recommended.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => {
                          setShowBlockedWarning(false);
                          setPendingOutcome(null);
                        }}>
                          Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                          onClick={handleBlockedOverride}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Override (not recommended)
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </DialogContent>
            </Dialog>

            <Button
              size="sm"
              variant="ghost"
              className="h-10"
              onClick={() => setConstraintDialogState({
                open: true,
                mode: 'create',
                defaultDate: selectedDate || undefined
              })}
            >
              <Plus className="mr-1 h-3 w-3" /> Block Day
            </Button>
          </div>
        </div>

        {/* Execution Load bar for selected date */}
        {/* Execution Load bar for selected date */}
        <div className="mb-3 h-2 w-full overflow-hidden bg-secondary">
          <div
            className="h-full transition-[background-color,width] duration-300 ease-out motion-reduce:transition-none"
            style={{
              width: `${Math.min(100, (dayData.usedCapacity / (dayData.baseCapacity || 1)) * 100)}%`,
              backgroundColor: dayData.baseCapacity === 0
                ? 'hsl(var(--muted-foreground) / 0.5)'
                : (dayData.usedCapacity / dayData.baseCapacity) * 100 >= 80 ? '#ef4444'
                  : (dayData.usedCapacity / dayData.baseCapacity) * 100 >= 50 ? '#eab308'
                    : 'hsl(var(--primary))'
            }}
          />
        </div>

        <div className="space-y-2">
          {dayData.constraintMarkers.map((c) => (
            <button
              key={c.id}
              onClick={() => setConstraintDialogState({
                open: true,
                mode: 'edit',
                existingConstraint: c,
                defaultDate: selectedDate || undefined
              })}
              className="flex min-h-[44px] w-full items-center gap-2 border border-dashed border-muted bg-muted/10 p-3 text-left text-sm transition-[background-color,border-color] duration-150 ease-out hover:bg-muted/20 motion-reduce:transition-none"
            >
              <span className="text-muted-foreground">⊘</span>
              <span className="flex-1 truncate">
                {c.title}
              </span>
              <span className="text-xs text-muted-foreground shrink-0">
                {100 - c.capacity_percent}% blocked
              </span>
              <Pencil className="h-3 w-3 text-muted-foreground" />
            </button>
          ))}
          {dayData.outcomes.map((o) => (
            <button
              key={o.id}
              onClick={() => setSelectedOutcomeId(o.id)}
              className="flex w-full items-center gap-2 border border-border/50 bg-card p-3 text-left text-sm hover:bg-card/80 min-h-[44px]"
            >
              <span className="flex-1">{o.title}</span>
              <OutcomeTags
                isDaily={o.is_daily}
                isSequential={(o.dependency_ids?.length ?? 0) > 0 || hasDependents(o.id)}
              />
              <span className="text-xs text-muted-foreground">
                {o.size} ({SIZE_CAPACITY[o.size]}%)
              </span>
            </button>
          ))}
          {dayData.outcomes.length === 0 && dayData.constraintMarkers.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-4">
              Nothing scheduled.
            </p>
          )}
        </div>

        <UnifiedConstraintDialog
          open={constraintDialogState.open}
          onOpenChange={(open) => setConstraintDialogState(prev => ({ ...prev, open }))}
          mode={constraintDialogState.mode}
          defaultDate={constraintDialogState.defaultDate}
          existingConstraint={constraintDialogState.existingConstraint}
        />
      </>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20 md:pb-4">
      <AppHeader currentView={currentView} onViewChange={onViewChange} />

      <div className="p-3 md:px-6 md:py-4 mx-auto w-full max-w-7xl">
        {/* View mode toggle + calendar navigation */}
        <div className="mb-4 flex items-center justify-between">
          {viewMode === 'calendar' ? (
            <>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                className="h-10 w-10"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <h2 className="font-semibold">{format(currentMonth, 'MMMM yyyy')}</h2>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                className="h-10 w-10"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <h2 className="font-semibold">Scheduled</h2>
          )}

          {/* Toggle */}
          <div className="flex items-center rounded-md border border-border bg-secondary/30 p-0.5">
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                'flex min-h-10 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-[background-color,box-shadow,color] duration-150 ease-out motion-reduce:transition-none',
                viewMode === 'list'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">List</span>
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={cn(
                'flex min-h-10 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-[background-color,box-shadow,color] duration-150 ease-out motion-reduce:transition-none',
                viewMode === 'calendar'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Calendar</span>
            </button>
          </div>
        </div>

        {viewMode === 'calendar' && (
          <>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
              {weekdayLabels.map((day) => (
                <div key={day.label} className="py-2" aria-label={day.label} title={day.label}>
                  <span aria-hidden="true">{day.short}</span>
                  <span className="sr-only">{day.label}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const dayData = getDayData(day);
                const hasOutcomes = dayData.outcomes.length > 0;
                const hasConstraints = dayData.constraintMarkers.length > 0;
                const isSelected = selectedDate === dateStr;
                const isCurrentMonth = isSameMonth(day, currentMonth);
                const isToday = isSameDay(day, new Date());

                const capacityUsedPercent = dayData.baseCapacity > 0
                  ? Math.round((dayData.usedCapacity / dayData.baseCapacity) * 100)
                  : 100;
                const outcomeSummary = dayData.outcomes
                  .map((outcome) => outcome.title)
                  .slice(0, 3)
                  .join(', ');
                const extraOutcomeCount = Math.max(0, dayData.outcomes.length - 3);
                const outcomeLabel = hasOutcomes
                  ? `${dayData.outcomes.length} outcome${dayData.outcomes.length === 1 ? '' : 's'}${outcomeSummary ? `: ${outcomeSummary}` : ''}${extraOutcomeCount > 0 ? ` and ${extraOutcomeCount} more` : ''}`
                  : 'No outcomes';
                const dayAriaLabel = `${format(day, 'EEEE, MMMM d')}: ${outcomeLabel}. Execution Load ${dayData.usedCapacity}/${dayData.baseCapacity}%.`;
                const dayTitle = `${format(day, 'EEEE, MMMM d')} - ${outcomeLabel} - Execution Load ${dayData.usedCapacity}/${dayData.baseCapacity}%`;

                return (
                  <button
                    key={dateStr}
                    onClick={() => handleDateSelect(dateStr)}
                    aria-label={dayAriaLabel}
                    title={dayTitle}
                    className={cn(
                      'relative flex h-12 flex-col items-center justify-start border pt-1 text-sm transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none md:h-14',
                      isCurrentMonth ? 'text-foreground' : 'text-muted-foreground/40',
                      isSelected ? 'border-primary bg-primary/10' : 'border-transparent',
                      isToday && 'font-bold',
                      hasConstraints && dayData.baseCapacity === 0 && 'bg-muted/30',
                      'hover:bg-muted/30'
                    )}
                  >
                    <span>{format(day, 'd')}</span>
                    {hasOutcomes && (
                      <div className="mt-0.5 flex gap-0.5">
                        {dayData.outcomes.slice(0, 3).map((_, i) => (
                          <div key={i} className="h-1 w-1 rounded-full bg-primary" />
                        ))}
                      </div>
                    )}
                    {isCurrentMonth && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-muted/30">
                        {(() => {
                          const width = dayData.baseCapacity === 0
                            ? '100%'
                            : `${Math.min(100, capacityUsedPercent)}%`;
                          const bgColor = dayData.baseCapacity === 0
                            ? 'hsl(var(--muted-foreground) / 0.5)'
                            : capacityUsedPercent >= 80
                              ? '#ef4444'
                              : capacityUsedPercent >= 50
                                ? '#eab308'
                                : 'hsl(var(--primary))';
                          return (
                            <div
                              className={cn(
                                "h-full transition-[background-color,width] duration-300 ease-out motion-reduce:transition-none"
                              )}
                              style={{
                                width,
                                backgroundColor: bgColor,
                              }}
                            />
                          );
                        })()}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedDate && !isMobile && (
              <div className="mt-4 border-t border-border pt-4">
                {renderDayDetailContent()}
              </div>
            )}

            <Sheet open={showDayDetail && isMobile} onOpenChange={(open) => {
              setShowDayDetail(open);
              if (!open) setSelectedDate(null);
            }}>
              <SheetContent side="bottom" className="h-[70vh] overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>
                    {selectedDate && format(new Date(selectedDate + 'T00:00:00'), 'EEEE, MMM d')}
                  </SheetTitle>
                </SheetHeader>
                <div className="mt-4">
                  {renderDayDetailContent()}
                </div>
              </SheetContent>
            </Sheet>
          </>
        )}

        {viewMode === 'list' && (
          <div className="space-y-6">
            {Object.entries(
              outcomes
                .filter((o) => o.status === 'active')
                .reduce((acc, outcome) => {
                  const weekKey = format(
                    startOfWeek(new Date(outcome.date + 'T00:00:00')),
                    'yyyy-MM-dd'
                  );
                  if (!acc[weekKey]) acc[weekKey] = [];
                  acc[weekKey].push(outcome);
                  return acc;
                }, {} as Record<string, Outcome[]>)
            ).map(([weekStart, weekOutcomes]) => (
              <section key={weekStart}>
                <h3 className="mb-2 text-xs font-medium text-muted-foreground">
                  Week of {format(new Date(weekStart + 'T00:00:00'), 'MMM d')}
                </h3>
                <div className="space-y-1.5">
                  {weekOutcomes.map((o) => (
                    <button
                      key={o.id}
                      onClick={() => setSelectedOutcomeId(o.id)}
                      className="flex w-full items-center gap-3 border border-border/50 bg-card p-2.5 text-left hover:bg-card/80 min-h-[48px]"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-sm truncate">{o.title}</p>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {o.size} ({SIZE_CAPACITY[o.size]}%)
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {format(new Date(o.date + 'T00:00:00'), 'EEE, MMM d')} · {o.bucket}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}
            {outcomes.filter((o) => o.status === 'active').length === 0 && (
              <p className="text-center text-muted-foreground py-12">
                Nothing scheduled.
              </p>
            )}
          </div>
        )}
      </div>

      {selectedOutcome && (
        <OutcomeDetail
          outcome={selectedOutcome}
          onClose={() => setSelectedOutcomeId(null)}
        />
      )}
    </div>
  );
}
