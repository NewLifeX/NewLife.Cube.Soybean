/**
 * 安全中心展示层纯函数（只做展示，不改变服务端校验）。
 */

/** 密码强度条档位上限（4 档） */
export const PASSWORD_STRENGTH_MAX = 4;

/**
 * 为密码输入的强度打分（0-4）。
 *
 * 空串为 0；非空至少 1。长度、大小写混用、数字、特殊字符越多分越高，
 * 仅用于即时强度条展示，不改变服务端 / 既有提交校验。
 *
 * @param password 新密码原文
 * @returns 0-4 的强度档位
 */
export function scorePasswordStrength(password: string): number {
  if (!password) return 0;

  let points = 0;
  if (password.length >= 8) points++;
  if (password.length >= 12) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/\d/.test(password)) points++;
  if (/[^a-zA-Z0-9]/.test(password)) points++;

  return Math.max(1, Math.min(PASSWORD_STRENGTH_MAX, Math.ceil((points / 5) * PASSWORD_STRENGTH_MAX)));
}
