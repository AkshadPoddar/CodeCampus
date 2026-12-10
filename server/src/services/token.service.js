import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ApiError } from '../utils/ApiError.js';

const issuer = 'codecampus-api';
const algorithm = 'HS256';
const audiences = { access: 'codecampus-api', refresh: 'codecampus-refresh' };
const objectId = /^[a-f0-9]{24}$/;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function issueAccessToken(config, userId) {
  return jwt.sign({ tokenType: 'access' }, config.jwtAccessSecret, {
    algorithm, issuer, audience: audiences.access, subject: userId, expiresIn: config.jwtAccessSeconds, jwtid: randomUUID(),
  });
}

export function issueRefreshToken(config, userId, familyId, expiresAt) {
  const tokenId = randomUUID();
  const token = jwt.sign({ tokenType: 'refresh', familyId, exp: Math.floor(expiresAt.getTime() / 1000) },
    config.jwtRefreshSecret, {
      algorithm, issuer, audience: audiences.refresh, subject: userId, jwtid: tokenId,
    });
  return { token, tokenId, tokenHash: hashRefreshToken(token) };
}

export function verifyToken(config, token, type) {
  const secret = type === 'access' ? config.jwtAccessSecret : config.jwtRefreshSecret;
  let claims;
  try {
    if (typeof token === 'string' && token.length <= 2048) {
      claims = jwt.verify(token, secret, { algorithms: [algorithm], issuer, audience: audiences[type] });
    }
  } catch (error) {
    if (!(error instanceof jwt.JsonWebTokenError)) throw error;
  }

  if (claims?.tokenType !== type || typeof claims.sub !== 'string' || !objectId.test(claims.sub)
    || !Number.isInteger(claims.exp) || typeof claims.jti !== 'string' || !uuid.test(claims.jti)
    || (type === 'refresh' && (typeof claims.familyId !== 'string' || !uuid.test(claims.familyId)))) {
    throw new ApiError(401, type === 'access' ? 'Valid access token required' : 'Valid refresh session required');
  }
  return claims;
}
