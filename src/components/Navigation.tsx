import { Crosshair, GanttChart, Filter, Layers, Skull, RouteOff } from 'lucide-react';
import { cn } from '@/lib/utils';

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface NavigationProps {
  currentView: View;
  onViewChange: (view: View) => void;
}

const navItems = [
  { id: 'home' as const, label: 'Today', icon: Crosshair },
  { id: 'plan' as const, label: 'Schedule', icon: GanttChart },
  { id: 'braindump' as const, label: 'Dump', icon: Filter },
  { id: 'playbooks' as const, label: 'Context', icon: Layers },
  { id: 'executed' as const, label: 'Executed', icon: Skull },
  { id: 'killlist' as const, label: 'Abandoned', icon: RouteOff },
];

/** Mobile-only bottom navigation */
export function Navigation({ currentView, onViewChange }: NavigationProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 pb-[env(safe-area-inset-bottom,0px)] md:hidden">
      <div className="mx-auto flex max-w-2xl items-center justify-around">
        {navItems.map((item) => {
          const isActive = currentView === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              className={cn(
                'flex min-h-[56px] flex-1 flex-col items-center gap-1 py-3 text-xs transition-[color] duration-150 ease-out motion-reduce:transition-none',
                isActive
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
