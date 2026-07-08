import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { generateAccessKey, getSiteAccessLink, hashAccessKey } from '../_shared/access_key.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dev-user-id',
};

// Check if dev mode is enabled and extract dev user ID from header
function getDevUserId(req: Request): string | null {
  if (Deno.env.get('DEV_BYPASS_ENABLED') !== 'true') return null;
  const devUserId = req.headers.get('x-dev-user-id');
  if (!devUserId) return null;
  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(devUserId) ? devUserId : null;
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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    let userId: string;
    
    // Check for dev mode bypass via X-DEV-USER-ID header
    const devUserId = getDevUserId(req);
    if (devUserId) {
      console.log(`DEV MODE: Using dev user ID from header: ${devUserId}`);
      userId = devUserId;
    } else {
      // Standard auth flow via JWT
      const authHeader = req.headers.get('Authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const token = authHeader.replace('Bearer ', '');
      
      // Create Supabase client with user's token
      const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      });

      // Get the authenticated user
      const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
      
      if (userError || !user) {
        console.error('Auth error:', userError);
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      userId = user.id;
    }

    console.log(`Initializing access key for user: ${userId}`);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(userId);
    const email = authUser?.user?.email?.toLowerCase() ?? null;

    const { data: existingAccess, error: accessLookupError } = await supabaseAdmin
      .from('account_access')
      .select('user_id, access_key_hash, email')
      .eq('user_id', userId)
      .maybeSingle();

    if (accessLookupError) {
      console.error('Access lookup error:', accessLookupError);
      return new Response(JSON.stringify({ error: 'Failed to initialize access key' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!existingAccess) {
      return new Response(JSON.stringify({ error: 'No active access record found' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (existingAccess.access_key_hash) {
      console.log('User already has an access key');
      return new Response(JSON.stringify({ 
        error: 'Access key already exists. Use rotate endpoint to get a new one.',
        hasExistingKey: true
      }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate new access key
    const newAccessKey = generateAccessKey();
    const newAccessKeyHash = await hashAccessKey(newAccessKey);
    const now = new Date().toISOString();

    const { error: updateError } = await supabaseAdmin
      .from('account_access')
      .update({
        email: existingAccess.email || email,
        access_key_hash: newAccessKeyHash,
        access_key_created_at: now,
        access_key_rotated_at: now,
        updated_at: now,
      })
      .eq('user_id', userId);

    if (updateError) {
      console.error('Update error:', updateError);
      return new Response(JSON.stringify({ error: 'Failed to initialize access key' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Access key initialized successfully');

    const accessLink = getSiteAccessLink(Deno.env.get('SITE_URL'), newAccessKey);

    return new Response(JSON.stringify({ 
      accessLink,
      isNew: true
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(JSON.stringify({ error: 'Server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
