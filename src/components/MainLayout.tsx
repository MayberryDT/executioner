import { cn } from '@/lib/utils';
import { Outlet } from 'react-router-dom';

interface MainLayoutProps {
  children?: React.ReactNode;
  className?: string;
  /** Use full width on desktop (for multi-column layouts like Home) */
  fullWidth?: boolean;
}

export function MainLayout({ children, className, fullWidth = false }: MainLayoutProps) {
  return (
    <div
      className={cn(
        'w-full',
        className
      )}
    >
      {children || <Outlet />}
    </div>
  );
}
