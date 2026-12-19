import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PASSWORD_STRENGTH_MAX, scorePasswordStrength } from '../src/shared/security';

test('密码强度：空串 0 分，非空至少 1 分，最多 4 分', () => {
  assert.equal(scorePasswordStrength(''), 0);
  assert.equal(scorePasswordStrength('a'), 1);
  assert.equal(scorePasswordStrength('abcdefgh'), 1);
  assert.equal(scorePasswordStrength('abcdefgh1'), 2);
  assert.equal(scorePasswordStrength('Abcdefgh1'), 3);
  assert.equal(scorePasswordStrength('NewPass#2026'), 4);
  assert.equal(PASSWORD_STRENGTH_MAX, 4);
});
