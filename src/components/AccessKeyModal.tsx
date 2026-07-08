import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Copy, Check, AlertTriangle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface AccessKeyModalProps {
  open: boolean;
  accessLink: string;
  onClose: () => void;
}

export function AccessKeyModal({ open, accessLink, onClose }: AccessKeyModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(accessLink);
      setCopied(true);
      toast({ title: 'Access link copied!' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Failed to copy', variant: 'destructive' });
    }
  };

  const handleConfirm = () => {
    // Mark as seen in localStorage
    localStorage.setItem('executioner_access_key_seen', 'true');
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            Your Access Link
          </DialogTitle>
          <DialogDescription className="text-left">
            <strong className="text-foreground">Bookmark this link.</strong> Anyone with it can access your account. 
            This is the only time it will be shown.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <div className="flex items-center gap-2">
            <Input
              value={accessLink}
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
              <strong>Keep this secret.</strong> Treat it like a password. You can rotate it later from settings if compromised.
            </p>
          </div>
        </div>
        
        <DialogFooter>
          <Button onClick={handleConfirm} className="w-full">
            I've Saved My Access Link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
