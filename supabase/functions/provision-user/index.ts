import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { Resend } from 'https://esm.sh/resend@2.0.0';
import Stripe from 'https://esm.sh/stripe@14.14.0?target=deno';

type SubscriptionType = 'monthly' | 'annual' | 'lifetime';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const PUBLIC_MONTHLY_PRICE_ID = Deno.env.get('STRIPE_PUBLIC_MONTHLY_PRICE_ID');

const EXECUTIONER_PRICE_IDS = new Set<string>([
  PUBLIC_MONTHLY_PRICE_ID,
  Deno.env.get('STRIPE_PRICE_ANNUAL'),
  Deno.env.get('STRIPE_PRICE_LIFETIME'),
].filter(Boolean) as string[]);

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function isExecutionerPurchase(
  session: Stripe.Checkout.Session,
  stripe: Stripe
): Promise<{ isExecutioner: boolean; reason: string }> {
  const appMetadata = session.metadata?.app;
  if (appMetadata === 'executioner') {
    return { isExecutioner: true, reason: 'metadata.app=executioner' };
  }

  if (appMetadata && appMetadata !== 'executioner') {
    return { isExecutioner: false, reason: `metadata.app=${appMetadata}` };
  }

  try {
    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 20 });
    const hasExecutionerPrice = lineItems.data.some(
      (item) => item.price?.id && EXECUTIONER_PRICE_IDS.has(item.price.id)
    );

    return hasExecutionerPrice
      ? { isExecutioner: true, reason: 'legacy-price-match' }
      : { isExecutioner: false, reason: 'no-metadata-and-price-mismatch' };
  } catch (error) {
    console.error('Failed to verify checkout line items:', error);
    return { isExecutioner: false, reason: 'failed-to-verify-line-items' };
  }
}

async function hashAccessKey(accessKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(accessKey);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function generateAccessKey(): string {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  return btoa(String.fromCharCode(...randomBytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function getSubscriptionType(interval: string | null | undefined): SubscriptionType {
  if (!interval) return 'lifetime';
  if (interval === 'month') return 'monthly';
  if (interval === 'year') return 'annual';
  return 'lifetime';
}

function mapStripeStatus(subscription: Stripe.Subscription): string {
  if (subscription.status === 'active' && subscription.cancel_at_period_end) {
    return 'canceled';
  }

  if (subscription.status === 'active') {
    return 'active';
  }

  if (subscription.status === 'past_due') {
    return 'past_due';
  }

  if (subscription.status === 'canceled' || subscription.status === 'unpaid') {
    return 'expired';
  }

  return subscription.status;
}

async function findUserByEmail(supabaseAdmin: any, email: string) {
  let page = 1;

  while (page < 25) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;

    const existingUser = data?.users?.find((user: any) => user.email?.toLowerCase() === email);
    if (existingUser) return existingUser;
    if (!data?.users || data.users.length < 1000) return null;

    page += 1;
  }

  return null;
}

async function ensureAuthUser(supabaseAdmin: any, email: string): Promise<string> {
  const existingUser = await findUserByEmail(supabaseAdmin, email);
  if (existingUser) return existingUser.id;

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
  });

  if (error || !data?.user?.id) {
    throw error || new Error('Supabase auth user was not created');
  }

  return data.user.id;
}

async function sendAccessEmail(email: string, accessLink: string) {
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) {
    console.warn('RESEND_API_KEY not configured, skipping access email');
    return;
  }

  const resend = new Resend(resendApiKey);
  const { error } = await resend.emails.send({
    from: 'Executioner <noreply@executionr.com>',
    to: [email],
    subject: 'Access Link',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #0a0a0a; color: #fafafa; padding: 40px 20px; margin: 0;">
        <div style="max-width: 480px; margin: 0 auto;">
          <h1 style="color: #fafafa; font-size: 20px; font-weight: 500; margin-bottom: 32px;">Executioner</h1>
          <p style="color: #fafafa; line-height: 1.6; margin-bottom: 8px;">This is your access link.</p>
          <p style="color: #71717a; line-height: 1.6; margin-bottom: 24px; font-size: 14px;">Bookmark it. It does not get sent again.</p>
          <div style="background-color: #18181b; border: 1px solid #27272a; border-radius: 6px; padding: 16px; margin-bottom: 32px;">
            <a href="${accessLink}" style="color: #f97316; text-decoration: none; word-break: break-all; font-size: 14px; font-family: monospace;">${accessLink}</a>
          </div>
          <p style="color: #52525b; font-size: 13px; line-height: 1.6;">This link is private. Do not share it.</p>
        </div>
      </body>
      </html>
    `,
  });

  if (error) {
    console.error('Failed to send access email:', error);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const rawBody = await req.text();
    const webhookSecret = Deno.env.get('WEBHOOK_SECRET');
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');

    if (!webhookSecret || !stripeSecretKey) {
      console.error('Webhook is missing Stripe configuration');
      return jsonResponse({ error: 'Server misconfigured' }, 500);
    }

    const signature = req.headers.get('stripe-signature');
    if (!signature) {
      return jsonResponse({ error: 'Missing signature' }, 401);
    }

    const stripe = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });
    let event: Stripe.Event;

    try {
      event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      console.error('Stripe signature verification failed:', errorMessage);
      return jsonResponse({ error: 'Invalid signature' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      console.error('Webhook is missing Supabase configuration');
      return jsonResponse({ error: 'Server misconfigured' }, 500);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    switch (event.type) {
      case 'checkout.session.completed':
        return await handleCheckoutCompleted(event, stripe, supabaseAdmin);

      case 'customer.subscription.updated':
        return await handleSubscriptionUpdated(event, supabaseAdmin);

      case 'customer.subscription.deleted':
        return await handleSubscriptionDeleted(event, supabaseAdmin);

      case 'invoice.payment_failed':
        return await handlePaymentFailed(event, supabaseAdmin);

      default:
        return jsonResponse({ received: true });
    }
  } catch (error) {
    console.error('Unexpected webhook error:', error);
    return jsonResponse({ error: 'Server error' }, 500);
  }
});

async function handleCheckoutCompleted(
  event: Stripe.Event,
  stripe: Stripe,
  supabaseAdmin: any
) {
  const session = event.data.object as Stripe.Checkout.Session;
  const { isExecutioner, reason } = await isExecutionerPurchase(session, stripe);

  if (!isExecutioner) {
    console.log('Ignoring non-Executioner checkout session', { eventId: event.id, reason });
    return jsonResponse({ received: true, ignored: true, reason });
  }

  const metadataUserId = typeof session.metadata?.user_id === 'string' ? session.metadata.user_id : null;
  let email = session.customer_details?.email || null;
  let oauthUserId: string | null = null;

  if (metadataUserId) {
    const { data: authUser, error: authUserError } = await supabaseAdmin.auth.admin.getUserById(metadataUserId);

    if (authUserError || !authUser?.user?.email) {
      console.error('Checkout metadata user_id does not resolve to an auth user:', authUserError);
      return jsonResponse({ error: 'Checkout session has invalid user metadata' }, 400);
    }

    oauthUserId = authUser.user.id;
    email = authUser.user.email;
  }

  const customerId = typeof session.customer === 'string' ? session.customer : null;
  const subscriptionId = typeof session.subscription === 'string' ? session.subscription : null;

  if (!email || !customerId) {
    return jsonResponse({ error: 'Checkout session is missing required customer details' }, 400);
  }

  const normalizedEmail = email.toLowerCase().trim();
  let subscriptionType: SubscriptionType = 'lifetime';
  let subscriptionExpiresAt: string | null = null;

  if (subscriptionId) {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    const interval = subscription.items.data[0]?.price?.recurring?.interval;
    subscriptionType = getSubscriptionType(interval);
    subscriptionExpiresAt = new Date(subscription.current_period_end * 1000).toISOString();
  }

  const userId = oauthUserId || await ensureAuthUser(supabaseAdmin, normalizedEmail);
  const { data: currentAccess } = await supabaseAdmin
    .from('account_access')
    .select('subscription_type, stripe_subscription_id, access_key_hash, access_key_created_at, access_key_rotated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (subscriptionType === 'lifetime' && currentAccess?.stripe_subscription_id) {
    try {
      await stripe.subscriptions.update(currentAccess.stripe_subscription_id, {
        cancel_at_period_end: true,
      });
    } catch (error) {
      console.error('Failed to cancel previous subscription after lifetime grant:', error);
    }
  }

  const shouldPreserveLifetime = currentAccess?.subscription_type === 'lifetime' && subscriptionType !== 'lifetime';
  const shouldGenerateAccessLink = !oauthUserId;
  const accessKey = shouldGenerateAccessLink ? generateAccessKey() : null;
  const accessKeyHash = accessKey ? await hashAccessKey(accessKey) : currentAccess?.access_key_hash ?? null;
  const now = new Date().toISOString();

  const { error: profileError } = await supabaseAdmin
    .from('profiles')
    .upsert({
      id: userId,
      email: normalizedEmail,
      updated_at: now,
    }, { onConflict: 'id' });

  if (profileError) {
    console.error('Failed to upsert profile:', profileError);
    return jsonResponse({ error: 'Failed to save profile' }, 500);
  }

  const { error: accessError } = await supabaseAdmin
    .from('account_access')
    .upsert({
      user_id: userId,
      email: normalizedEmail,
      stripe_customer_id: customerId,
      stripe_subscription_id: subscriptionId,
      subscription_type: shouldPreserveLifetime ? 'lifetime' : subscriptionType,
      subscription_status: 'active',
      subscription_expires_at: shouldPreserveLifetime ? null : subscriptionExpiresAt,
      subscription_canceled_at: null,
      access_key_hash: accessKeyHash,
      access_key_created_at: accessKey ? now : currentAccess?.access_key_created_at ?? null,
      access_key_rotated_at: accessKey ? now : currentAccess?.access_key_rotated_at ?? null,
      updated_at: now,
    }, { onConflict: 'user_id' });

  if (accessError) {
    console.error('Failed to upsert account access:', accessError);
    return jsonResponse({ error: 'Failed to save access key' }, 500);
  }

  if (accessKey) {
    const siteUrl = Deno.env.get('SITE_URL') || 'https://executionr.app';
    const accessLink = `${siteUrl}/k/${accessKey}`;
    await sendAccessEmail(normalizedEmail, accessLink);
  }

  return jsonResponse({
    success: true,
    userId,
    subscriptionType: shouldPreserveLifetime ? 'lifetime' : subscriptionType,
    message: 'User provisioned successfully',
  });
}

async function handleSubscriptionUpdated(
  event: Stripe.Event,
  supabaseAdmin: any
) {
  const subscription = event.data.object as Stripe.Subscription;
  const customerId = subscription.customer as string;
  const { data: accessRecord, error: accessError } = await supabaseAdmin
    .from('account_access')
    .select('user_id, subscription_type')
    .eq('stripe_customer_id', customerId)
    .maybeSingle();

  if (accessError || !accessRecord) {
    return jsonResponse({ error: 'Billing record not found' }, 404);
  }

  if (accessRecord.subscription_type === 'lifetime') {
    return jsonResponse({ received: true, preserved: 'lifetime' });
  }

  const interval = subscription.items.data[0]?.price?.recurring?.interval;
  const updateData: Record<string, unknown> = {
    stripe_subscription_id: subscription.id,
    subscription_status: mapStripeStatus(subscription),
    subscription_type: getSubscriptionType(interval),
    subscription_expires_at: new Date(subscription.current_period_end * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  };

  if (subscription.cancel_at_period_end && subscription.canceled_at) {
    updateData.subscription_canceled_at = new Date(subscription.canceled_at * 1000).toISOString();
  } else if (!subscription.cancel_at_period_end) {
    updateData.subscription_canceled_at = null;
  }

  const { error: updateError } = await supabaseAdmin
    .from('account_access')
    .update(updateData)
    .eq('user_id', accessRecord.user_id);

  if (updateError) {
    console.error('Failed to update account access:', updateError);
    return jsonResponse({ error: 'Failed to update subscription' }, 500);
  }

  return jsonResponse({ success: true, status: updateData.subscription_status });
}

async function handleSubscriptionDeleted(
  event: Stripe.Event,
  supabaseAdmin: any
) {
  const subscription = event.data.object as Stripe.Subscription;
  const customerId = subscription.customer as string;
  const { data: accessRecord, error: accessError } = await supabaseAdmin
    .from('account_access')
    .select('user_id, subscription_type')
    .eq('stripe_customer_id', customerId)
    .maybeSingle();

  if (accessError || !accessRecord) {
    return jsonResponse({ error: 'Billing record not found' }, 404);
  }

  if (accessRecord.subscription_type === 'lifetime') {
    return jsonResponse({ received: true, preserved: 'lifetime' });
  }

  const { error: updateError } = await supabaseAdmin
    .from('account_access')
    .update({
      subscription_status: 'expired',
      subscription_canceled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', accessRecord.user_id);

  if (updateError) {
    console.error('Failed to expire account access:', updateError);
    return jsonResponse({ error: 'Failed to expire subscription' }, 500);
  }

  return jsonResponse({ success: true, message: 'Subscription expired' });
}

async function handlePaymentFailed(
  event: Stripe.Event,
  supabaseAdmin: any
) {
  const invoice = event.data.object as Stripe.Invoice;
  const customerId = invoice.customer as string;
  const { data: accessRecord, error: accessError } = await supabaseAdmin
    .from('account_access')
    .select('user_id, subscription_type')
    .eq('stripe_customer_id', customerId)
    .maybeSingle();

  if (accessError || !accessRecord) {
    return jsonResponse({ error: 'Billing record not found' }, 404);
  }

  if (accessRecord.subscription_type === 'lifetime') {
    return jsonResponse({ received: true, preserved: 'lifetime' });
  }

  const { error: updateError } = await supabaseAdmin
    .from('account_access')
    .update({
      subscription_status: 'past_due',
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', accessRecord.user_id);

  if (updateError) {
    console.error('Failed to record payment failure:', updateError);
    return jsonResponse({ error: 'Failed to update status' }, 500);
  }

  return jsonResponse({ success: true, message: 'Payment failure recorded' });
}
