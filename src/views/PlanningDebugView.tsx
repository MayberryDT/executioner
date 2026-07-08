import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { getPlanningRuns, clearPlanningRuns, PlanningRun, OutcomeDebugInfo } from '@/stores/planningDebugStore';
import { Button } from '@/components/ui/button';
import { AppHeader } from '@/components/AppHeader';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PlanningDebugViewProps {
  onBack: () => void;
}

export function PlanningDebugView({ onBack }: PlanningDebugViewProps) {
  const [runs, setRuns] = useState<PlanningRun[]>([]);
  const [expandedRun, setExpandedRun] = useState<string | null>(null);

  useEffect(() => {
    setRuns(getPlanningRuns());
  }, []);

  const handleClear = () => {
    clearPlanningRuns();
    setRuns([]);
  };

  const toggleRun = (runId: string) => {
    setExpandedRun(expandedRun === runId ? null : runId);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background pb-24 md:pb-20">
      <AppHeader>
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            ← Back
          </button>
          <span className="text-muted-foreground">/</span>
          <p className="text-xs text-muted-foreground md:text-sm">
            Planning Debug
          </p>
        </div>
      </AppHeader>

      <main className="flex-1 p-3 md:p-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xs font-medium uppercase text-muted-foreground">
            Recent Runs ({runs.length})
          </h2>
          {runs.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClear}
              className="h-7 text-xs text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="mr-1 h-3 w-3" />
              Clear
            </Button>
          )}
        </div>

        {runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No planning runs recorded. Run a Brain Dump to see debug info here.
          </p>
        ) : (
          <div className="space-y-2">
            {runs.map((run) => (
              <div
                key={run.id}
                className="border border-border/50 bg-card"
              >
                <button
                  onClick={() => toggleRun(run.id)}
                  className="flex w-full items-center justify-between p-3 text-left"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{format(new Date(run.timestamp), 'MMM d, HH:mm')}</span>
                      <span>•</span>
                      <span>{run.totalProposed} proposed</span>
                      {run.totalSuppressed > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-amber-500">{run.totalSuppressed} suppressed</span>
                        </>
                      )}
                      {run.totalDownscoped > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-blue-500">{run.totalDownscoped} downscoped</span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm">
                      {run.inputPreview}
                    </p>
                  </div>
                  {expandedRun === run.id ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                </button>

                {expandedRun === run.id && (
                  <div className="border-t border-border/30 p-3">
                    {run.outcomes.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No outcomes in this run</p>
                    ) : (
                      <div className="space-y-3">
                        {run.outcomes.map((outcome, i) => (
                          <OutcomeDebugCard key={i} outcome={outcome} />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function OutcomeDebugCard({ outcome }: { outcome: OutcomeDebugInfo }) {
  const wasModified =
    outcome.candidateTitle !== outcome.finalTitle ||
    outcome.shaping.originalSize !== outcome.shaping.finalSize ||
    outcome.shaping.originalChecklistLen !== outcome.shaping.finalChecklistLen;

  return (
    <div className={cn(
      "rounded border p-2 text-xs",
      outcome.flags.suppressedDueToRecentAbandon
        ? "border-amber-500/30 bg-amber-500/5"
        : outcome.flags.downscoped
          ? "border-blue-500/30 bg-blue-500/5"
          : "border-border/30"
    )}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-medium">
            {outcome.finalTitle}
            {outcome.flags.suppressedDueToRecentAbandon && (
              <span className="ml-2 text-amber-500">[SUPPRESSED]</span>
            )}
          </p>
          {outcome.candidateTitle !== outcome.finalTitle && (
            <p className="mt-0.5 text-muted-foreground line-through">
              {outcome.candidateTitle}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right text-muted-foreground">
          <span>{outcome.bucket}</span>
          <span className="ml-2">{outcome.scheduledDate || 'deferred'}</span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span>Matches: {outcome.similarityMatchesCount}</span>
        <span>
          Exec: {outcome.executedMatchesCount} ({(outcome.executedRate * 100).toFixed(0)}%)
        </span>
        <span>
          Aband: {outcome.abandonedMatchesCount} ({(outcome.abandonedRate * 100).toFixed(0)}%)
        </span>
      </div>

      {wasModified && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          <span>
            Size: {outcome.shaping.originalSize} → {outcome.shaping.finalSize}
          </span>
          <span>
            Checklist: {outcome.shaping.originalChecklistLen} → {outcome.shaping.finalChecklistLen}
          </span>
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-1">
        {outcome.flags.operatorPattern && (
          <span className="rounded bg-secondary/50 px-1.5 py-0.5">operator</span>
        )}
        {outcome.flags.downscoped && (
          <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-400">downscoped</span>
        )}
        {outcome.flags.suppressedDueToRecentAbandon && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-400">suppressed</span>
        )}
      </div>

      {outcome.topMatchedTitles.length > 0 && (
        <div className="mt-2 border-t border-border/20 pt-2">
          <p className="mb-1 text-muted-foreground">Top matches:</p>
          <ul className="space-y-0.5 text-muted-foreground">
            {outcome.topMatchedTitles.map((title, i) => (
              <li key={i} className="truncate">• {title}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
