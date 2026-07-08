import { useState, useRef, useEffect } from 'react';
import { useBuckets, useCreateBucket, useRenameBucket, useReorderBuckets, useDeleteBucket } from '@/hooks/useBuckets';
import { Bucket } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { Check, Trash2, X } from 'lucide-react';

export function BucketsManager() {
  const { data: buckets = [], isLoading } = useBuckets();
  const createBucket = useCreateBucket();
  const renameBucket = useRenameBucket();
  const reorderBuckets = useReorderBuckets();
  const deleteBucket = useDeleteBucket();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [newBucketName, setNewBucketName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Bucket | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const createInFlightRef = useRef(false);

  useEffect(() => {
    if ((editingId || isCreating) && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingId, isCreating]);

  const startCreate = () => {
    setEditingId(null);
    setEditValue('');
    setIsCreating(true);
    setNewBucketName('');
  };

  const cancelCreate = () => {
    if (createInFlightRef.current || createBucket.isPending) return;

    setIsCreating(false);
    setNewBucketName('');
  };

  const saveCreate = async () => {
    if (createInFlightRef.current || createBucket.isPending) return;

    const name = newBucketName.trim();
    if (!name) {
      cancelCreate();
      return;
    }

    try {
      createInFlightRef.current = true;
      await createBucket.mutateAsync(name);
      setIsCreating(false);
      setNewBucketName('');
    } catch (error) {
      toast({ title: 'Failed to create bucket', variant: 'destructive' });
    } finally {
      createInFlightRef.current = false;
    }
  };

  const startEdit = (bucket: Bucket) => {
    if (isCreating) return;

    setEditingId(bucket.id);
    setEditValue(bucket.name);
  };

  const saveEdit = async () => {
    if (!editingId || !editValue.trim()) {
      setEditingId(null);
      return;
    }

    try {
      await renameBucket.mutateAsync({ id: editingId, name: editValue.trim() });
    } catch (error) {
      toast({ title: 'Failed to rename bucket', variant: 'destructive' });
    }
    setEditingId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      saveEdit();
    } else if (e.key === 'Escape') {
      setEditingId(null);
    }
  };

  const handleCreateKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      void saveCreate();
    } else if (e.key === 'Escape') {
      cancelCreate();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      await deleteBucket.mutateAsync(deleteTarget.id);
      toast({ title: 'Bucket deleted' });
    } catch (error) {
      toast({ title: 'Failed to delete bucket', variant: 'destructive' });
    }
    setDeleteTarget(null);
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }

    const draggedIndex = buckets.findIndex(b => b.id === draggedId);
    const targetIndex = buckets.findIndex(b => b.id === targetId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedId(null);
      return;
    }

    // Reorder
    const newBuckets = [...buckets];
    const [removed] = newBuckets.splice(draggedIndex, 1);
    newBuckets.splice(targetIndex, 0, removed);

    // Update sort_order
    const updates = newBuckets.map((b, i) => ({ id: b.id, sort_order: i }));

    try {
      await reorderBuckets.mutateAsync(updates);
    } catch (error) {
      toast({ title: 'Failed to reorder buckets', variant: 'destructive' });
    }

    setDraggedId(null);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
  };

  if (isLoading) {
    return (
      <div className="border border-border p-4">
        <p className="text-xs text-muted-foreground">Loading...</p>
      </div>
    );
  }

  return (
    <div className="border border-border bg-card/30">
      <div className="border-b border-border bg-secondary/50 px-4 py-3">
        <h3 className="text-sm font-medium text-foreground">Resource Buckets</h3>
      </div>

      <div className="divide-y divide-border/50">
        {buckets.map((bucket) => (
          <div
            key={bucket.id}
            draggable={!editingId && !isCreating}
            onDragStart={(e) => handleDragStart(e, bucket.id)}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, bucket.id)}
            onDragEnd={handleDragEnd}
            className={`flex items-center justify-between px-4 py-2 transition-[background-color,opacity] duration-150 ease-out hover:bg-secondary/30 motion-reduce:transition-none ${draggedId === bucket.id ? 'opacity-50' : ''
              }`}
          >
            {editingId === bucket.id ? (
              <Input
                ref={inputRef}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={saveEdit}
                onKeyDown={handleKeyDown}
                className="h-10 rounded-none border-border bg-background text-sm"
              />
            ) : (
              <button
                onClick={() => startEdit(bucket)}
                className="min-h-10 flex-1 truncate pr-2 text-left text-sm transition-[color] duration-150 ease-out hover:text-primary motion-reduce:transition-none"
                title="Click to edit"
              >
                {bucket.name}
                {bucket.is_default && (
                  <span className="ml-2 text-xs text-muted-foreground bg-secondary/50 px-1.5 py-0.5 rounded-none border border-border/30">default</span>
                )}
              </button>
            )}

            {!editingId && !isCreating && (
              <button
                onClick={() => setDeleteTarget(bucket)}
                className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-destructive motion-reduce:transition-none"
                title="Delete Bucket"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-border p-3">
        {isCreating ? (
          <div className="flex items-center gap-2">
            <Input
              ref={inputRef}
              value={newBucketName}
              onChange={(e) => setNewBucketName(e.target.value)}
              onKeyDown={handleCreateKeyDown}
              placeholder="New bucket name..."
              className="h-10 rounded-none border-border bg-background text-sm"
            />
            <Button
              type="button"
              size="icon"
              variant="secondary"
              aria-label="Create bucket"
              disabled={!newBucketName.trim() || createBucket.isPending}
              onClick={saveCreate}
              className="h-10 w-10 rounded-none"
            >
              <Check className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Cancel bucket creation"
              disabled={createBucket.isPending}
              onClick={cancelCreate}
              className="h-10 w-10 rounded-none"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={startCreate}
            disabled={createBucket.isPending}
            className="h-10 w-full rounded-none border-dashed border-border text-xs hover:border-primary hover:text-primary"
          >
            + Add Bucket
          </Button>
        )}
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-none border-2 border-primary bg-card dark:border-primary/50">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-semibold">Delete bucket?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              This will permanently delete "{deleteTarget?.name}".
              The bucket must have no outcomes or playbooks assigned to it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none border-border">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="rounded-none bg-destructive text-white hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
