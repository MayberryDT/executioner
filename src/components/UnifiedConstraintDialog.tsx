import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { ConstraintMarker } from '@/types';
import { useCreateConstraintMarker, useUpdateConstraintMarker, useDeleteConstraintMarker } from '@/hooks/useConstraintMarkers';
import { toast } from '@/hooks/use-toast';

interface UnifiedConstraintDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    mode: 'create' | 'edit';
    defaultDate?: string; // YYYY-MM-DD
    existingConstraint?: ConstraintMarker;
}

export function UnifiedConstraintDialog({
    open,
    onOpenChange,
    mode,
    defaultDate,
    existingConstraint
}: UnifiedConstraintDialogProps) {
    const [title, setTitle] = useState('');
    const [startDate, setStartDate] = useState<Date | undefined>(undefined);
    const [endDate, setEndDate] = useState<Date | undefined>(undefined);
    const [capacity, setCapacity] = useState('0');
    const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>([]);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const weekdays = [
        { short: 'S', label: 'Sunday' },
        { short: 'M', label: 'Monday' },
        { short: 'T', label: 'Tuesday' },
        { short: 'W', label: 'Wednesday' },
        { short: 'T', label: 'Thursday' },
        { short: 'F', label: 'Friday' },
        { short: 'S', label: 'Saturday' },
    ];

    const createConstraint = useCreateConstraintMarker();
    const updateConstraint = useUpdateConstraintMarker();
    const deleteConstraint = useDeleteConstraintMarker();

    // Reset or Load form data
    useEffect(() => {
        if (open) {
            setDeleteConfirmOpen(false);
            if (mode === 'edit' && existingConstraint) {
                setTitle(existingConstraint.title);
                setStartDate(parseISO(existingConstraint.start_date));
                setEndDate(existingConstraint.end_date ? parseISO(existingConstraint.end_date) : undefined);
                setCapacity(existingConstraint.capacity_percent.toString());
                setRecurrenceWeekdays(existingConstraint.recurrence_weekdays ?? []);
            } else {
                // Create mode
                setTitle('');
                const initialDate = defaultDate ? parseISO(defaultDate) : new Date();
                setStartDate(initialDate);
                setEndDate(undefined);
                setCapacity('0');
                setRecurrenceWeekdays([]);
            }
        }
    }, [open, mode, existingConstraint, defaultDate]);

    const handleSubmit = async () => {
        if (!title.trim()) {
            toast({ title: "Title is required", variant: "destructive" });
            return;
        }
        if (!startDate) {
            toast({ title: "Start date is required", variant: "destructive" });
            return;
        }

        const formattedStart = format(startDate, 'yyyy-MM-dd');
        const formattedEnd = endDate ? format(endDate, 'yyyy-MM-dd') : null;
        const capacityInt = parseInt(capacity);
        const recurrenceType = recurrenceWeekdays.length > 0 ? 'weekly' : null;
        const finalWeekdays = recurrenceWeekdays.length > 0 ? recurrenceWeekdays : null;

        try {
            if (mode === 'create') {
                createConstraint.mutate({
                    title: title.trim(),
                    start_date: formattedStart,
                    end_date: formattedEnd,
                    capacity_percent: capacityInt,
                    recurrence_type: recurrenceType,
                    recurrence_weekdays: finalWeekdays
                }, {
                    onSuccess: () => {
                        toast({ title: "Block created" });
                        onOpenChange(false);
                    }
                });
            } else if (mode === 'edit' && existingConstraint) {
                updateConstraint.mutate({
                    id: existingConstraint.id,
                    title: title.trim(),
                    start_date: formattedStart,
                    end_date: formattedEnd,
                    capacity_percent: capacityInt,
                    recurrence_type: recurrenceType,
                    recurrence_weekdays: finalWeekdays
                }, {
                    onSuccess: () => {
                        toast({ title: "Block updated" });
                        onOpenChange(false);
                    }
                });
            }
        } catch (error) {
            console.error("Failed to save constraint", error);
            toast({ title: "Failed to save", variant: "destructive" });
        }
    };

    const handleDelete = async () => {
        if (!existingConstraint) return;
        deleteConstraint.mutate(existingConstraint.id, {
            onSuccess: () => {
                toast({ title: "Block deleted" });
                onOpenChange(false);
            }
        });
    };

    const handleDeleteInstance = async () => {
        if (!existingConstraint || !defaultDate) return;

        const currentExcluded = existingConstraint.excluded_dates || [];
        // Prevent adding duplicate dates
        if (currentExcluded.includes(defaultDate)) {
            onOpenChange(false);
            return;
        }

        const newExcluded = [...currentExcluded, defaultDate];

        updateConstraint.mutate({
            id: existingConstraint.id,
            excluded_dates: newExcluded
        }, {
            onSuccess: () => {
                toast({ title: "This instance removed" });
                onOpenChange(false);
            }
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px] z-[10050]">
                <DialogHeader>
                    <DialogTitle>{mode === 'create' ? 'Block Time' : 'Edit Block'}</DialogTitle>
                    <DialogDescription>
                        Block execution capacity for a day or date range.
                    </DialogDescription>
                </DialogHeader>

                {!deleteConfirmOpen ? (
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Reason / Title</label>
                            <Input
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Vacation, Holiday, Busy..."
                                autoFocus
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Start Date</label>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant={"outline"}
                                            className={cn(
                                                "w-full justify-start text-left font-normal",
                                                !startDate && "text-muted-foreground"
                                            )}
                                        >
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {startDate ? format(startDate, "MMM d") : <span>Pick date</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0 z-[10060]" align="start">
                                        <Calendar
                                            mode="single"
                                            selected={startDate}
                                            onSelect={setStartDate}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium">End Date (Opt)</label>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant={"outline"}
                                            className={cn(
                                                "w-full justify-start text-left font-normal",
                                                !endDate && "text-muted-foreground"
                                            )}
                                        >
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {endDate ? format(endDate, "MMM d") : <span>1 Day</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0 z-[10060]" align="start">
                                        <Calendar
                                            mode="single"
                                            selected={endDate}
                                            onSelect={setEndDate}
                                            disabled={(date) => startDate ? date < startDate : false}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Block Intensity</label>
                            <Select value={capacity} onValueChange={setCapacity}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="z-[10060]">
                                    <SelectItem value="0">100% Blocked (Full Day)</SelectItem>
                                    <SelectItem value="25">75% Blocked (Heavy)</SelectItem>
                                    <SelectItem value="50">50% Blocked (Medium)</SelectItem>
                                    <SelectItem value="75">25% Blocked (Light)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Recurring Days (Optional)</label>
                            <div className="flex justify-between gap-1">
                                {weekdays.map((day, i) => (
                                    <Button
                                        key={day.label}
                                        type="button"
                                        variant={recurrenceWeekdays.includes(i) ? "default" : "outline"}
                                        size="sm"
                                        aria-label={`Toggle recurring ${day.label}`}
                                        aria-pressed={recurrenceWeekdays.includes(i)}
                                        className={cn(
                                            "h-10 w-10 p-0 text-xs",
                                            recurrenceWeekdays.includes(i) ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                                        )}
                                        onClick={() => {
                                            setRecurrenceWeekdays(prev =>
                                                prev.includes(i)
                                                    ? prev.filter(d => d !== i)
                                                    : [...prev, i].sort()
                                            );
                                        }}
                                    >
                                        {day.short}
                                    </Button>
                                ))}
                            </div>
                            <p className="text-[10px] text-muted-foreground">Select days for this block to recur on within the date range.</p>
                        </div>
                    </div>
                ) : (
                    <div className="py-6 text-center space-y-2">
                        <p className="font-medium text-destructive">Delete this block?</p>
                        <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
                    </div>
                )}

                <DialogFooter className="gap-2 sm:justify-between">
                    {!deleteConfirmOpen ? (
                        <>
                            <div className="flex gap-2">
                                {mode === 'edit' && (
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="icon"
                                        aria-label="Delete block"
                                        onClick={() => setDeleteConfirmOpen(true)}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                            <div className="flex gap-2">
                                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                                    Cancel
                                </Button>
                                <Button type="button" onClick={handleSubmit}>
                                    {mode === 'create' ? 'Block Day' : 'Save Changes'}
                                </Button>
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col-reverse sm:flex-row gap-2 w-full sm:justify-end">
                            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setDeleteConfirmOpen(false)}
                                    className="w-full sm:w-auto mt-2 sm:mt-0"
                                >
                                    Cancel
                                </Button>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                                {existingConstraint && defaultDate && (
                                    (existingConstraint.recurrence_weekdays?.length ?? 0) > 0 ||
                                    (existingConstraint.end_date && existingConstraint.end_date !== existingConstraint.start_date)
                                ) ? (
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={handleDeleteInstance}
                                        className="w-full sm:w-auto"
                                    >
                                        Delete Instance
                                    </Button>
                                ) : null}

                                <Button
                                    type="button"
                                    variant="destructive"
                                    onClick={handleDelete}
                                    className="w-full sm:w-auto"
                                >
                                    {existingConstraint && (existingConstraint.recurrence_weekdays?.length ?? 0) > 0
                                        ? "Delete Series"
                                        : (existingConstraint?.end_date && existingConstraint.end_date !== existingConstraint.start_date)
                                            ? "Delete All Days"
                                            : "Delete"}
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog >
    );
}
