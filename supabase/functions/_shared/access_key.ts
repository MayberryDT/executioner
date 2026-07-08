export async function hashAccessKey(accessKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(accessKey);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function generateAccessKey(): string {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  return btoa(String.fromCharCode(...randomBytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function getSiteAccessLink(siteUrl: string | null | undefined, accessKey: string): string {
  const normalizedSiteUrl = (siteUrl || 'https://executionr.app').replace(/\/$/, '');
  return `${normalizedSiteUrl}/k/${accessKey}`;
}
