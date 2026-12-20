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

/** 安全评分输入（均来自 /Auth/Info 与 MFA 状态接口） */
export interface SecurityPosture {
  enable?: boolean;
  mailVerified?: boolean;
  mobileVerified?: boolean;
  mfaEnabled?: boolean;
  mfaAvailable?: boolean;
}

/**
 * 根据账号真实保护状态计算 0-100 的安全评分。
 *
 * 权重：账号启用 20、邮箱验证 20、手机验证 20、MFA 40；
 * 后端未提供 MFA 能力时不把该项计入分母，避免无端扣分。
 *
 * @param posture 当前安全保护状态
 * @returns 0-100 的整数评分
 */
export function computeSecurityScore(posture: SecurityPosture): number {
  const factors: Array<{ weight: number; earned: boolean }> = [
    { weight: 20, earned: posture.enable === true },
    { weight: 20, earned: posture.mailVerified === true },
    { weight: 20, earned: posture.mobileVerified === true }
  ];
  if (posture.mfaAvailable === true) {
    factors.push({ weight: 40, earned: posture.mfaEnabled === true });
  }

  const total = factors.reduce((sum, item) => sum + item.weight, 0);
  if (total <= 0) return 0;
  const earned = factors.reduce((sum, item) => sum + (item.earned ? item.weight : 0), 0);
  return Math.round((earned / total) * 100);
}
