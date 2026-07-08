import { useState, useEffect, useCallback, useRef } from 'react';
import { addDays, subDays, format, isToday, isTomorrow, parseISO } from 'date-fns';
import { useOutcomes, useUpdateOutcome } from '@/hooks/useOutcomes';
import { useConstraintMarkers } from '@/hooks/useConstraintMarkers';
import { useBuckets } from '@/hooks/useBuckets';
import { supabase } from '@/integrations/supabase/client';
import { Outcome } from '@/types';
import {
  normalizeDateKey,
  normalizeDedupeKey,
  resolveOutcomeRules,
  SchedulableOutcome,
} from '@/lib/outcomeRules';
import { calculateDayCapacity } from '@/lib/capacity';
import { DayColumn } from '@/components/DayColumn';
import { OutcomeDetail } from '@/components/OutcomeDetail';
import { ReschedulePrompt } from '@/components/ReschedulePrompt';
import { RescheduleBulkDialog } from '@/components/RescheduleBulkDialog';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronLeft, ChevronRight, CalendarIcon, RefreshCw } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { AppHeader } from '@/components/AppHeader';
import { FeedbackDialog } from '@/components/FeedbackDialog';
import { toast } from '@/hooks/use-toast';
import { DndContext, DragEndEvent, DragOverlay, useSensor, useSensors, PointerSensor, TouchSensor } from '@dnd-kit/core';
import { useSwipeable } from 'react-swipeable';
import { CreateOutcomeDialog } from '@/components/CreateOutcomeDialog';
import { Plus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UnifiedConstraintDialog } from '@/components/UnifiedConstraintDialog';

import { ConstraintMarker } from '@/types';

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface HomeViewProps {
  currentView: View;
  onViewChange: (view: View) => void;
}

export function HomeView({ currentView, onViewChange }: HomeViewProps) {
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<string | null>(null);
  const [windowStart, setWindowStart] = useState(new Date());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [mobileIndex, setMobileIndex] = useState(0);
  const [showReschedulePrompt, setShowReschedulePrompt] = useState(false);
  const [showRescheduleBulk, setShowRescheduleBulk] = useState(false);
  const [lastExecutedOutcomeId, setLastExecutedOutcomeId] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [constraintDialogState, setConstraintDialogState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    existingConstraint?: any; // Avoiding deep type import issues for now, or use ConstraintMarker
    defaultDate?: Date;
  }>({
    open: false,
    mode: 'create'
  });
  const isMobile = useIsMobile();
  const dailyGenerationRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 5,
      }
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const outcomeId = active.id as string;
    const targetDate = over.id as string;

    // Find original outcome data. Note: 'outcomes' has current window, Use 'allOutcomes' to be safe? 
    // Actually we only show visible outcomes, so finding in 'outcomes' or 'allOutcomes' works.
    const outcome = allOutcomes.find(o => o.id === outcomeId);
    if (!outcome) return;

    if (outcome.date !== targetDate) {
      await updateOutcome.mutateAsync({
        id: outcomeId,
        date: targetDate,
        dedupe_key: outcome.dedupe_key
      });
      toast({ title: "Moved to " + format(parseISO(targetDate), 'MMM d') });
    }
  };

  const swipeHandlers = useSwipeable({
    onSwipedLeft: () => handleNext(),
    onSwipedRight: () => handlePrevious(),
    trackMouse: false,
    preventScrollOnSwipe: true,
  });

  const today = new Date();

  // Calculate the date range for fetching data (extend a bit to cover navigation)
  const dateRange = {
    start: format(subDays(windowStart, 3), 'yyyy-MM-dd'),
    end: format(addDays(windowStart, 5), 'yyyy-MM-dd'),
  };

  const { data: outcomes = [], refetch: refetchOutcomes } = useOutcomes(dateRange);
  const { data: constraints = [] } = useConstraintMarkers(dateRange);
  const { data: buckets = [], isLoading: bucketsLoading } = useBuckets();
  const updateOutcome = useUpdateOutcome();

  // Get all outcomes for reschedule dialog (wider range)
  const { data: allOutcomes = [] } = useOutcomes({
    // Widen range to catch old executed outcomes for deduping
    start: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
    end: format(addDays(new Date(), 90), 'yyyy-MM-dd'),
  });
  const { data: allConstraints = [] } = useConstraintMarkers({
    start: format(subDays(new Date(), 7), 'yyyy-MM-dd'),
    end: format(addDays(new Date(), 90), 'yyyy-MM-dd'),
  });

  useEffect(() => {
    if (dailyGenerationRef.current) return;
    const dailyOutcomes = allOutcomes.filter(o => o.is_daily && o.status === 'active');
    if (dailyOutcomes.length === 0) return;

    dailyGenerationRef.current = true;

    const ensureDailyHorizon = async () => {
      // Don't run generation until buckets are completely loaded
      // This prevents "reviving" dead buckets if we check against an empty list
      if (buckets.length === 0 && !bucketsLoading) {
        // Safe to assume no buckets exist if loaded and empty
      } else if (bucketsLoading) {
        // Still loading, wait
        dailyGenerationRef.current = false; // Reset ref so we try again next render
        return;
      }

      try {
        const horizonDays = 14;
        const horizonDates = Array.from({ length: horizonDays }, (_, i) =>
          format(addDays(new Date(), i), 'yyyy-MM-dd')
        );

        const byKey = new Map<string, Outcome[]>();
        const templateByKey = new Map<string, Outcome>();
        const completedDatesByKey = new Map<string, Set<string>>();
        for (const outcome of allOutcomes) {
          // Check for both executed and abandoned to stop them from reappearing
          if (!outcome.is_daily || (outcome.status !== 'executed' && outcome.status !== 'abandoned')) continue;
          const key = outcome.dedupe_key || normalizeDedupeKey(outcome.title);
          const dateKey = normalizeDateKey(outcome.date);
          if (!completedDatesByKey.has(key)) {
            completedDatesByKey.set(key, new Set());
          }
          completedDatesByKey.get(key)!.add(dateKey);
        }
        for (const outcome of dailyOutcomes) {
          const key = outcome.dedupe_key || normalizeDedupeKey(outcome.title);
          if (!byKey.has(key)) {
            byKey.set(key, []);
          }
          byKey.get(key)!.push(outcome);
          if (!templateByKey.has(key) || outcome.date < templateByKey.get(key)!.date) {
            templateByKey.set(key, outcome);
          }
        }

        const proposedOutcomes: SchedulableOutcome[] = [];

        for (const [key, items] of byKey) {
          const template = templateByKey.get(key) || items[0];
          const existingDates = new Set(items.map(i => normalizeDateKey(i.date)));
          const completedDates = completedDatesByKey.get(key);
          if (completedDates) {
            completedDates.forEach(date => existingDates.add(date));
          }

          for (const date of horizonDates) {
            if (existingDates.has(date)) continue;
            proposedOutcomes.push({
              id: `daily-${key}-${date}`,
              title: template.title,
              date,
              size: template.size,
              is_daily: true,
              dedupe_key: key,
              dependency_ids: template.dependency_ids || [],
              dependency_mode: template.dependency_mode || 'after',
              checklist_items: template.checklist_items || [],
            });
          }
        }

        if (proposedOutcomes.length === 0) {
          return;
        }

        const resolved = resolveOutcomeRules({
          proposedOutcomes,
          existingScheduledOutcomes: allOutcomes,
          constraintMarkers: allConstraints,
        });

        const inserts = resolved.outcomes.map(outcome => {
          const template = templateByKey.get(outcome.dedupe_key || '') || dailyOutcomes[0];

          // Check weekday recurrence if defined
          if (template.recurrence_weekdays && template.recurrence_weekdays.length > 0) {
            const dateObj = parseISO(outcome.date);
            const dayOfWeek = dateObj.getDay(); // 0=Sun, 6=Sat
            if (!template.recurrence_weekdays.includes(dayOfWeek)) {
              return null; // Skip if not in allowed weekdays
            }
          }

          // Ensure bucket exists in current available buckets, otherwise default to Daily or Uncategorized
          let bucket = template?.bucket ?? 'Daily';
          if (buckets.length > 0 && !buckets.some(b => b.name === bucket)) {
            bucket = buckets.some(b => b.name === 'Daily') ? 'Daily' : buckets[0].name;
          }

          return {
            title: outcome.title,
            date: outcome.date,
            bucket,
            size: outcome.size,
            notes: template?.notes ?? null,
            is_daily: true,
            dedupe_key: outcome.dedupe_key || normalizeDedupeKey(outcome.title),
            dependency_ids: outcome.dependency_ids,
            dependency_mode: outcome.dependency_mode,
            recurrence_weekdays: template.recurrence_weekdays,
            // Copy checklist items from template for new instances
            checklist_items: template.checklist_items?.map(item => ({
              title: item.title,
              status: 'todo'
            }))
          };
        }).filter(Boolean); // Remove nulls from skipped weekdays

        if (inserts.length > 0) {
          // Get current user ID for inserts
          const { data: { session } } = await supabase.auth.getSession();
          const user_id = session?.user?.id;
          if (!user_id) {
            console.error('User must be authenticated to create daily outcomes');
            return;
          }

          const { data: inserted, error } = await supabase.from('outcomes').insert(
            inserts.map(({ checklist_items, recurrence_weekdays, ...rest }) => ({ ...rest, user_id }))
          ).select();

          if (error) throw error;

          // Insert checklist items for the new outcomes
          const checklistInserts = [];
          if (inserted && inserted.length > 0) {
            for (let i = 0; i < inserted.length; i++) {
              const newOutcome = inserted[i];
              const itemsRequest = inserts.find(ins => ins?.dedupe_key === newOutcome.dedupe_key && ins.date === newOutcome.date)?.checklist_items;

              if (itemsRequest && itemsRequest.length > 0) {
                for (const item of itemsRequest) {
                  checklistInserts.push({
                    outcome_id: newOutcome.id,
                    title: item.title,
                    status: 'todo'
                  });
                }
              }
            }
            if (checklistInserts.length > 0) {
              await supabase.from('checklist_items').insert(checklistInserts);
            }
          }

          await refetchOutcomes();
        }
      } finally {
        dailyGenerationRef.current = false;
      }
    };

    void ensureDailyHorizon();
  }, [allOutcomes, allConstraints, refetchOutcomes, buckets]);

  const days = [0, 1, 2].map((offset) => {
    const date = addDays(windowStart, offset);
    return calculateDayCapacity(date, outcomes, constraints);
  });

  const selectedOutcome = outcomes.find((o) => o.id === selectedOutcomeId);

  // Track when an outcome is executed to show reschedule prompt
  const handleOutcomeClose = useCallback(() => {
    const outcome = outcomes.find(o => o.id === selectedOutcomeId);
    if (outcome?.status === 'executed' || lastExecutedOutcomeId === selectedOutcomeId) {
      // Show reschedule prompt after execution
      setShowReschedulePrompt(true);
      // Auto-dismiss after 10 seconds
      setTimeout(() => setShowReschedulePrompt(false), 10000);
    }
    setSelectedOutcomeId(null);
    setLastExecutedOutcomeId(null);
  }, [outcomes, selectedOutcomeId, lastExecutedOutcomeId]);

  // Handle bulk reschedule
  const handleBulkReschedule = async (updates: { id: string; newDate: string; dedupe_key?: string | null }[]) => {
    for (const update of updates) {
      await updateOutcome.mutateAsync({
        id: update.id,
        date: update.newDate,
        dedupe_key: update.dedupe_key,
      });
    }
    toast({ title: `Rescheduled ${updates.length} outcomes.` });
    await refetchOutcomes();
  };

  const handlePrevious = () => {
    if (isMobile) {
      if (mobileIndex > 0) {
        setMobileIndex(mobileIndex - 1);
      } else {
        setWindowStart(subDays(windowStart, 3));
        setMobileIndex(2);
      }
    } else {
      setWindowStart(subDays(windowStart, 3));
    }
  };

  const handleNext = () => {
    if (isMobile) {
      if (mobileIndex < 2) {
        setMobileIndex(mobileIndex + 1);
      } else {
        setWindowStart(addDays(windowStart, 3));
        setMobileIndex(0);
      }
    } else {
      setWindowStart(addDays(windowStart, 3));
    }
  };

  const handleJumpToDate = (date: Date | undefined) => {
    if (date) {
      setWindowStart(date);
      setMobileIndex(0);
      setDatePickerOpen(false);
    }
  };

  const handleJumpToToday = () => {
    setWindowStart(new Date());
    setMobileIndex(0);
  };

  // Check if we're showing the current "today" window
  const isShowingToday = isToday(windowStart) ||
    (windowStart <= today && addDays(windowStart, 2) >= today);

  // Mobile dot indicators
  const MobileDots = () => (
    <div className="flex justify-center gap-2 py-2 md:hidden">
      {[0, 1, 2].map((i) => (
        <button
          key={i}
          onClick={() => setMobileIndex(i)}
          className={cn(
            'relative h-10 w-10 rounded-full transition-transform duration-150 ease-out after:absolute after:left-1/2 after:top-1/2 after:h-2 after:w-2 after:-translate-x-1/2 after:-translate-y-1/2 after:rounded-full motion-reduce:transition-none',
            mobileIndex === i ? 'after:bg-primary' : 'after:bg-muted-foreground/30'
          )}
          aria-label={`Go to day ${i + 1}`}
        />
      ))}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20 md:pb-4">
      <AppHeader currentView={currentView} onViewChange={onViewChange} hideFeedback>
        <div className="flex items-center justify-between w-full md:w-auto md:justify-end gap-1 md:gap-2">
          {/* 1. Feedback */}
          <FeedbackDialog />

          {/* 2. Reschedule button */}
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setShowRescheduleBulk(true)}
            className="text-muted-foreground hover:text-foreground"
            title="Reschedule"
          >
            <RefreshCw className="h-5 w-5 md:h-4 md:w-4" />
            <span className="sr-only">Reschedule</span>
          </Button>

          <div className="w-px h-5 bg-border/50 mx-1 hidden sm:block" />


          {/* 3. Calendar Group - Squeezed together */}
          <div className="flex items-center gap-0">
            <Button
              variant="ghost"
              onClick={handlePrevious}
              aria-label="Previous 3 days"
              className="h-10 w-10 p-0"
            >
              <ChevronLeft className="h-5 w-5 md:h-4 md:w-4" />
            </Button>

            {!isShowingToday && (
                <Button
                  variant="ghost"
                  onClick={handleJumpToToday}
                  className="h-10 min-w-[3rem] px-2 text-xs text-muted-foreground"
                >
                Today
              </Button>
            )}

            <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button variant="ghost" aria-label="Open date picker" className="h-10 w-10 p-0">
                  <CalendarIcon className="h-5 w-5 md:h-4 md:w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="center">
                <Calendar
                  mode="single"
                  selected={windowStart}
                  onSelect={handleJumpToDate}
                  initialFocus
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>

            <Button
              variant="ghost"
              onClick={handleNext}
              aria-label="Next 3 days"
              className="h-10 w-10 p-0"
            >
              <ChevronRight className="h-5 w-5 md:h-4 md:w-4" />
            </Button>
          </div>

          {/* 4. Add Button */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="secondary"
                aria-label="Open add menu"
                className="h-10 gap-1"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Add</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setCreateDialogOpen(true)}>
                New Outcome
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setConstraintDialogState({
                open: true,
                mode: 'create',
                defaultDate: isShowingToday ? new Date() : windowStart
              })}>
                Block Time
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </AppHeader>

      {/* Mobile: Single day view with dots */}
      <main className="flex flex-1 flex-col p-3 md:hidden" {...swipeHandlers}>
        <MobileDots />
        <div className="flex-1">
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <DayColumn
              dayCapacity={days[mobileIndex]}
              onOutcomeClick={setSelectedOutcomeId}
            />
          </DndContext>
        </div>
      </main>

      {/* Desktop: 3-column layout with max-width */}
      <main className="hidden flex-1 gap-6 px-6 py-4 md:flex mx-auto w-full max-w-7xl">
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          {days.map((day) => (
            <DayColumn
              key={day.date}
              dayCapacity={day}
              onOutcomeClick={setSelectedOutcomeId}
            />
          ))}
        </DndContext>
      </main>

      {/* Floating Create Button (Mobile position fixed bottom right, desktop in header?) */}
      {/* User asked for "button on home screen". A generic FAB is good. */}
      {/* But check header implementation below outcomes. */}

      {/* Create Outcome Dialog */}
      <CreateOutcomeDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        defaultDate={isShowingToday ? new Date() : windowStart}
      />

      <UnifiedConstraintDialog
        open={constraintDialogState.open}
        onOpenChange={(open) => setConstraintDialogState(prev => ({ ...prev, open }))}
        mode={constraintDialogState.mode}
        defaultDate={constraintDialogState.defaultDate ? format(constraintDialogState.defaultDate, 'yyyy-MM-dd') : undefined}
        existingConstraint={constraintDialogState.existingConstraint}
      />

      {selectedOutcome && (
        <OutcomeDetail
          outcome={selectedOutcome}
          onClose={handleOutcomeClose}
        />
      )}

      {/* Reschedule Prompt - shown after execution */}
      {showReschedulePrompt && (
        <ReschedulePrompt
          onReschedule={() => {
            setShowReschedulePrompt(false);
            setShowRescheduleBulk(true);
          }}
          onDismiss={() => setShowReschedulePrompt(false)}
        />
      )}

      {/* Bulk Reschedule Dialog */}
      <RescheduleBulkDialog
        open={showRescheduleBulk}
        onOpenChange={setShowRescheduleBulk}
        outcomes={allOutcomes}
        constraintMarkers={allConstraints}
        onConfirm={handleBulkReschedule}
      />
    </div>
  );
}
