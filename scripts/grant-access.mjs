#!/usr/bin/env node

import 'dotenv/config';
import { createHash, randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const VALID_TYPES = new Set(['monthly', 'lifetime']);
const VALID_STATUSES = new Set(['active', 'canceled', 'past_due', 'expired']);

function printHelp() {
  console.log(`
Usage:
  npm run grant:access -- --email user@example.com [--type lifetime] [--send-email]

Options:
  --email       Required. Recipient email address.
  --type        monthly or lifetime. Defaults to lifetime.
  --status      active, canceled, past_due, or expired. Defaults to active.
  --expires     ISO date for monthly grants.
  --site-url    App URL for the access link. Defaults to SITE_URL or https://executionr.app.
  --send-email  Send the link through Resend. Otherwise the link is printed only.
`);
}

function parseArgs(argv) {
  const args = {
    type: 'lifetime',
    status: 'active',
    sendEmail: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--send-email') args.sendEmail = true;
    else if (arg.startsWith('--')) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      args[key] = argv[i + 1];
      i += 1;
    } else if (!args.email) {
      args.email = arg;
    }
  }

  return args;
}

function generateAccessKey() {
  return randomBytes(32).toString('base64url');
}

function hashAccessKey(accessKey) {
  return createHash('sha256').update(accessKey).digest('hex');
}

async function findUserByEmail(supabaseAdmin, email) {
  for (let page = 1; page < 25; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;

    const user = data?.users?.find((candidate) => candidate.email?.toLowerCase() === email);
    if (user) return user;
    if (!data?.users || data.users.length < 1000) return null;
  }

  return null;
}

async function ensureAuthUser(supabaseAdmin, email) {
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

async function sendEmail(email, accessLink) {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    throw new Error('RESEND_API_KEY is required with --send-email');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Executioner <noreply@executionr.com>',
      to: [email],
      subject: 'Access Link',
      html: `
        <p>This is your Executioner access link.</p>
        <p><a href="${accessLink}">${accessLink}</a></p>
        <p>This link is private. Do not share it.</p>
      `,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resend failed: ${response.status} ${body}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const email = args.email?.trim().toLowerCase();
  const type = args.type;
  const status = args.status;
  const siteUrl = (args.siteUrl || process.env.SITE_URL || 'https://executionr.app').replace(/\/$/, '');

  if (!email || !email.includes('@')) {
    throw new Error('A valid --email is required');
  }

  if (!VALID_TYPES.has(type)) {
    throw new Error('--type must be monthly or lifetime');
  }

  if (!VALID_STATUSES.has(status)) {
    throw new Error('--status must be active, canceled, past_due, or expired');
  }

  if (type !== 'lifetime' && !args.expires) {
    throw new Error('--expires is required for monthly grants');
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const userId = await ensureAuthUser(supabaseAdmin, email);
  const accessKey = generateAccessKey();
  const accessKeyHash = hashAccessKey(accessKey);
  const now = new Date().toISOString();

  const { error: profileError } = await supabaseAdmin
    .from('profiles')
    .upsert({
      id: userId,
      email,
      updated_at: now,
    }, { onConflict: 'id' });

  if (profileError) throw profileError;

  const { error: accessError } = await supabaseAdmin
    .from('account_access')
    .upsert({
      user_id: userId,
      email,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      subscription_type: type,
      subscription_status: status,
      subscription_expires_at: args.expires || null,
      subscription_canceled_at: null,
      access_key_hash: accessKeyHash,
      access_key_created_at: now,
      access_key_rotated_at: now,
      updated_at: now,
    }, { onConflict: 'user_id' });

  if (accessError) throw accessError;

  const accessLink = `${siteUrl}/k/${accessKey}`;
  if (args.sendEmail) {
    await sendEmail(email, accessLink);
  }

  console.log(`Granted ${type} access to ${email}`);
  console.log(`User ID: ${userId}`);
  console.log(`Access link: ${accessLink}`);
  if (!args.sendEmail) {
    console.log('Email was not sent. Pass --send-email to send through Resend.');
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
