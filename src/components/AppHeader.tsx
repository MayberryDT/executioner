import logo from '@/assets/logo.png';
import { AccountMenu } from '@/components/AccountMenu';
import { DesktopNav } from '@/components/DesktopNav';
import { FeedbackDialog } from '@/components/FeedbackDialog';

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface AppHeaderProps {
  children?: React.ReactNode;
  currentView?: View;
  onViewChange?: (view: View) => void;
}

export function AppHeader({ children, currentView, onViewChange, hideFeedback }: AppHeaderProps & { hideFeedback?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto max-w-7xl px-3 md:px-6">
        <div className="flex h-14 items-center gap-4">
          {/* Logo + Title + Account Menu - fixed width on desktop for balance */}
          {/* Logo + Title + Account Menu - fixed width on desktop for balance */}
          <div className="flex items-end gap-3 md:min-w-[180px]">
            <img src={logo} alt="Executioner logo" className="h-8 w-8 mb-0.5" />
            <h1 className="hidden sm:block text-xl font-bold leading-none mb-0.5">Executioner</h1>
            <div className="mb-[-2px]">
              <AccountMenu />
            </div>
          </div>

          {/* Desktop Nav - Takes remaining space, centered */}
          {currentView && onViewChange && (
            <div className="hidden md:flex flex-1 justify-center">
              <DesktopNav currentView={currentView} onViewChange={onViewChange} />
            </div>
          )}

          {/* Spacer for mobile or when no nav */}
          {(!currentView || !onViewChange) && <div className="flex-1" />}

          {/* Right slot for children - fixed width on desktop for balance */}
          <div className="flex items-center gap-2 md:min-w-[180px] justify-end flex-1 md:flex-none">
            {!hideFeedback && <FeedbackDialog />}
            {children}
          </div>
        </div>
      </div>
    </header>
  );
}
