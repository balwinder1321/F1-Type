import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken
} from '../src/auth/session.ts';
import { createRepository } from '../src/db/repository.ts';

test('scrypt password hashing verifies valid password and rejects wrong password', () => {
  const hash = hashPassword('ApexSpeed#2026');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('ApexSpeed#2026', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('HMAC session token rejects tampered payloads', () => {
  const token = createSessionToken('player-uuid-123');
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.pid, 'player-uuid-123');

  const [payload, sig] = token.split('.');
  const fakePayload = Buffer.from(
    JSON.stringify({ pid: 'admin-override', iat: Date.now(), exp: Date.now() + 99999, nonce: 'x' })
  ).toString('base64url');
  assert.equal(verifySessionToken(`${fakePayload}.${sig}`), null);
  assert.equal(verifySessionToken(`${payload}.tampered`), null);
});

test('Credential registration persists profile and strips private fields from output', async () => {
  const repo = createRepository();
  const uniqueEmail = `racer_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const created = await repo.registerWithCredentials(uniqueEmail, 'SecurePass!99', 'VaultDriver');

  assert.equal(created.displayName, 'VaultDriver');
  assert.equal('email' in created, false);
  assert.equal('passwordHash' in created, false);
  assert.equal('password_hash' in created, false);
  assert.equal('firebase_uid' in created, false);

  const loggedIn = await repo.loginWithCredentials(uniqueEmail, 'SecurePass!99');
  assert.equal(loggedIn.id, created.id);

  await assert.rejects(() => repo.loginWithCredentials(uniqueEmail, 'BadPass!99'));
});
