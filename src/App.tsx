import { useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { preloadExecuteSound, unlockExecuteSound } from "@/lib/executeSound";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import AccessLink from "./pages/AccessLink";
import AuthCallback from "./pages/AuthCallback";
import Auth from "./pages/Auth";
import CheckoutSuccess from "./pages/CheckoutSuccess";
import { PlanView } from "./views/PlanView";
import { PlaybooksView } from "./views/PlaybooksView";
import { BrainDumpView } from "./views/BrainDumpView";
// import ScheduleView from "./views/ScheduleView";
// import ContextView from "./views/ContextView";
import { MainLayout } from "./components/MainLayout";
import { RequireAccess } from "./components/RequireAccess";
import WelcomeView from "./views/WelcomeView";
import { LoggedOutView } from "./views/LoggedOutView";
import { useOnboarding } from "./hooks/useOnboarding";
import { OnboardingProvider } from "./context/OnboardingContext";
import { DevModeIndicator } from "./components/DevModeIndicator";

const queryClient = new QueryClient();

// Onboarding Guard - redirects to /welcome if not onboarded
function OnboardingGuard({ children }: { children: React.ReactNode }) {
  const { isOnboarded, isLoading } = useOnboarding();
  const location = useLocation();

  if (isLoading) {
    return <div className="dark min-h-screen bg-black" />; // Minimal loading state
  }

  // If not onboarded and trying to access main app, go to welcome
  if (!isOnboarded && !location.pathname.startsWith('/welcome') && !location.pathname.startsWith('/auth') && !location.pathname.startsWith('/checkout') && !location.pathname.startsWith('/k/') && !location.pathname.startsWith('/accessing')) {
    return <Navigate to="/welcome" replace />;
  }

  // If onboarded and trying to access welcome, go home
  if (isOnboarded && location.pathname.startsWith('/welcome')) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  const { isLoading, isAuthenticated, session } = useAuth();

  // Audio unlock effect
  useEffect(() => {
    void preloadExecuteSound();
    const handleFirstGesture = () => { void unlockExecuteSound(); };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true, capture: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };
  }, []);

  // Show loading state while checking auth
  if (isLoading) {
    return (
      <div className="dark min-h-screen bg-black flex items-center justify-center">
        <div className="text-muted-foreground animate-pulse">Loading...</div>
      </div>
    );
  }

  return (
    <Routes>
      {/* Public / Auth */}
      <Route path="/auth" element={<Auth />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/checkout/success" element={<CheckoutSuccess />} />
      <Route path="/logged-out" element={<LoggedOutView />} />
      <Route path="/k/:accessKey" element={<AccessLink />} />
      <Route path="/accessing" element={<AccessLink />} />

      {/* Onboarding - The Welcome Screen */}
      <Route path="/welcome" element={
        isAuthenticated ? (
          <RequireAccess isAuthenticated={isAuthenticated} isLoading={isLoading} session={session}>
            <WelcomeView />
          </RequireAccess>
        ) : <Navigate to="/auth" replace />
      } />

      {/* Main App Routes (Protected) */}
      <Route element={
        <RequireAccess isAuthenticated={isAuthenticated} isLoading={isLoading} session={session}>
          <MainLayout />
        </RequireAccess>
      }>
        <Route path="/" element={<Index />} />
        <Route path="/plan" element={<PlanView currentView="plan" onViewChange={() => { }} />} />
        <Route path="/playbooks" element={<PlaybooksView currentView="playbooks" onViewChange={() => { }} />} />
        <Route path="/dump" element={<BrainDumpView currentView="braindump" onViewChange={() => { }} />} />
        {/* <Route path="/schedule" element={isAuthenticated ? <ScheduleView /> : <Navigate to="/auth" replace />} /> */}
        {/* <Route path="/context" element={isAuthenticated ? <ContextView /> : <Navigate to="/auth" replace />} /> */}
      </Route>

      {/* Catch-all */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <DevModeIndicator />
        <Toaster />
        <Sonner />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <OnboardingProvider>
            <OnboardingGuard>
              <AppRoutes />
            </OnboardingGuard>
          </OnboardingProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
