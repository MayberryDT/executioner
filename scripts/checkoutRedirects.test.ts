import { getCheckoutSiteUrl } from '../supabase/functions/create-checkout-session/redirects';

function assertEqual(actual: string, expected: string, label: string) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
}

const appUrl = 'https://executionr.app';

assertEqual(
  getCheckoutSiteUrl('https://executionr.app', appUrl),
  'https://executionr.app',
  'app domain stays on app'
);

assertEqual(
  getCheckoutSiteUrl('https://recovery-executioner-funnel.executioner-app.pages.dev', appUrl),
  'https://recovery-executioner-funnel.executioner-app.pages.dev',
  'app preview stays on app preview'
);

assertEqual(
  getCheckoutSiteUrl('https://executionr.com', appUrl),
  appUrl,
  'landing apex redirects checkout completion to app'
);

assertEqual(
  getCheckoutSiteUrl('https://www.executionr.com', appUrl),
  appUrl,
  'landing www redirects checkout completion to app'
);

assertEqual(
  getCheckoutSiteUrl('https://recovery-executioner-landing.executioner-landing.pages.dev', appUrl),
  appUrl,
  'landing preview redirects checkout completion to app'
);

assertEqual(getCheckoutSiteUrl('https://example.com', appUrl), appUrl, 'unknown origin falls back to app');

console.log('checkout redirect tests passed');
