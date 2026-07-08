import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dev-user-id',
};

// Simple in-memory rate limiting
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const RATE_LIMIT_MAX = 10; // max attempts per window

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return false;
  }

  entry.count++;
  return entry.count > RATE_LIMIT_MAX;
}

async function hashAccessKey(accessKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(accessKey);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Get site URL, allowing dynamic origin for dev bypass
function getSiteUrl(origin: string | undefined): string {
  const defaultUrl = Deno.env.get('SITE_URL') || 'https://executionr.app';

  if (!origin) {
    return defaultUrl;
  }

  const allowedPatterns = [
    /^http:\/\/localhost(:\d+)?$/,           // localhost with optional port
    /^http:\/\/127\.0\.0\.1(:\d+)?$/,        // 127.0.0.1 with optional port
    /^https:\/\/executionr\.app$/,           // production domain
    /^https:\/\/www\.executionr\.app$/,       // production www domain
    /^https:\/\/executionr\.com$/,           // alternate production domain
    /^https:\/\/www\.executionr\.com$/,       // alternate production www domain
    /^https:\/\/.*--executioner\.netlify\.app$/, // Netlify deploy previews
    /^https:\/\/executioner\.netlify\.app$/,     // Netlify main site
    /^https:\/\/.*\.pages\.dev$/,            // Cloudflare Pages previews
  ];

  const isAllowed = allowedPatterns.some(pattern => pattern.test(origin));
  return isAllowed ? origin : defaultUrl;
}

// Check if subscription is valid for access
function isSubscriptionValid(
  subscriptionType: string | null,
  subscriptionStatus: string | null,
  subscriptionExpiresAt: string | null
): { valid: boolean; reason?: string } {
  // Lifetime users always have access
  if (subscriptionType === 'lifetime' || !subscriptionType) {
    return { valid: true };
  }

  // Check subscription status
  if (subscriptionStatus === 'expired') {
    return { valid: false, reason: 'Your subscription has expired. Please renew to continue.' };
  }

  // Allow access for active, canceled (still in period), and past_due (grace period)
  if (subscriptionStatus === 'active' || subscriptionStatus === 'canceled' || subscriptionStatus === 'past_due') {
    // Check if subscription period has ended
    if (subscriptionExpiresAt) {
      const expiresAt = new Date(subscriptionExpiresAt);
      const now = new Date();

      // Add 3-day grace period
      const gracePeriodEnd = new Date(expiresAt.getTime() + 3 * 24 * 60 * 60 * 1000);

      if (now > gracePeriodEnd) {
        return { valid: false, reason: 'Your subscription has expired. Please renew to continue.' };
      }
    }
    return { valid: true };
  }

  return { valid: false, reason: 'Subscription is not active.' };
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // Get client IP for rate limiting
    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0] ||
      req.headers.get('cf-connecting-ip') ||
      'unknown';

    if (isRateLimited(clientIp)) {
      console.log(`Rate limited IP: ${clientIp}`);
      return new Response(JSON.stringify({ error: 'Too many requests' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { accessKey, origin } = await req.json();

    // Create Supabase admin client (needed for both bypass and normal flow)
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // DEV bypass check - MUST be gated by environment
    const devBypassEnabled = Deno.env.get('DEV_BYPASS_ENABLED') === 'true';
    const isDevKey = accessKey === 'DEV';

    if (isDevKey) {
      // CRITICAL: Block DEV key in production
      if (!devBypassEnabled) {
        console.log('DEV bypass attempted but disabled');
        await delay(300);
        return new Response(JSON.stringify({ error: 'Invalid access key' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // DEV bypass is enabled - authenticate as dev user
      const devUserId = Deno.env.get('DEV_BYPASS_USER_ID')?.trim();

      // Validate UUID format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!devUserId) {
        console.error('DEV_BYPASS_USER_ID not configured');
        return new Response(JSON.stringify({ error: 'Server configuration error' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!uuidRegex.test(devUserId)) {
        console.error(`DEV_BYPASS_USER_ID invalid UUID format: "${devUserId}"`);
        return new Response(JSON.stringify({ error: 'Server configuration error' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Get dev user from auth
      const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(devUserId);
      if (authError || !authUser?.user?.email) {
        console.error('Failed to get dev user:', authError);
        return new Response(JSON.stringify({ error: 'Dev user not found' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const devEmail = authUser.user.email;

      // Generate magic link for dev user with dynamic redirect
      const siteUrl = getSiteUrl(origin);
      const redirectTo = `${siteUrl}/auth/callback`;

      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: devEmail,
        options: { redirectTo },
      });

      if (linkError || !linkData?.properties?.action_link) {
        console.error('Failed to generate dev magic link:', linkError);
        return new Response(JSON.stringify({ error: 'Failed to generate login link' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({
        actionLink: linkData.properties.action_link
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Standard flow: Validate access key format
    if (!accessKey || typeof accessKey !== 'string' || accessKey.length < 32) {
      await delay(300);
      console.log('Invalid access key format');
      return new Response(JSON.stringify({ error: 'Invalid access key' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Compute hash
    const accessKeyHash = await hashAccessKey(accessKey);

    const { data: accessRecord, error: accessError } = await supabaseAdmin
      .from('account_access')
      .select('user_id, email, subscription_type, subscription_status, subscription_expires_at, access_key_login_count')
      .eq('access_key_hash', accessKeyHash)
      .maybeSingle();

    if (accessError) {
      console.error('Access lookup error:', accessError);
      await delay(300);
      return new Response(JSON.stringify({ error: 'Invalid access key' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!accessRecord) {
      await delay(300);
      return new Response(JSON.stringify({ error: 'Invalid access key' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate subscription status
    const subscriptionCheck = isSubscriptionValid(
      accessRecord.subscription_type,
      accessRecord.subscription_status,
      accessRecord.subscription_expires_at
    );

    if (!subscriptionCheck.valid) {
      console.log(`Subscription invalid: ${subscriptionCheck.reason}`);
      return new Response(JSON.stringify({
        error: 'subscription_expired',
        message: subscriptionCheck.reason
      }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get user email from auth.users if not in profile
    let userEmail = accessRecord.email;
    if (!userEmail) {
      const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(accessRecord.user_id);
      if (authError || !authUser?.user?.email) {
        console.error('Failed to get user email:', authError);
        return new Response(JSON.stringify({ error: 'User email not found' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      userEmail = authUser.user.email;
    }

    // Update login stats
    await supabaseAdmin
      .from('account_access')
      .update({
        last_access_key_login_at: new Date().toISOString(),
        access_key_login_count: (accessRecord.access_key_login_count ?? 0) + 1,
      })
      .eq('user_id', accessRecord.user_id);

    // Generate one-time magic link
    const siteUrl = getSiteUrl(origin);
    const redirectTo = `${siteUrl}/auth/callback`;

    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: userEmail,
      options: {
        redirectTo,
      },
    });

    if (linkError || !linkData?.properties?.action_link) {
      console.error('Failed to generate magic link:', linkError);
      return new Response(JSON.stringify({ error: 'Failed to generate login link' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({
      actionLink: linkData.properties.action_link
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Unexpected error:', error);
    await delay(300);
    return new Response(JSON.stringify({ error: 'Server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
