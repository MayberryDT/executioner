import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';
import { getOAuthNextUrl } from '@/lib/authRedirects';

export default function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function handleCallback() {
      try {
        console.log('Auth callback processing...');
        const nextUrl = getOAuthNextUrl(window.location.search);

        // Let Supabase client handle the auth code/token exchange
        const { data, error: sessionError } = await supabase.auth.getSession();

        if (sessionError) {
          console.error('Session error:', sessionError);
          setError('Authentication failed');
          return;
        }

        if (data.session) {
          console.log('Session established, redirecting to app...');
          navigate(nextUrl, { replace: true });
        } else {
          // Try to exchange the code from URL hash
          const hashParams = new URLSearchParams(window.location.hash.substring(1));
          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');

          if (accessToken && refreshToken) {
            const { error: setSessionError } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });

            if (setSessionError) {
              console.error('Set session error:', setSessionError);
              setError('Authentication failed');
              return;
            }

            console.log('Session set from hash, redirecting...');
            navigate(nextUrl, { replace: true });
          } else {
            // Check URL search params for code
            const urlParams = new URLSearchParams(window.location.search);
            const code = urlParams.get('code');

            if (code) {
              const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
              if (exchangeError) {
                console.error('Code exchange error:', exchangeError);
                setError(`Authentication failed: ${exchangeError.message}`);
                return;
              }
              console.log('Code exchanged successfully.');

              // Verify session immediately
              const { data: verifyData } = await supabase.auth.getSession();
              if (!verifyData.session) {
                console.error('Session not established after exchange');
                setError('Session not established');
                return;
              }

              console.log('Session verified, redirecting to app...');
              navigate(nextUrl, { replace: true });
            } else {
              console.error('No auth code or tokens found in URL');
              setError('No authentication data found in URL. Please try clicking the link again.');
            }
          }
        }
      } catch (err) {
        console.error('Callback error:', err);
        setError('Authentication failed');
      }
    }

    handleCallback();
  }, [navigate]);

  if (error) {
    return (
      <div className="dark min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <h1 className="text-xl font-semibold text-foreground">Authentication Failed</h1>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dark min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center space-y-4">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary motion-reduce:animate-none" />
        <p className="text-muted-foreground">Completing authentication...</p>
      </div>
    </div>
  );
}
