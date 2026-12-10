import { ApiResponse } from '../utils/ApiResponse.js';
import { refreshCookieName, refreshCookieOptions } from '../utils/cookieOptions.js';

function sendSession(request, response, message, { user, accessToken, refreshToken, expiresAt }) {
  response.cookie(refreshCookieName, refreshToken, { ...refreshCookieOptions(request.app.get('env')), expires: expiresAt });
  response.json(new ApiResponse(message, { user, accessToken }));
}

export async function register(request, response) {
  const user = await request.app.locals.auth.register(request.validatedBody);
  response.status(201).json(new ApiResponse('Student account created', { user }));
}

export async function login(request, response) {
  const session = await request.app.locals.auth.login(request.validatedBody);
  sendSession(request, response, 'Signed in', session);
}

export async function refresh(request, response) {
  const session = await request.app.locals.auth.refresh(request.cookies[refreshCookieName]);
  sendSession(request, response, 'Session refreshed', session);
}

export async function logout(request, response) {
  await request.app.locals.auth.logout(request.cookies[refreshCookieName]);
  response.clearCookie(refreshCookieName, refreshCookieOptions(request.app.get('env')));
  response.json(new ApiResponse('Signed out'));
}

export function me(request, response) {
  response.json(new ApiResponse('Current user', { user: request.user }));
}
