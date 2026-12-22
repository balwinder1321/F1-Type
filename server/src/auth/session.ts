import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Response } from 'express';
import { config } from '../config.js';

export const SESSION_COOKIE_NAME = 'ft_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days on device until logout

interface SessionPayload {
  pid: string; // player UUID
  iat: number;
  exp: number;
  nonce: string;
}

function sign(data: string): string {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(data)
    .digest('base64url');
}

export function createSessionToken(playerId: string): string {
  const now = Date.now();
  const payload: SessionPayload = {
    pid: playerId,
    iat: now,
    exp: now + SESSION_TTL_MS,
    nonce: crypto.randomBytes(12).toString('base64url')
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = sign(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  const expectedSig = sign(encoded);

  const bufA = Buffer.from(providedSig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.pid || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

export function getPlayerIdFromRequestCookies(req: Pick<IncomingMessage, 'headers'>): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  const verified = verifySessionToken(token);
  return verified ? verified.pid : null;
}

export function setSessionCookie(res: Response, playerId: string): void {
  const token = createSessionToken(playerId);
  const useCrossSite = config.crossSiteCookies;
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true, // Hidden from JS / DevTools document.cookie
    sameSite: useCrossSite ? 'none' : 'lax',
    secure: useCrossSite || config.nodeEnv === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS
  });
}

export function clearSessionCookie(res: Response): void {
  const useCrossSite = config.crossSiteCookies;
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: useCrossSite ? 'none' : 'lax',
    secure: useCrossSite || config.nodeEnv === 'production',
    path: '/'
  });
}

/**
 * Password hashing using scrypt with random 16-byte salt and timing-safe compare.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}
