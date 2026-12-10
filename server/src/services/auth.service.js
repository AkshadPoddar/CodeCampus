import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { publicUser, User } from '../models/user.model.js';
import { RefreshSession } from '../models/refreshSession.model.js';
import { ApiError } from '../utils/ApiError.js';
import { hashRefreshToken, issueAccessToken, issueRefreshToken, verifyToken } from './token.service.js';

let authIndexes;

function ensureAuthIndexes() {
  // Explicit creation waits for a connection and keeps query buffering disabled during startup.
  authIndexes ??= Promise.all([User.createIndexes(), RefreshSession.createIndexes()]).catch((error) => {
    authIndexes = undefined;
    throw error;
  });
  return authIndexes;
}

export async function createUser({ password, fullName, email, college, department, graduationYear }, role, saltRounds) {
  // Wait for the unique index before accepting inserts, including on the first startup.
  await ensureAuthIndexes();
  if (await User.exists({ email })) throw new ApiError(409, 'An account with this email already exists');
  const passwordHash = await bcrypt.hash(password, saltRounds);
  try {
    const user = await User.create({ fullName, email, passwordHash, college, department, graduationYear, role });
    return publicUser(user);
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    throw error;
  }
}

export function createAuthService(config, databaseReady) {
  let dummyPasswordHash;

  function requireDatabase() {
    if (!databaseReady()) throw new ApiError(503, 'Database is unavailable');
  }

  async function register(input) {
    requireDatabase();
    return createUser(input, 'student', config.bcryptSaltRounds);
  }

  async function login({ email, password }) {
    requireDatabase();
    dummyPasswordHash ??= bcrypt.hash(randomBytes(32).toString('hex'), config.bcryptSaltRounds);
    const dummyHash = await dummyPasswordHash;
    const account = await User.findOne({ email }).select('+passwordHash');
    const matches = await bcrypt.compare(password, account?.passwordHash ?? dummyHash);
    const invalidCredentials = new ApiError(401, 'Invalid email or password');
    if (!account?.isActive || !matches) throw invalidCredentials;

    const user = await User.findOneAndUpdate(
      { _id: account._id, isActive: true, passwordHash: account.passwordHash },
      { $set: { lastLoginAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!user) throw invalidCredentials;

    const familyId = randomUUID();
    const expiresAt = new Date((Math.floor(Date.now() / 1000) + config.jwtRefreshSeconds) * 1000);
    const userId = String(user._id);
    const { token, tokenId, tokenHash } = issueRefreshToken(config, userId, familyId, expiresAt);
    const accessToken = issueAccessToken(config, userId);
    await ensureAuthIndexes();
    await RefreshSession.create({ _id: familyId, userId, tokenId, tokenHash, expiresAt });
    return { user: publicUser(user), accessToken, refreshToken: token, expiresAt };
  }

  async function authenticate(accessToken) {
    const claims = verifyToken(config, accessToken, 'access');
    requireDatabase();
    const user = await User.findOne({ _id: claims.sub, isActive: true });
    if (!user) throw new ApiError(401, 'Valid access token required');
    return publicUser(user);
  }

  async function refresh(refreshToken) {
    const claims = verifyToken(config, refreshToken, 'refresh');
    requireDatabase();
    const invalidSession = new ApiError(401, 'Valid refresh session required');
    const family = { _id: claims.familyId, userId: claims.sub, revokedAt: null };
    const user = await User.findOne({ _id: claims.sub, isActive: true });
    if (!user) {
      await RefreshSession.updateOne(family, { $set: { revokedAt: new Date() } });
      throw invalidSession;
    }

    const expiresAt = new Date(claims.exp * 1000);
    const { token, tokenId, tokenHash } = issueRefreshToken(config, claims.sub, claims.familyId, expiresAt);
    const accessToken = issueAccessToken(config, claims.sub);
    const activeFamily = { ...family, expiresAt: { $gt: new Date() } };
    const result = await RefreshSession.updateOne(
      { ...activeFamily, tokenId: claims.jti, tokenHash: hashRefreshToken(refreshToken) },
      { $set: { tokenId, tokenHash } },
    );
    if (result.matchedCount !== 1) {
      // A signed token with a superseded ID proves reuse within this family.
      await RefreshSession.updateOne({ ...activeFamily, tokenId: { $ne: claims.jti } },
        { $set: { revokedAt: new Date() } });
      throw invalidSession;
    }

    return { user: publicUser(user), accessToken, refreshToken: token, expiresAt };
  }

  async function logout(refreshToken) {
    let claims;
    try {
      claims = verifyToken(config, refreshToken, 'refresh');
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401) return;
      throw error;
    }
    requireDatabase();
    await RefreshSession.updateOne({ _id: claims.familyId, userId: claims.sub, revokedAt: null },
      { $set: { revokedAt: new Date() } });
  }

  return { register, login, authenticate, refresh, logout };
}
