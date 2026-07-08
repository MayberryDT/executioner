import { useState } from 'react';
import { usePlaybooks, useCreatePlaybook, useUpdatePlaybook, useDeletePlaybook, Playbook } from '@/hooks/usePlaybooks';
import { useBuckets } from '@/hooks/useBuckets';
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
import { Plus, Edit2, Trash2, ArrowLeft, Book } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { AppHeader } from '@/components/AppHeader';
import { BucketsManager } from '@/components/BucketsManager';

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface PlaybooksViewProps {

  currentView: View;
  onViewChange: (view: View) => void;
}

export function PlaybooksView({ currentView, onViewChange }: PlaybooksViewProps) {
  const { data: playbooks = [], isLoading } = usePlaybooks();
  const { data: buckets = [] } = useBuckets();
  const createPlaybook = useCreatePlaybook();
  const updatePlaybook = useUpdatePlaybook();
  const deletePlaybook = useDeletePlaybook();

  const [editingPlaybook, setEditingPlaybook] = useState<Playbook | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState<'global' | 'bucket_specific'>('global');
  const [bucket, setBucket] = useState<string>('');
  const [content, setContent] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Use buckets from database
  const availableBuckets = buckets.map((b) => b.name);

  const resetForm = () => {
    setTitle('');
    setScope('global');
    setBucket('');
    setContent('');
    setIsActive(true);
    setEditingPlaybook(null);
    setIsCreating(false);
  };

  const startEdit = (playbook: Playbook) => {
    setEditingPlaybook(playbook);
    setTitle(playbook.title);
    setScope(playbook.scope);
    setBucket(playbook.bucket || '');
    setContent(playbook.content);
    setIsActive(playbook.is_active);
  };

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) {
      toast({ title: 'Title and content are required', variant: 'destructive' });
      return;
    }

    if (scope === 'bucket_specific' && !bucket) {
      toast({ title: 'Please select a bucket', variant: 'destructive' });
      return;
    }

    try {
      if (editingPlaybook) {
        await updatePlaybook.mutateAsync({
          id: editingPlaybook.id,
          title: title.trim(),
          scope,
          bucket: scope === 'bucket_specific' ? bucket : null,
          content: content.trim(),
          is_active: isActive,
        });
        toast({ title: 'Playbook updated' });
      } else {
        await createPlaybook.mutateAsync({
          title: title.trim(),
          scope,
          bucket: scope === 'bucket_specific' ? bucket : null,
          content: content.trim(),
          is_active: isActive,
        });
        toast({ title: 'Playbook created' });
      }
      resetForm();
    } catch (error) {
      toast({
        title: 'Failed to save playbook',
        variant: 'destructive',
        description: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePlaybook.mutateAsync(id);
      toast({ title: 'Playbook deleted' });
    } catch (error) {
      toast({ title: 'Failed to delete', variant: 'destructive' });
    }
  };

  const toggleActive = async (playbook: Playbook) => {
    try {
      await updatePlaybook.mutateAsync({
        id: playbook.id,
        is_active: !playbook.is_active,
      });
    } catch (error) {
      toast({ title: 'Failed to update', variant: 'destructive' });
    }
  };

  // Show editor
  if (isCreating || editingPlaybook) {
    return (
      <div className="flex min-h-screen flex-col bg-background pb-20">
        <AppHeader currentView={currentView} onViewChange={onViewChange} />

        <main className="flex-1 p-4 md:p-6">
          <div className="mx-auto max-w-2xl">
            <div className="mb-6 flex items-center gap-4">
              <button
                onClick={resetForm}
                className="flex h-10 w-10 items-center justify-center border border-border bg-secondary/30 text-muted-foreground transition-[background-color,border-color,color] duration-150 ease-out hover:bg-secondary hover:text-foreground motion-reduce:transition-none"
                title="Back to Playbooks"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {editingPlaybook ? 'Edit Playbook' : 'New Playbook'}
                </h2>
              </div>
            </div>

            <div className="border border-border bg-card p-6 shadow-sm">
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Title
                  </label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. X Growth Strategy"
                    className="h-10 rounded-none border border-border bg-background/50 text-sm focus:border-primary focus:bg-background"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Scope / Bucket
                  </label>
                  <Select
                    value={scope === 'global' ? 'global' : bucket}
                    onValueChange={(v) => {
                      if (v === 'global') {
                        setScope('global');
                        setBucket('');
                      } else {
                        setScope('bucket_specific');
                        setBucket(v);
                      }
                    }}
                  >
                    <SelectTrigger className="h-10 rounded-none border border-border bg-background/50 text-sm font-medium">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-none border border-border">
                      <SelectItem value="global" className="text-sm">Global (All Buckets)</SelectItem>
                      {availableBuckets.map((b) => (
                        <SelectItem key={b} value={b} className="text-sm">
                          {b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Content (Execution Logic)
                  </label>
                  <Textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={`Describe your strategy, goals, and patterns...

Example:
X Strategy: Post 10/day weekdays, drive traffic to portfolio.`}
                    className="min-h-[250px] rounded-none border border-border bg-background/50 p-4 font-mono text-sm leading-relaxed focus:border-primary focus:bg-background"
                  />
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={isActive}
                      onCheckedChange={setIsActive}
                      id="playbook-active"
                      className="rounded-none data-[state=checked]:bg-primary"
                    />
                    <label htmlFor="playbook-active" className="text-sm font-medium cursor-pointer select-none">
                      Status: <span className={isActive ? "text-primary" : "text-muted-foreground"}>{isActive ? "Active" : "Inactive"}</span>
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={resetForm} className="h-10 rounded-none text-sm font-medium">
                      Cancel
                    </Button>
                    <Button onClick={handleSave} className="h-10 rounded-none bg-primary px-6 text-background text-sm font-medium hover:bg-foreground hover:text-background">
                      {editingPlaybook ? 'Update Playbook' : 'Create Playbook'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20 md:pb-4">
      <AppHeader currentView={currentView} onViewChange={onViewChange} />

      <main className="flex-1 p-3 md:p-6 space-y-8 mx-auto w-full max-w-4xl">
        {/* Buckets Section */}
        <div className="border-l-2 border-primary/20 pl-4">
          <BucketsManager />
        </div>

        {/* Playbooks Section */}
        <div>
          <div className="mb-4 flex items-center justify-between border-b border-border pb-2">
            <div>
              <span className="text-xs font-medium text-muted-foreground">Library</span>
              <h2 className="text-lg font-semibold">Playbooks</h2>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setIsCreating(true)} className="h-10 rounded-none border border-border px-4 font-medium hover:bg-primary hover:text-black">
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add
            </Button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-primary font-bold uppercase tracking-widest text-xs">
              Loading...
            </div>
          ) : playbooks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center border border-dashed border-border/50 bg-secondary/5">
              <p className="text-sm font-medium text-muted-foreground">No active playbooks</p>
              <Button size="sm" className="mt-4 h-10 rounded-none bg-primary px-6 text-background text-sm font-medium hover:bg-foreground hover:text-background" onClick={() => setIsCreating(true)}>
                Create First
              </Button>
            </div>
          ) : (
            <div className="grid gap-2">
              {playbooks.map((playbook) => (
                <div
                  key={playbook.id}
                  className={cn(
                    'group relative border p-4 transition-[background-color,border-color,filter,opacity] duration-150 ease-out motion-reduce:transition-none',
                    playbook.is_active
                      ? 'border-border bg-card'
                      : 'border-border/30 opacity-50 grayscale'
                  )}
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3">
                        <h3 className="font-semibold text-sm">{playbook.title}</h3>
                        <span className="border border-primary/20 bg-secondary/30 px-2 py-0.5 text-xs text-primary decoration-clone">
                          {playbook.scope === 'global' ? 'Global' : playbook.bucket}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-3 md:line-clamp-1 text-xs text-muted-foreground">
                        {playbook.content}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-1 border-t border-border/50 pt-3 md:border-t-0 md:pt-0 md:justify-end">
                      <div className="flex items-center gap-2 pr-2 md:border-r md:border-border md:pr-3">
                        <Switch
                          checked={playbook.is_active}
                          onCheckedChange={() => toggleActive(playbook)}
                          className="rounded-none"
                        />
                        <span className="text-xs font-medium uppercase md:hidden">
                          {playbook.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => startEdit(playbook)}
                          className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-primary motion-reduce:transition-none"
                          title="EDIT"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(playbook.id)}
                          className="flex h-10 w-10 items-center justify-center text-muted-foreground transition-[color] duration-150 ease-out hover:text-destructive motion-reduce:transition-none"
                          title="DELETE"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>


      </main>
    </div>
  );
}
