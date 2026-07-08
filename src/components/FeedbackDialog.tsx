import { useState } from 'react';
import { MessageSquare, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { getClientContext } from '@/lib/feedback';

export function FeedbackDialog() {
    const [open, setOpen] = useState(false);
    const [type, setType] = useState<'bug' | 'friction' | 'idea'>('friction');
    const [message, setMessage] = useState('');
    const [includeContext, setIncludeContext] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { toast } = useToast();

    const isValid = message.trim().length >= 10 && message.length <= 4000;

    const handleSubmit = async () => {
        if (!isValid) return;
        setIsSubmitting(true);

        try {
            const context = includeContext ? getClientContext() : null;

            const { error } = await (supabase.from('feedback' as any) as any).insert({
                type,
                message: message.trim(),
                route: window.location.pathname,
                context: context as any,
            });

            if (error) throw error;

            toast({ description: "Sent." });
            setOpen(false);
            setMessage('');
            setType('friction');
            setIncludeContext(true);

        } catch (err) {
            console.error('Feedback submit error:', err);
            toast({
                variant: "destructive",
                description: "Unable to send. Please try again."
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="text-muted-foreground/50 hover:text-foreground">
                    <MessageSquare className="h-4 w-4" />
                    <span className="sr-only">Feedback</span>
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Feedback</DialogTitle>
                    <DialogDescription>
                        Send feedback about a bug, friction, or idea in Executioner.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="type">Type</Label>
                        <Select value={type} onValueChange={(v: 'bug' | 'friction' | 'idea') => setType(v)}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="bug">Bug</SelectItem>
                                <SelectItem value="friction">Friction</SelectItem>
                                <SelectItem value="idea">Idea</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="message">Message</Label>
                        <Textarea
                            id="message"
                            placeholder="Describe what broke or felt wrong."
                            className="resize-none min-h-[120px]"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            maxLength={4000}
                        />
                        <div className="flex justify-end text-xs text-muted-foreground">
                            {message.length}/4000
                        </div>
                    </div>

                    <div className="flex items-center space-x-2">
                        <Checkbox
                            id="context"
                            checked={includeContext}
                            onCheckedChange={(c) => setIncludeContext(Boolean(c))}
                        />
                        <Label htmlFor="context" className="font-normal text-sm text-muted-foreground cursor-pointer">
                            Include system context
                        </Label>
                    </div>
                </div>
                <div className="flex justify-end gap-3">
                    <Button variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting}>
                        Close
                    </Button>
                    <Button onClick={handleSubmit} disabled={!isValid || isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Send
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
