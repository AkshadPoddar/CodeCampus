export const refreshCookieName = 'codecampus_refresh';

export function refreshCookieOptions(nodeEnv) {
  return { httpOnly: true, secure: nodeEnv === 'production', sameSite: 'lax', path: '/api/v1/auth' };
}
