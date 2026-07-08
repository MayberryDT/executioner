import { format, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { PlanPreview, PlanPreviewOutcome, PlanPreviewEditedOutcome } from '@/stores/brainDumpSessionStore';
import { getEffectiveCapacity } from '@/lib/scheduling';
import { OutcomeSize, SIZE_CAPACITY, normalizeOutcomeSize } from '@/types';

interface PlanPreviewEditorProps {
    selectedOutcome: PlanPreviewOutcome | PlanPreviewEditedOutcome | null;
    isEdited: boolean;
    onUpdateOutcomeDate: (id: string, newDate: string) => void;
    onUpdateEditedOutcomeDate: (id: string, newDate: string) => void;
}

export function PlanPreviewEditor({
    selectedOutcome,
    isEdited,
    onUpdateOutcomeDate,
    onUpdateEditedOutcomeDate,
}: PlanPreviewEditorProps) {
    if (!selectedOutcome) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-6">
                <p>Select an item to view schedule details</p>
            </div>
        );
    }

    // Safe cast for display properties
    const title = selectedOutcome.title;

    // Logic to determine current date
    const currentDate = isEdited
        ? (selectedOutcome as PlanPreviewEditedOutcome).proposedDate
        : (selectedOutcome as PlanPreviewOutcome).date;

    const handleDateSelect = (date: Date | undefined) => {
        if (!date) return;
        const dateStr = format(date, 'yyyy-MM-dd');
        if (isEdited) {
            onUpdateEditedOutcomeDate(selectedOutcome.id, dateStr);
        } else {
            onUpdateOutcomeDate(selectedOutcome.id, dateStr);
        }
    };

    return (
        <div className="h-full overflow-y-auto w-full">
            <div className="space-y-6">
                <div>
                    <h3 className="font-semibold text-lg">Schedule Details</h3>
                    <p className="text-sm text-foreground/80 mt-1">{title}</p>
                </div>

                {/* Both New and Edited outcomes have size/bucket in our store definition */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="bg-secondary/20 p-2 border border-border/50">
                        <span className="block text-muted-foreground uppercase tracking-wider mb-1">Bucket</span>
                        {selectedOutcome.bucket || 'None'}
                    </div>
                    <div className="bg-secondary/20 p-2 border border-border/50">
                        <span className="block text-muted-foreground uppercase tracking-wider mb-1">Size</span>
                        {(() => {
                            const size = normalizeOutcomeSize(selectedOutcome.size);
                            const percentage = SIZE_CAPACITY[size];

                            return `${size} (${percentage}%)`;
                        })()}
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="text-sm font-medium">Scheduled Date</label>
                    <div className="border border-border/50 bg-card p-4 flex justify-center">
                        <Calendar
                            mode="single"
                            selected={currentDate ? new Date(currentDate) : undefined}
                            onSelect={handleDateSelect}
                            className="rounded-md border-0"
                        />
                    </div>
                    <p className="text-xs text-muted-foreground text-center">
                        Select a new date to move this outcome.
                    </p>
                </div>
            </div>
        </div>
    );
}
