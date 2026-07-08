import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useBuckets } from '@/hooks/useBuckets';
import { useCreateOutcome } from '@/hooks/useOutcomes';
import { parseISO, format, addDays } from 'date-fns';
import { OutcomeSize, SIZE_CAPACITY } from '@/types';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';

interface CreateOutcomeDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    defaultDate?: Date;
}

export function CreateOutcomeDialog({ open, onOpenChange, defaultDate = new Date() }: CreateOutcomeDialogProps) {
    const [title, setTitle] = useState('');
    const [date, setDate] = useState<Date>(defaultDate);
    const [size, setSize] = useState<OutcomeSize>('S');
    const [bucket, setBucket] = useState('');
    const [notes, setNotes] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { data: buckets = [] } = useBuckets();
    const createOutcome = useCreateOutcome();

    // Reset form when opening
    useEffect(() => {
        if (open) {
            setTitle('');
            setDate(defaultDate);
            setSize('S');
            setNotes('');
            // Default bucket to first available or "Daily"
            if (buckets.length > 0) {
                const daily = buckets.find(b => b.name === 'Daily');
                setBucket(daily ? 'Daily' : buckets[0].name);
            }
        }
    }, [open, defaultDate, buckets]);

    const handleSubmit = async () => {
        if (!title.trim() || !bucket) return;

        setIsSubmitting(true);
        try {
            await createOutcome.mutateAsync({
                title: title.trim(),
                date: format(date, 'yyyy-MM-dd'),
                size,
                bucket,
                notes: notes.trim() || undefined,
            });

            toast({ title: 'Outcome created' });
            onOpenChange(false);
        } catch (error) {
            console.error('Failed to create outcome:', error);
            toast({ title: 'Failed to create outcome', variant: 'destructive' });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Create Outcome</DialogTitle>
                    <DialogDescription>
                        Create a scheduled outcome for the selected day.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium">Title</label>
                        <Input
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="What needs to be done?"
                            autoFocus
                            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Date</label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant={"outline"}
                                        className={cn(
                                            "w-full justify-start text-left font-normal",
                                            !date && "text-muted-foreground"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {date ? format(date, "MMM d") : <span>Pick a date</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                        mode="single"
                                        selected={date}
                                        onSelect={(d) => d && setDate(d)}
                                        initialFocus
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Size</label>
                            <Select value={size} onValueChange={(v) => setSize(v as OutcomeSize)}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="XS">Extra Small (5-30m)</SelectItem>
                                    <SelectItem value="S">Small (30-90m)</SelectItem>
                                    <SelectItem value="M">Medium (2-4h)</SelectItem>
                                    <SelectItem value="L">Large (4-8h)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium">Bucket</label>
                        <Select value={bucket} onValueChange={setBucket}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select bucket" />
                            </SelectTrigger>
                            <SelectContent>
                                {buckets.map((b) => (
                                    <SelectItem key={b.id} value={b.name}>
                                        {b.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium">Notes (optional)</label>
                        <Textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Add details..."
                            className="resize-none"
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button onClick={handleSubmit} disabled={!title.trim() || !bucket || isSubmitting || createOutcome.isPending}>
                        Create
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
