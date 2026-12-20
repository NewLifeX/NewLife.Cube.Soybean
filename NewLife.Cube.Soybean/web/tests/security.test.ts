import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PASSWORD_STRENGTH_MAX, computeSecurityScore, scorePasswordStrength } from '../src/shared/security';
import { validateServerPassword } from '../src/shared/password-policy';

test('密码强度：空串 0 分，非空至少 1 分，最多 4 分', () => {
  assert.equal(scorePasswordStrength(''), 0);
  assert.equal(scorePasswordStrength('a'), 1);
  assert.equal(scorePasswordStrength('abcdefgh'), 1);
  assert.equal(scorePasswordStrength('abcdefgh1'), 2);
  assert.equal(scorePasswordStrength('Abcdefgh1'), 3);
  assert.equal(scorePasswordStrength('NewPass#2026'), 4);
  assert.equal(PASSWORD_STRENGTH_MAX, 4);
});

test('安全评分：三项保护满分 100，MFA 可用但未开启按 140 分分母计 60', () => {
  assert.equal(
    computeSecurityScore({ enable: true, mailVerified: true, mobileVerified: true, mfaAvailable: false }),
    100
  );
  assert.equal(
    computeSecurityScore({
      enable: true,
      mailVerified: true,
      mobileVerified: true,
      mfaEnabled: false,
      mfaAvailable: true
    }),
    60
  );
  assert.equal(
    computeSecurityScore({
      enable: true,
      mailVerified: true,
      mobileVerified: true,
      mfaEnabled: true,
      mfaAvailable: true
    }),
    100
  );
});

test('安全评分：缺失字段不加分，四舍五入且不出现负数', () => {
  assert.equal(computeSecurityScore({}), 0);
  assert.equal(computeSecurityScore({ enable: true }), 33);
  assert.equal(
    computeSecurityScore({ enable: true, mailVerified: true, mobileVerified: false, mfaAvailable: false }),
    67
  );
});

test('注册密码策略：关闭复杂度仅要求非空，启用时按后端正则校验', () => {
  assert.equal(validateServerPassword('', false, undefined), 'required');
  assert.equal(validateServerPassword('a', false, undefined), '');
  const strength = '^(?=.*\\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[^0-9a-zA-Z]).{8,32}$';
  assert.equal(validateServerPassword('Abcdef1!', undefined, strength), '');
  assert.equal(validateServerPassword('abcdefgh', undefined, strength), 'complexity');
  assert.equal(validateServerPassword('Abc1!', undefined, strength), 'complexity');
});

test('注册密码策略：空、星号或坏正则回退至少 5 位', () => {
  assert.equal(validateServerPassword('abcd', undefined, undefined), 'minLength');
  assert.equal(validateServerPassword('abcde', undefined, '*'), '');
  assert.equal(validateServerPassword('abcd', undefined, '['), 'minLength');
  assert.equal(validateServerPassword('abcde', undefined, '['), '');
});
