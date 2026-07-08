import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Check, X, ChevronUp, ChevronDown } from 'lucide-react';
import { DraftOutcome } from '@/stores/brainDumpSessionStore';
import { OutcomeSize, SIZE_CAPACITY } from '@/types';

interface ReviewDraftsEditorProps {
    selectedOutcome: DraftOutcome | undefined;
    outcomes: DraftOutcome[];
    onUpdateOutcome: (id: string, updates: Partial<DraftOutcome>) => void;
}

export function ReviewDraftsEditor({ selectedOutcome, outcomes, onUpdateOutcome }: ReviewDraftsEditorProps) {
    if (!selectedOutcome) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-6">
                <p>Select an outcome to view details</p>
            </div>
        );
    }

    const updateChecklistItem = (index: number, value: string) => {
        const checklist = [...(selectedOutcome.checklist ?? [])];
        checklist[index] = value;
        onUpdateOutcome(selectedOutcome.id, { checklist });
    };

    const moveChecklistItem = (index: number, direction: -1 | 1) => {
        const checklist = [...(selectedOutcome.checklist ?? [])];
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= checklist.length) return;
        [checklist[index], checklist[targetIndex]] = [checklist[targetIndex], checklist[index]];
        onUpdateOutcome(selectedOutcome.id, { checklist });
    };

    const addChecklistItem = () => {
        const checklist = [...(selectedOutcome.checklist ?? []), ''];
        onUpdateOutcome(selectedOutcome.id, { checklist });
    };

    const removeChecklistItem = (index: number) => {
        const checklist = (selectedOutcome.checklist ?? []).filter((_, i) => i !== index);
        onUpdateOutcome(selectedOutcome.id, { checklist });
    };

    return (
        <div className="h-full overflow-y-auto w-full">
            <div className="space-y-6">
                <div>
                    <h3 className="font-semibold text-lg flex items-center gap-2">
                        Edit Outcome
                        {selectedOutcome.status === 'accepted' && <span className="text-xs bg-primary/10 text-primary px-2 py-0.5">Accepted</span>}
                        {selectedOutcome.status === 'discarded' && <span className="text-xs bg-destructive/10 text-destructive px-2 py-0.5">Discarded</span>}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">ID: {selectedOutcome.id.slice(0, 8)}</p>
                </div>

                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium">Title</label>
                        <Input
                            value={selectedOutcome.title}
                            onChange={(e) => onUpdateOutcome(selectedOutcome.id, { title: e.target.value })}
                            className="bg-background"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Bucket</label>
                            <Input
                                value={selectedOutcome.bucket}
                                onChange={(e) => onUpdateOutcome(selectedOutcome.id, { bucket: e.target.value })}
                                className="bg-background"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Size</label>
                            <Select
                                value={selectedOutcome.size}
                                onValueChange={(value) =>
                                    onUpdateOutcome(selectedOutcome.id, { size: value as OutcomeSize })
                                }
                            >
                                <SelectTrigger className="bg-background">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="XS">XS (5%)</SelectItem>
                                    <SelectItem value="S">S (10%)</SelectItem>
                                    <SelectItem value="M">M (25%)</SelectItem>
                                    <SelectItem value="L">L (50%)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {selectedOutcome.date && (
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Suggested Date</label>
                            <Input
                                type="date"
                                value={selectedOutcome.date}
                                onChange={(e) => onUpdateOutcome(selectedOutcome.id, { date: e.target.value })}
                                className="bg-background"
                            />
                        </div>
                    )}

                    <div className="space-y-2">
                        <label className="text-sm font-medium">Notes</label>
                        <Textarea
                            value={selectedOutcome.notes ?? ''}
                            onChange={(e) => onUpdateOutcome(selectedOutcome.id, { notes: e.target.value })}
                            className="min-h-[100px] bg-background font-mono text-xs"
                        />
                    </div>

                    <div className="border-t border-border/50 pt-4 space-y-4">
                        <div className="flex items-center justify-between">
                            <label className="text-sm font-medium">Daily Recurrence</label>
                            <Switch
                                checked={selectedOutcome.is_daily}
                                onCheckedChange={(c) => onUpdateOutcome(selectedOutcome.id, { is_daily: c })}
                            />
                        </div>
                        {selectedOutcome.is_daily && (
                            <div className="space-y-2">
                                <label className="text-xs text-muted-foreground">Dedupe Key</label>
                                <Input
                                    value={selectedOutcome.dedupe_key ?? ''}
                                    onChange={(e) => onUpdateOutcome(selectedOutcome.id, { dedupe_key: e.target.value })}
                                    className="h-10 bg-background"
                                />
                            </div>
                        )}
                    </div>

                    <div className="border-t border-border/50 pt-4 space-y-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Dependency Mode</label>
                            <Select
                                value={selectedOutcome.dependency_mode}
                                onValueChange={(value) =>
                                    onUpdateOutcome(selectedOutcome.id, { dependency_mode: value as DraftOutcome['dependency_mode'] })
                                }
                            >
                                <SelectTrigger className="h-10 bg-background">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="after">After</SelectItem>
                                    <SelectItem value="sameOrAfter">Same or After</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Dependencies</label>
                            <Select
                                value=""
                                onValueChange={(value) => {
                                    if (!value) return;
                                    if (selectedOutcome.dependency_ids.includes(value)) return;
                                    onUpdateOutcome(selectedOutcome.id, {
                                        dependency_ids: [...selectedOutcome.dependency_ids, value],
                                    });
                                }}
                            >
                                <SelectTrigger className="h-10 bg-background">
                                    <SelectValue placeholder="Add dependency..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {outcomes.filter(o => o.id !== selectedOutcome.id).map((candidate) => (
                                        <SelectItem
                                            key={candidate.id}
                                            value={candidate.id}
                                            disabled={selectedOutcome.dependency_ids.includes(candidate.id)}
                                        >
                                            {candidate.title}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <div className="space-y-1">
                                {selectedOutcome.dependency_ids.map(depId => {
                                    const dep = outcomes.find(o => o.id === depId);
                                    return (
                                        <div key={depId} className="flex items-center justify-between text-xs bg-secondary/50 p-2 border border-border/50">
                                            <span className="truncate">{dep?.title || depId}</span>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-10 w-10"
                                                onClick={() => onUpdateOutcome(selectedOutcome.id, {
                                                    dependency_ids: selectedOutcome.dependency_ids.filter(id => id !== depId)
                                                })}
                                            >
                                                <X className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="border-t border-border/50 pt-4 space-y-2">
                        <label className="text-sm font-medium">Checklist</label>
                        <div className="space-y-2">
                            {(selectedOutcome.checklist ?? []).map((item, index) => (
                                <div
                                    key={`${selectedOutcome.id}-check-${index}`}
                                    className="flex items-center gap-2"
                                >
                                    <Input
                                        value={item}
                                        onChange={(e) => updateChecklistItem(index, e.target.value)}
                                        className="h-10 flex-1 bg-background"
                                    />
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => moveChecklistItem(index, -1)}
                                            className="flex h-10 w-10 items-center justify-center border border-border/50 text-muted-foreground transition-[background-color,color] duration-150 ease-out hover:bg-secondary/50 hover:text-foreground motion-reduce:transition-none"
                                        >
                                            <ChevronUp className="h-3 w-3" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => moveChecklistItem(index, 1)}
                                            className="flex h-10 w-10 items-center justify-center border border-border/50 text-muted-foreground transition-[background-color,color] duration-150 ease-out hover:bg-secondary/50 hover:text-foreground motion-reduce:transition-none"
                                        >
                                            <ChevronDown className="h-3 w-3" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeChecklistItem(index)}
                                            className="flex h-10 w-10 items-center justify-center border border-border/50 text-muted-foreground transition-[background-color,color] duration-150 ease-out hover:bg-destructive/10 hover:text-destructive motion-reduce:transition-none"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-10 w-full"
                                onClick={() => addChecklistItem()}
                            >
                                Add Checklist Item
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
