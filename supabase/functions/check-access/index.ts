import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { isAccountAccessActive } from '../_shared/access.ts';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ active: false, reason: 'Not signed in.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await supabaseUser.auth.getUser();

  if (userError || !userData.user) {
    return jsonResponse({ active: false, reason: 'Not signed in.' }, 401);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
  const { data: accessRecord, error: accessError } = await supabaseAdmin
    .from('account_access')
    .select('subscription_type, subscription_status, subscription_expires_at')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (accessError) {
    console.error('Failed to check account access:', accessError);
    return jsonResponse({ error: 'Unable to check access' }, 500);
  }

  const decision = isAccountAccessActive(accessRecord);

  return jsonResponse({
    active: decision.active,
    reason: decision.reason,
    subscriptionType: accessRecord?.subscription_type ?? null,
    subscriptionStatus: accessRecord?.subscription_status ?? null,
    subscriptionExpiresAt: accessRecord?.subscription_expires_at ?? null,
  });
});
