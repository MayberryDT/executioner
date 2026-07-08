import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

type ErrorType = 'invalid' | 'expired' | 'general';

export default function AccessLink() {
  const { accessKey } = useParams<{ accessKey: string }>();
  const navigate = useNavigate();
  const [error, setError] = useState<{ type: ErrorType; message: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(true);

  useEffect(() => {
    // window.history.replaceState({}, '', '/accessing'); // Removed to prevent conflict with OnboardingGuard and Redirects

    if (!accessKey) {
      setError({ type: 'invalid', message: 'Invalid access link' });
      setIsProcessing(false);
      return;
    }

    async function exchangeAccessKey() {
      try {
        const currentOrigin = window.location.origin;

        const { data, error: fnError } = await supabase.functions.invoke('access-key-exchange', {
          body: JSON.stringify({ accessKey, origin: currentOrigin }),
          headers: { 'Content-Type': 'application/json' },
        });

        if (fnError) {
          console.error('Edge function error:', fnError);
          setError({ type: 'invalid', message: 'Invalid or rotated access link' });
          setIsProcessing(false);
          return;
        }

        // Check for subscription expired error
        if (data?.error === 'subscription_expired') {
          console.log('Subscription expired');
          setError({
            type: 'expired',
            message: data.message || 'Your subscription has expired. Please renew to continue.'
          });
          setIsProcessing(false);
          return;
        }

        if (!data?.actionLink) {
          throw new Error('No action link returned');
        }

        window.location.href = data.actionLink;

      } catch (err) {
        console.error('Exchange error:', err);
        setError({ type: 'general', message: 'Failed to process access link' });
        setIsProcessing(false);
      }
    }

    exchangeAccessKey();
  }, [accessKey, navigate]);

  if (error) {
    const isExpired = error.type === 'expired';

    return (
      <div className="dark min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center space-y-4 max-w-md">
          <AlertCircle className={`h-12 w-12 mx-auto ${isExpired ? 'text-amber-500' : 'text-destructive'}`} />
          <h1 className="text-xl font-semibold text-foreground">
            {isExpired ? 'Subscription Expired' : 'Access Link Invalid'}
          </h1>
          <p className="text-muted-foreground">{error.message}</p>

          {isExpired ? (
            <div className="pt-4 space-y-3">
              <Button
                onClick={() => window.location.href = 'https://executionr.app'}
                className="w-full"
              >
                Renew Subscription
              </Button>
              <p className="text-xs text-muted-foreground">
                Visit executionr.app to renew your subscription and regain access.
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              This link may have been rotated or is no longer valid.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="dark min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center space-y-4">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary motion-reduce:animate-none" />
        <p className="text-muted-foreground">Authenticating...</p>
      </div>
    </div>
  );
}
