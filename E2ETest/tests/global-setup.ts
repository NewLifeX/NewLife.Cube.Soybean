import { chromium, request as playwrightRequest } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fieldValue } from './helpers';

const authFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.auth/admin.json');

/** 从登录响应中取出访问令牌；字段大小写随服务端序列化配置变化 */
function pickToken(data: Record<string, unknown> | undefined) {
  if (!data) return { accessToken: '', refreshToken: '' };

  return {
    accessToken: String(fieldValue(data, 'accessToken') ?? fieldValue(data, 'access_token') ?? fieldValue(data, 'Token') ?? ''),
    refreshToken: String(
      fieldValue(data, 'refreshToken') ?? fieldValue(data, 'refresh_token') ?? fieldValue(data, 'RefreshToken') ?? ''
    )
  };
}

/**
 * 全局登录：API 登录拿 Cookie + Token，写入浏览器 storageState。
 *
 * Cube 菜单等 MVC 接口读登录 Cookie，实体接口读 Authorization，
 * 两者都必须带进后续用例，只写 localStorage 会导致动态菜单缺失。
 */
export default async function globalSetup() {
  const baseURL = process.env.E2E_BASE_URL || `http://localhost:${process.env.E2E_PORT || 7126}`;
  const userName = process.env.E2E_ADMIN_USER || 'admin';
  const password = process.env.E2E_ADMIN_PASS || 'admin';

  const api = await playwrightRequest.newContext({ baseURL, ignoreHTTPSErrors: true });
  const response = await api.post('/Auth/Login', { data: { username: userName, password, remember: true } });
  if (!response.ok()) throw new Error(`登录失败：HTTP ${response.status()}`);

  const body = await response.json();
  if (fieldValue(body, 'code') !== 0) {
    throw new Error(`登录失败：${fieldValue(body, 'message') ?? JSON.stringify(body)}`);
  }

  const { accessToken, refreshToken } = pickToken(fieldValue(body, 'data') as Record<string, unknown> | undefined);
  if (!accessToken) throw new Error('登录响应缺少访问令牌');

  const apiState = await api.storageState();
  await api.dispose();

  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
  if (apiState.cookies.length) await context.addCookies(apiState.cookies);

  const page = await context.newPage();
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(
    ([token, refresh]) => {
      localStorage.setItem('HY_token', JSON.stringify(token));
      if (refresh) localStorage.setItem('HY_refreshToken', JSON.stringify(refresh));
      else localStorage.removeItem('HY_refreshToken');
      localStorage.setItem('HY_lang', JSON.stringify('zh-CN'));
    },
    [accessToken, refreshToken]
  );

  fs.mkdirSync(path.dirname(authFile), { recursive: true });
  await context.storageState({ path: authFile });
  await browser.close();
}
