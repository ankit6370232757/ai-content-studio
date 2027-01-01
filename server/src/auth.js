import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import Session from './models/Session.js';

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = 'aicp_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = await scrypt(password, salt, 64);
  return { salt, hash: hash.toString('hex') };
}

export async function verifyPassword(password, salt, expectedHash) {
  const { hash } = await hashPassword(password, salt);
  const actual = Buffer.from(hash, 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function getCookie(req) {
  const cookie = req.headers.cookie?.split(';').map(part => part.trim())
    .find(part => part.startsWith(`${COOKIE_NAME}=`));
  return cookie?.slice(COOKIE_NAME.length + 1) || null;
}

function cookieOptions(maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function createSession(user, res) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await Session.create({
    user: user._id,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt
  });
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DURATION_MS / 1000}${secure}`);
}

export async function destroySession(req, res) {
  const token = getCookie(req);
  if (token) {
    await Session.deleteOne({
      tokenHash: createHash('sha256').update(token).digest('hex')
    });
  }
  res.setHeader('Set-Cookie', cookieOptions(0));
}

export function isAdminEmail(email) {
  const allowed = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(value => value.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}

export async function requireAuth(req, res, next) {
  try {
    const token = getCookie(req);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const session = await Session.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() }
    }).populate('user', 'name email role plan');

    if (!session?.user) {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    }

    req.user = session.user;
    next();
  } catch (error) {
    next(error);
  }
}

export function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role, plan: user.plan };
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin' || !isAdminEmail(req.user.email)) {
    return res.status(403).json({ error: 'Administrator access is required.' });
  }
  next();
}
