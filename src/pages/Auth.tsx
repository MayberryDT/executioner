import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useAccountAccess } from '@/hooks/useAccountAccess';
import { supabase } from '@/integrations/supabase/client';
import { getAuthCallbackUrl } from '@/lib/authRedirects';
import { getAuthRouteDecision, shouldStartAutoCheckout } from '@/lib/authRouteState';
import logo from '@/assets/logo.png';
import { CreditCard, Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';

export default function Auth() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const checkoutParam = searchParams.get('checkout');
  const { isAuthenticated, isLoading, session, devLogin } = useAuth();
  const { isCheckingAccess, hasAccess, reason } = useAccountAccess({ isAuthenticated, session });
  const [isStartingGoogle, setIsStartingGoogle] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const attemptedAutoCheckout = useRef(false);
  const routeDecision = getAuthRouteDecision({
    isLoading,
    isAuthenticated,
    isCheckingAccess,
    hasAccess,
  });

  useEffect(() => {
    if (routeDecision === 'redirectHome') {
      navigate('/', { replace: true });
    }
  }, [navigate, routeDecision]);

  useEffect(() => {
    if (checkoutParam === 'cancelled') {
      toast.message('Checkout cancelled');
    }
  }, [checkoutParam]);

  const startGoogle = useCallback(async () => {
    setIsStartingGoogle(true);
    const redirectTo = getAuthCallbackUrl(window.location.origin, '/auth?checkout=start');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });

    if (error) {
      setIsStartingGoogle(false);
      toast.error('Unable to start Google sign-in');
    }
  }, []);

  const startCheckout = useCallback(async () => {
    try {
      setIsCheckingOut(true);
      const { data, error } = await supabase.functions.invoke('create-checkout-session');

      if (error) throw error;
      if (data?.alreadyActive) {
        navigate('/', { replace: true });
        return;
      }
      if (!data?.url) throw new Error('No checkout URL returned');

      window.location.href = data.url;
    } catch (error) {
      console.error('Failed to create checkout session:', error);
      toast.error('Unable to start checkout');
      setIsCheckingOut(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (
      shouldStartAutoCheckout({
        checkoutParam,
        isAuthenticated,
        hasAccess,
        isCheckingAccess,
        attemptedAutoCheckout: attemptedAutoCheckout.current,
      })
    ) {
      attemptedAutoCheckout.current = true;
      void startCheckout();
    }
  }, [checkoutParam, hasAccess, isAuthenticated, isCheckingAccess, startCheckout]);

  if (routeDecision === 'checking' || routeDecision === 'redirectHome') {
    return (
      <div className="dark min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary motion-reduce:animate-none" />
      </div>
    );
  }

  return (
    <div className="dark min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-sm border-border bg-card">
        <CardContent className="py-8">
          <div className="text-center">
            <img src={logo} alt="Executioner" className="h-16 w-16 mx-auto mb-4" />
            <h1 className="text-xl font-semibold text-foreground mb-2">Executioner</h1>
            <p className="text-sm text-muted-foreground mb-6">
              Sign in with Google, then start your $7/month subscription.
            </p>
          </div>

          {!isAuthenticated ? (
            <Button className="w-full" onClick={startGoogle} disabled={isStartingGoogle}>
              {isStartingGoogle ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Continue with Google
            </Button>
          ) : (
            <div className="space-y-4">
              <div className="rounded-md border border-border bg-background/50 p-4 text-center">
                <div className="text-3xl font-semibold text-foreground">$7</div>
                <div className="text-sm text-muted-foreground">per month</div>
              </div>
              {reason ? <p className="text-sm text-muted-foreground text-center">{reason}</p> : null}
              <Button className="w-full" onClick={startCheckout} disabled={isCheckingOut}>
                {isCheckingOut ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
                Start Checkout
              </Button>
            </div>
          )}

          <div className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Your Google account is your login. No emailed access link is needed for public signup.</span>
          </div>

          {import.meta.env.DEV && (
            <div className="mt-8 pt-4 border-t border-border/50">
              <p className="text-xs text-muted-foreground mb-4 font-mono text-center">DEVELOPMENT MODE</p>
              <Button
                variant="outline"
                className="w-full border-yellow-500/50 hover:bg-yellow-500/10 text-yellow-500"
                onClick={() => devLogin()}
              >
                Log in as Dev User
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
