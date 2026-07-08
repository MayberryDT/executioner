import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Copy, Check, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

interface RotateAccessKeyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RotateAccessKeyDialog({ open, onOpenChange }: RotateAccessKeyDialogProps) {
  const [isRotating, setIsRotating] = useState(false);
  const [newAccessLink, setNewAccessLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const handleRotate = async () => {
    setIsRotating(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({ title: 'Not authenticated', variant: 'destructive' });
        return;
      }

      const { data, error } = await supabase.functions.invoke('access-key-rotate', {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (error) {
        console.error('Rotate error:', error);
        toast({ title: 'Failed to rotate access key', variant: 'destructive' });
        return;
      }

      if (data?.newAccessLink) {
        setNewAccessLink(data.newAccessLink);
        toast({ title: 'Access key rotated!' });
      }
    } catch (err) {
      console.error('Rotate error:', err);
      toast({ title: 'Failed to rotate access key', variant: 'destructive' });
    } finally {
      setIsRotating(false);
    }
  };

  const handleCopy = async () => {
    if (!newAccessLink) return;
    try {
      await navigator.clipboard.writeText(newAccessLink);
      setCopied(true);
      toast({ title: 'New access link copied!' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Failed to copy', variant: 'destructive' });
    }
  };

  const handleClose = () => {
    setNewAccessLink(null);
    setConfirmed(false);
    setCopied(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="h-5 w-5" />
            Rotate Access Link
          </DialogTitle>
          <DialogDescription>
            {newAccessLink 
              ? 'Your new access link has been generated. The old link no longer works.'
              : 'Generate a new access link. Your old link will stop working immediately.'
            }
          </DialogDescription>
        </DialogHeader>
        
        {!newAccessLink ? (
          <div className="space-y-4 py-4">
            <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3">
              <p className="text-sm text-destructive flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  <strong>Warning:</strong> Your current access link will be invalidated immediately. 
                  Make sure to save the new one.
                </span>
              </p>
            </div>
            
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="rounded border-border"
              />
              I understand my old access link will stop working
            </label>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-2">
              <Input
                value={newAccessLink}
                readOnly
                className="font-mono text-xs bg-secondary"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleCopy}
                className="shrink-0"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            
            <div className="rounded-md bg-amber-500/10 border border-amber-500/20 p-3">
              <p className="text-sm text-amber-200">
                <strong>Save this now.</strong> This is the only time you'll see this link.
              </p>
            </div>
          </div>
        )}
        
        <DialogFooter>
          {!newAccessLink ? (
            <>
              <Button variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button 
                onClick={handleRotate} 
                disabled={!confirmed || isRotating}
                variant="destructive"
              >
                {isRotating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Rotate Access Link
              </Button>
            </>
          ) : (
            <Button onClick={handleClose} className="w-full">
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
