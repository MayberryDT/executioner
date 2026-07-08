import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import Stripe from 'https://esm.sh/stripe@14.14.0?target=deno';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function getSiteUrl(origin: string | null): string {
  const defaultUrl = Deno.env.get('SITE_URL') || 'https://executionr.app';
  if (!origin) return defaultUrl;

  const allowedOrigins = [
    /^http:\/\/localhost(:\d+)?$/,
    /^http:\/\/127\.0\.0\.1(:\d+)?$/,
    /^https:\/\/executionr\.app$/,
    /^https:\/\/www\.executionr\.app$/,
    /^https:\/\/executionr\.com$/,
    /^https:\/\/www\.executionr\.com$/,
    /^https:\/\/executioner\.netlify\.app$/,
    /^https:\/\/.*--executioner\.netlify\.app$/,
    /^https:\/\/.*\.pages\.dev$/,
  ];

  return allowedOrigins.some((pattern) => pattern.test(origin)) ? origin : defaultUrl;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Missing Authorization header' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !stripeSecretKey) {
      console.error('Portal is missing service configuration');
      return jsonResponse({ error: 'Server configuration error' }, 500);
    }

    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data: accessRecord, error: accessError } = await supabaseAdmin
      .from('account_access')
      .select('stripe_customer_id, subscription_type')
      .eq('user_id', user.id)
      .maybeSingle();

    if (accessError) {
      console.error('Account access lookup failed:', accessError);
      return jsonResponse({ error: 'Billing record unavailable' }, 500);
    }

    if (!accessRecord?.stripe_customer_id) {
      return jsonResponse({ error: 'Billing portal is available for Stripe subscribers only' }, 400);
    }

    const stripe = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });
    const sessionParams: Stripe.BillingPortal.SessionCreateParams = {
      customer: accessRecord.stripe_customer_id,
      return_url: getSiteUrl(req.headers.get('origin')),
    };

    const portalConfigurationId = Deno.env.get('STRIPE_PORTAL_CONFIGURATION_ID');
    if (portalConfigurationId) {
      sessionParams.configuration = portalConfigurationId;
    }

    const session = await stripe.billingPortal.sessions.create(sessionParams);

    return jsonResponse({ url: session.url });
  } catch (error) {
    console.error('Unexpected portal error:', error);
    return jsonResponse({ error: 'Unable to open billing portal' }, 500);
  }
});
