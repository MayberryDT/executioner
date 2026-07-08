import { Crosshair, GanttChart, Filter, Layers, Skull, RouteOff } from 'lucide-react';
import { cn } from '@/lib/utils';

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface DesktopNavProps {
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

export function DesktopNav({ currentView, onViewChange }: DesktopNavProps) {
  return (
    <nav className="hidden md:flex items-center gap-0.5 rounded-lg bg-muted/50 p-1" aria-label="Primary">
      {navItems.map((item) => {
        const isActive = currentView === item.id;

        return (
          <button
            key={item.id}
            onClick={() => onViewChange(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-[background-color,box-shadow,color,transform] duration-150 ease-out active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100',
              isActive
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <item.icon className={cn(
              'h-4 w-4 transition-[color] duration-150 ease-out motion-reduce:transition-none',
              isActive ? 'text-primary' : ''
            )} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
