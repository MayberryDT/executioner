import { Button } from '@/components/ui/button';
import { RefreshCw, X } from 'lucide-react';

interface ReschedulePromptProps {
  onReschedule: () => void;
  onDismiss: () => void;
}

/**
 * Compact prompt shown after executing an outcome
 * Offers manual reschedule flow
 */
export function ReschedulePrompt({ onReschedule, onDismiss }: ReschedulePromptProps) {
  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 shadow-lg md:bottom-20">
      <span className="text-sm text-muted-foreground mr-1">Rebalance schedule?</span>
      <Button
        size="sm"
        variant="secondary"
        onClick={onReschedule}
        className="h-10 gap-1.5"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Reschedule
      </Button>
      <Button
        size="icon"
        variant="ghost"
        onClick={onDismiss}
        className="h-10 w-10"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
