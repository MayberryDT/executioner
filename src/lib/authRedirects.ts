export function getAuthCallbackUrl(origin: string, next = '/auth'): string {
  const normalizedOrigin = origin.replace(/\/$/, '');
  const callback = new URL('/auth/callback', normalizedOrigin);
  callback.searchParams.set('next', next.startsWith('/') ? next : '/auth');
  return callback.toString();
}

export function getOAuthNextUrl(search: string): string {
  const params = new URLSearchParams(search);
  const next = params.get('next');

  if (!next || !next.startsWith('/') || next.startsWith('//')) {
    return '/auth';
  }

  return next;
}
