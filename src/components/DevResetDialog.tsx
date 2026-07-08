import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Trash2, AlertTriangle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface DevResetDialogProps {
  onReset?: () => void;
}

type ResetCategory = 'outcomes' | 'checklists' | 'constraints' | 'playbooks' | 'buckets';

const RESET_OPTIONS: { key: ResetCategory; label: string; description: string }[] = [
  { key: 'outcomes', label: 'Outcomes', description: 'All scheduled outcomes' },
  { key: 'checklists', label: 'Checklist Items', description: 'All checklist items (required if deleting outcomes)' },
  { key: 'constraints', label: 'Constraint Markers', description: 'Day blocks and capacity limits' },
  { key: 'playbooks', label: 'Playbooks / Context', description: 'Global and bucket-specific context' },
  { key: 'buckets', label: 'Buckets', description: 'Custom bucket categories' },
];

export function DevResetDialog({ onReset }: DevResetDialogProps) {
  const [confirmText, setConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<ResetCategory>>(
    new Set(['outcomes', 'checklists'])
  );
  const queryClient = useQueryClient();
  
  const isConfirmed = confirmText === 'RESET';
  
  const toggleCategory = (category: ResetCategory) => {
    const next = new Set(selected);
    if (next.has(category)) {
      next.delete(category);
      // If unchecking outcomes, also uncheck checklists warning isn't needed
    } else {
      next.add(category);
      // If checking outcomes, also check checklists (required)
      if (category === 'outcomes') {
        next.add('checklists');
      }
    }
    setSelected(next);
  };

  const getSelectedLabels = () => {
    return RESET_OPTIONS.filter((o) => selected.has(o.key)).map((o) => o.label);
  };
  
  const handleReset = async () => {
    if (!isConfirmed || selected.size === 0) return;
    
    setIsDeleting(true);
    const deleted: string[] = [];
    
    try {
      // Delete in order to satisfy foreign keys
      // 1. Checklist items (depends on outcomes)
      if (selected.has('checklists')) {
        const { error } = await supabase
          .from('checklist_items')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        
        if (error) throw new Error('Failed to delete checklist items');
        deleted.push('Checklist Items');
      }
      
      // 2. Outcomes
      if (selected.has('outcomes')) {
        const { error } = await supabase
          .from('outcomes')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        
        if (error) throw new Error('Failed to delete outcomes');
        deleted.push('Outcomes');
      }
      
      // 3. Constraint markers
      if (selected.has('constraints')) {
        const { error } = await supabase
          .from('constraint_markers')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        
        if (error) throw new Error('Failed to delete constraint markers');
        deleted.push('Constraints');
      }
      
      // 4. Playbooks
      if (selected.has('playbooks')) {
        const { error } = await supabase
          .from('playbooks')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        
        if (error) throw new Error('Failed to delete playbooks');
        deleted.push('Playbooks');
      }
      
      // 5. Buckets (except defaults if any)
      if (selected.has('buckets')) {
        const { error } = await supabase
          .from('buckets')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        
        if (error) throw new Error('Failed to delete buckets');
        deleted.push('Buckets');
      }
      
      // Invalidate all queries
      queryClient.invalidateQueries();
      
      toast({ title: `Reset complete: ${deleted.join(', ')}` });
      
      setOpen(false);
      setConfirmText('');
      setSelected(new Set(['outcomes', 'checklists']));
      onReset?.();
      
    } catch (error) {
      console.error('Reset error:', error);
      toast({
        title: 'Failed to reset',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };
  
  return (
    <AlertDialog open={open} onOpenChange={(o) => {
      setOpen(o);
      if (!o) {
        setConfirmText('');
        setSelected(new Set(['outcomes', 'checklists']));
      }
    }}>
      <AlertDialogTrigger asChild>
        <Button 
          variant="ghost" 
          className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          DEV RESET — Clear Data
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            Selective Reset
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4">
              <p>Choose what to delete:</p>
              
              <div className="space-y-3">
                {RESET_OPTIONS.map((option) => {
                  const isChecked = selected.has(option.key);
                  const isDisabled = option.key === 'checklists' && selected.has('outcomes');
                  
                  return (
                    <div key={option.key} className="flex items-start gap-3">
                      <Checkbox
                        id={option.key}
                        checked={isChecked}
                        disabled={isDisabled}
                        onCheckedChange={() => toggleCategory(option.key)}
                      />
                      <label 
                        htmlFor={option.key} 
                        className="flex flex-col cursor-pointer"
                      >
                        <span className="text-sm font-medium text-foreground">
                          {option.label}
                          {isDisabled && (
                            <span className="ml-1 text-xs text-muted-foreground">(required)</span>
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {option.description}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
              
              {selected.size > 0 && (
                <div className="rounded-md bg-destructive/10 p-2 text-sm">
                  <strong>You are deleting:</strong> {getSelectedLabels().join(', ')}
                </div>
              )}
              
              <div className="pt-2">
                <p className="mb-2 text-sm">
                  Type <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">RESET</code> to confirm:
                </p>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Type RESET to confirm"
                  className="font-mono"
                />
              </div>
              
              <p className="text-xs text-muted-foreground">
                ⚠️ Dev tool — This action cannot be undone.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleReset}
            disabled={!isConfirmed || isDeleting || selected.size === 0}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isDeleting ? 'Deleting...' : 'Confirm Reset'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
