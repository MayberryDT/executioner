import type { Session } from '@supabase/supabase-js';
import { Navigate, useLocation } from 'react-router-dom';
import { useAccountAccess } from '@/hooks/useAccountAccess';

type RequireAccessProps = {
  children: React.ReactNode;
  isAuthenticated: boolean;
  isLoading: boolean;
  session: Session | null;
};

export function RequireAccess({ children, isAuthenticated, isLoading, session }: RequireAccessProps) {
  const location = useLocation();
  const { isCheckingAccess, hasAccess } = useAccountAccess({ isAuthenticated, session });

  if (isLoading || isCheckingAccess) {
    return <div className="dark min-h-screen bg-black" />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }

  if (!hasAccess) {
    return <Navigate to="/auth?checkout=required" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
