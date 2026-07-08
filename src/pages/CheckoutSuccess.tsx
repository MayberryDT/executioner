import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import logo from '@/assets/logo.png';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { getCheckoutSuccessContent, type CheckoutSuccessStatus } from '@/lib/checkoutSuccessState';

export default function CheckoutSuccess() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id');
  const [status, setStatus] = useState<CheckoutSuccessStatus>('checking');
  const content = getCheckoutSuccessContent(status, sessionId);

  useEffect(() => {
    let cancelled = false;

    async function pollAccess() {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const { data } = await supabase.functions.invoke('check-access');

        if (cancelled) return;

        if (data?.active) {
          setStatus('active');
          window.setTimeout(() => navigate('/', { replace: true }), 800);
          return;
        }

        await new Promise((resolve) => window.setTimeout(resolve, 1500));
      }

      if (!cancelled) setStatus('delayed');
    }

    void pollAccess();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="dark min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-sm border-border bg-card">
        <CardContent className="py-8 text-center">
          <img src={logo} alt="Executioner" className="h-16 w-16 mx-auto mb-4" />
          {content.showSuccessIcon ? (
            <CheckCircle2 className="h-10 w-10 mx-auto mb-4 text-primary" />
          ) : (
            <Loader2 className="h-10 w-10 mx-auto mb-4 text-primary animate-spin" />
          )}
          <h1 className="text-xl font-semibold text-foreground mb-2">{content.heading}</h1>
          <p className="text-sm text-muted-foreground mb-6">
            {content.body}
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link to="/">Open Executioner</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
