import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, verifyPassword } from '../src/auth.js';

test('password verification accepts the matching password and rejects a different one', async () => {
  const { salt, hash } = await hashPassword('a secure test password');

  assert.equal(await verifyPassword('a secure test password', salt, hash), true);
  assert.equal(await verifyPassword('a different password', salt, hash), false);
});

test('password hashes use a new salt for each account', async () => {
  const first = await hashPassword('a secure test password');
  const second = await hashPassword('a secure test password');

  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
});
