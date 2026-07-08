import Stripe from 'https://esm.sh/stripe@14.14.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { isAccountAccessActive } from '../_shared/access.ts';
import { getCheckoutSiteUrl } from './redirects.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const PUBLIC_MONTHLY_PRICE_ID = Deno.env.get('STRIPE_PUBLIC_MONTHLY_PRICE_ID');

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    if (!stripeSecretKey || !PUBLIC_MONTHLY_PRICE_ID) {
      console.error('Checkout is missing Stripe configuration');
      return jsonResponse({ error: 'Server configuration error' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Sign in before checkout' }, 401);
    }

    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await supabaseUser.auth.getUser();

    if (userError || !userData.user?.email) {
      return jsonResponse({ error: 'Sign in before checkout' }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data: accessRecord, error: accessError } = await supabaseAdmin
      .from('account_access')
      .select('subscription_type, subscription_status, subscription_expires_at')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    if (accessError) {
      console.error('Checkout access lookup failed:', accessError);
      return jsonResponse({ error: 'Unable to check access' }, 500);
    }

    if (isAccountAccessActive(accessRecord).active) {
      return jsonResponse({ alreadyActive: true });
    }

    const siteUrl = getCheckoutSiteUrl(
      req.headers.get('origin'),
      Deno.env.get('SITE_URL') || 'https://executionr.app'
    );
    const stripe = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: PUBLIC_MONTHLY_PRICE_ID, quantity: 1 }],
      customer_email: userData.user.email,
      client_reference_id: userData.user.id,
      allow_promotion_codes: true,
      metadata: {
        app: 'executioner',
        access_tier: 'monthly_public',
        user_id: userData.user.id,
        email: userData.user.email,
      },
      subscription_data: {
        metadata: {
          app: 'executioner',
          access_tier: 'monthly_public',
          user_id: userData.user.id,
          email: userData.user.email,
        },
      },
      success_url: `${siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/auth?checkout=cancelled`,
    });

    return jsonResponse({ url: session.url });
  } catch (error) {
    console.error('Error creating checkout session:', error);
    return jsonResponse({ error: 'Unable to start checkout' }, 500);
  }
});
