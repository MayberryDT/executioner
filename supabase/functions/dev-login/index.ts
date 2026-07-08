import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dev-user-id',
};

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // CRITICAL: Only allow in dev mode - this is a security gate
  if (Deno.env.get('DEV_BYPASS_ENABLED') !== 'true') {
    console.log('DEV LOGIN: Attempted but DEV_BYPASS_ENABLED is not true');
    return new Response(JSON.stringify({ error: 'Dev mode not enabled' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // Get dev user ID from header
    const devUserId = req.headers.get('x-dev-user-id');
    
    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!devUserId || !uuidRegex.test(devUserId)) {
      console.log('DEV LOGIN: Invalid or missing X-DEV-USER-ID header');
      return new Response(JSON.stringify({ error: 'Invalid or missing X-DEV-USER-ID header' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`DEV LOGIN: Creating session for user ID: ${devUserId}`);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Get user email from auth.users
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(devUserId);
    if (authError || !authUser?.user?.email) {
      console.error('DEV LOGIN: Failed to get user:', authError);
      return new Response(JSON.stringify({ error: 'User not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const email = authUser.user.email;
    console.log(`DEV LOGIN: Found user email: ${email}`);

    // Generate magic link - this gives us an OTP we can immediately verify
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: email,
    });

    if (linkError) {
      console.error('DEV LOGIN: Failed to generate link:', linkError);
      return new Response(JSON.stringify({ error: 'Failed to generate auth link' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // The admin generateLink returns an email_otp that we can verify immediately
    const emailOtp = linkData?.properties?.email_otp;
    if (!emailOtp) {
      console.error('DEV LOGIN: No email_otp in link response');
      return new Response(JSON.stringify({ error: 'Failed to generate OTP' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('DEV LOGIN: Generated OTP, verifying to create session...');

    // Create anon client to verify the OTP and get a real session
    const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey);
    
    const { data: sessionData, error: sessionError } = await supabaseAnon.auth.verifyOtp({
      email: email,
      token: emailOtp,
      type: 'email',
    });

    if (sessionError || !sessionData?.session) {
      console.error('DEV LOGIN: Failed to verify OTP:', sessionError);
      return new Response(JSON.stringify({ error: 'Failed to create session' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('DEV LOGIN: Session created successfully');

    // Return the full session - frontend can use supabase.auth.setSession() with this
    return new Response(JSON.stringify({ 
      session: sessionData.session,
      user: sessionData.user
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('DEV LOGIN: Unexpected error:', error);
    return new Response(JSON.stringify({ error: 'Server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
