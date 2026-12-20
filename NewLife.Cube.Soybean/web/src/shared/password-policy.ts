/**
 * 密码策略（前端预校验，最终仍以后端 CubeSetting 为准）。
 */

/** 密码强度等级 */
export type PasswordStrength = 0 | 1 | 2 | 3 | 4;

/** 密码策略 */
export interface PasswordPolicy {
  /** 最小长度，缺省 6 */
  minLength?: number;
  /** 最大长度，缺省 64 */
  maxLength?: number;
  /** 必须包含小写字母 */
  requireLower?: boolean;
  /** 必须包含大写字母 */
  requireUpper?: boolean;
  /** 必须包含数字 */
  requireDigit?: boolean;
  /** 必须包含符号 */
  requireSymbol?: boolean;
}

/** 强度文案键（由皮肤本地化） */
export interface PasswordStrengthInfo {
  /** 强度等级 */
  strength: PasswordStrength;
  /** 文案键：weak/fair/good/strong */
  level: 'weak' | 'fair' | 'good' | 'strong';
  /** 已满足的规则项 */
  passed: string[];
}

/**
 * 评估密码强度
 *
 * @param password 密码
 * @param policy 策略
 * @returns 强度等级与已满足项
 */
export function evaluatePassword(password: string, policy: PasswordPolicy = {}): PasswordStrengthInfo {
  const text = password ?? '';
  const passed: string[] = [];

  if (text.length >= (policy.minLength ?? 6)) passed.push('length');
  if (/[a-z]/.test(text)) passed.push('lower');
  if (/[A-Z]/.test(text)) passed.push('upper');
  if (/\d/.test(text)) passed.push('digit');
  if (/[^A-Za-z0-9]/.test(text)) passed.push('symbol');
  if (text.length >= 12) passed.push('long');

  let score = 0;
  if (text.length >= 6) score++;
  if (text.length >= 10) score++;
  if (/[a-z]/.test(text) && /[A-Z]/.test(text)) score++;
  if (/\d/.test(text)) score++;
  if (/[^A-Za-z0-9]/.test(text)) score++;
  if (text.length >= 16) score++;

  const strength = Math.min(Math.max(score - 1, 0), 4) as PasswordStrength;
  const level = strength <= 1 ? 'weak' : strength === 2 ? 'fair' : strength === 3 ? 'good' : 'strong';
  return { strength, level, passed };
}

/**
 * 按策略校验密码
 *
 * @param password 密码
 * @param policy 策略
 * @returns 错误项键列表（空数组表示通过）
 */
export function validatePassword(password: string, policy: PasswordPolicy = {}): string[] {
  const text = password ?? '';
  const errors: string[] = [];
  if (text.length < (policy.minLength ?? 6)) errors.push('minLength');
  if (text.length > (policy.maxLength ?? 64)) errors.push('maxLength');
  if (policy.requireLower && !/[a-z]/.test(text)) errors.push('lower');
  if (policy.requireUpper && !/[A-Z]/.test(text)) errors.push('upper');
  if (policy.requireDigit && !/\d/.test(text)) errors.push('digit');
  if (policy.requireSymbol && !/[^A-Za-z0-9]/.test(text)) errors.push('symbol');
  return errors;
}

/** 两次密码是否一致 */
export function passwordsMatch(password: string, confirm: string): boolean {
  return Boolean(password) && password === confirm;
}

/**
 * 按后端下发的复杂度策略校验注册密码。
 *
 * - complexity=false：仅要求非空（登录页同样不做复杂度校验）；
 * - passwordStrength 为合法正则：整条正则匹配；
 * - 空串 / `*` / 非法正则：回退至少 5 位，避免前端完全不设防。
 *
 * @param password 密码原文
 * @param complexity 是否启用复杂度校验，缺省视为启用
 * @param strength 后端下发的 passwordStrength 正则
 * @returns 空串表示通过，否则返回错误码
 */
export function validateServerPassword(
  password: string,
  complexity: boolean | undefined,
  strength: string | undefined
): string {
  if (!password) return 'required';
  if (complexity === false) return '';

  const pattern = String(strength ?? '').trim();
  if (pattern && pattern !== '*') {
    try {
      return new RegExp(pattern).test(password) ? '' : 'complexity';
    } catch {
      // 后端下发非法正则时走最小长度兜底
    }
  }

  return password.length >= 5 ? '' : 'minLength';
}
