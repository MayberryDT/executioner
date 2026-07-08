import { useState } from 'react';
import { Download, Trash2, Loader2, AlertTriangle, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { deleteOwnedAccountData } from '@/lib/accountDataDeletion';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

interface SettingsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
    const [isExporting, setIsExporting] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isManagingSubscription, setIsManagingSubscription] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const { signOut, user } = useAuth();
    const navigate = useNavigate();

    const handleExport = async () => {
        try {
            setIsExporting(true);

            // Fetch data from all relevant tables
            const [
                { data: outcomes },
                { data: buckets },
                { data: playbooks },
                { data: checklistItems },
                { data: constraints }
            ] = await Promise.all([
                supabase.from('outcomes').select('*'),
                supabase.from('buckets').select('*'),
                supabase.from('playbooks').select('*'),
                supabase.from('checklist_items').select('*'),
                supabase.from('constraint_markers').select('*')
            ]);

            const exportData = {
                timestamp: new Date().toISOString(),
                user_id: user?.id,
                summary: {
                    outcomes_count: outcomes?.length || 0,
                    playbooks_count: playbooks?.length || 0,
                },
                data: {
                    outcomes: outcomes || [],
                    buckets: buckets || [],
                    playbooks: playbooks || [],
                    checklist_items: checklistItems || [],
                    constraint_markers: constraints || []
                }
            };

            // Create and download file
            const dateStr = new Date().toISOString().split('T')[0];
            const fileName = `executioner_backup_${dateStr}.json`;
            const jsonString = JSON.stringify(exportData, null, 4);

            console.log("Starting export download:", fileName);

            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', fileName); // Force attribute
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            toast.success("Data exported successfully");
        } catch (error) {
            console.error('Export failed:', error);
            toast.error("Failed to export data");
        } finally {
            setIsExporting(false);
        }
    };

    const handleManageSubscription = async () => {
        try {
            setIsManagingSubscription(true);
            const { data, error } = await supabase.functions.invoke('create-portal-session');

            if (error) throw error;
            if (!data?.url) throw new Error('No portal URL returned');

            window.location.href = data.url;
        } catch (error) {
            console.error('Failed to create portal session:', error);
            toast.error("Failed to load subscription settings");
            setIsManagingSubscription(false);
        }
    };

    const handleDelete = async () => {
        try {
            setIsDeleting(true);

            if (!user?.id) {
                throw new Error('User must be signed in to delete data.');
            }

            await deleteOwnedAccountData(supabase, user.id);

            toast.success("All data deleted");
            onOpenChange(false);

            // Sign out and redirect
            await signOut();
            navigate('/logged-out');

        } catch (error) {
            console.error('Delete failed:', error);
            toast.error("Failed to delete data. Please try again.");
        } finally {
            setIsDeleting(false);
            setShowDeleteConfirm(false);
        }
    };

    if (showDeleteConfirm) {
        return (
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-destructive flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5" />
                            Permanent Deletion
                        </DialogTitle>
                        <DialogDescription>
                            This action cannot be undone. This will permanently delete your execution schedule, outcomes, playbooks, and buckets.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <p className="text-sm text-foreground font-medium">Are you absolutely sure?</p>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowDeleteConfirm(false)}
                            disabled={isDeleting}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            disabled={isDeleting}
                        >
                            {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Yes, Delete Everything
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Account Settings</DialogTitle>
                    <DialogDescription>
                        Manage your account data.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="flex flex-col gap-4">

                        {/* Subscription */}
                        <div className="flex items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <label className="text-base font-medium">Subscription</label>
                                <p className="text-sm text-muted-foreground">
                                    Manage your billing and plan.
                                </p>
                            </div>
                            <Button
                                onClick={handleManageSubscription}
                                disabled={isManagingSubscription}
                                variant="outline"
                            >
                                {isManagingSubscription ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
                                Manage
                            </Button>
                        </div>

                        {/* Export */}
                        <div className="flex items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <label className="text-base font-medium">Export Data</label>
                                <p className="text-sm text-muted-foreground">
                                    Download a JSON copy of all your data.
                                </p>
                            </div>
                            <Button onClick={handleExport} disabled={isExporting} variant="outline">
                                {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                                Export
                            </Button>
                        </div>

                        {/* Delete */}
                        <div className="flex items-center justify-between rounded-lg border border-destructive/20 bg-destructive/5 p-4">
                            <div className="space-y-0.5">
                                <label className="text-base font-medium text-destructive">Delete Data</label>
                                <p className="text-sm text-muted-foreground">
                                    Permanently remove all usage data.
                                </p>
                            </div>
                            <Button
                                onClick={() => setShowDeleteConfirm(true)}
                                variant="destructive"
                                disabled={isDeleting}
                            >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                            </Button>
                        </div>

                    </div>
                </div>
                <DialogFooter>
                    <Button onClick={() => onOpenChange(false)}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
