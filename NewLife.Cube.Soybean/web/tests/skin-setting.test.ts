import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applySkinDefaultTheme,
  hasSavedThemePreference,
  normalizeDefaultTheme,
  resolveDefaultTheme
} from '../src/shared/skin-setting';

test('皮肤主题：system 映射为 auto，兼容大小写与空白，非法值忽略', () => {
  assert.equal(normalizeDefaultTheme('system'), 'auto');
  assert.equal(normalizeDefaultTheme('AUTO'), 'auto');
  assert.equal(normalizeDefaultTheme(' dark '), 'dark');
  assert.equal(normalizeDefaultTheme(' Light '), 'light');
  assert.equal(normalizeDefaultTheme('unknown'), null);
  assert.equal(normalizeDefaultTheme(undefined), null);
  assert.equal(normalizeDefaultTheme(1), null);
});

test('皮肤主题：解析 Axios 包装、data 包装、直接对象与 PascalCase 字段', () => {
  assert.equal(resolveDefaultTheme({ data: { code: 0, data: { defaultTheme: 'dark' } } }), 'dark');
  assert.equal(resolveDefaultTheme({ data: { DefaultTheme: 'light' } }), 'light');
  assert.equal(resolveDefaultTheme({ code: 0, data: { defaultTheme: 'system' } }), 'auto');
  assert.equal(resolveDefaultTheme({ defaultTheme: 'dark' }), 'dark');
  assert.equal(resolveDefaultTheme({ data: { code: 0, data: { defaultTheme: 'blue' } } }), null);
  assert.equal(resolveDefaultTheme(null), null);
});

test('皮肤主题：已有用户偏好优先，旧版仅有 themeSettings 时视为已保存', () => {
  assert.equal(hasSavedThemePreference('Y', null), true);
  assert.equal(hasSavedThemePreference('N', { themeScheme: 'dark' }), false);
  assert.equal(hasSavedThemePreference(undefined, { themeScheme: 'dark' }), true);
  assert.equal(hasSavedThemePreference(undefined, { themeScheme: 'auto' }), true);
  assert.equal(hasSavedThemePreference(undefined, { themeScheme: 'invalid' }), false);
  assert.equal(hasSavedThemePreference(undefined, null), false);
});

test('皮肤主题：用户未保存偏好时应用站点默认值且不写本地存储', async () => {
  const storage = new Map<string, string>();
  let applied: UnionKey.ThemeScheme | null = null;
  const request = async () => ({ data: { code: 0, data: { defaultTheme: 'dark' } } });
  const mode = await applySkinDefaultTheme(
    request,
    () => hasSavedThemePreference(storage.get('cubeThemeChosen'), null),
    value => {
      applied = value;
    }
  );

  assert.equal(mode, 'dark');
  assert.equal(applied, 'dark');
  assert.equal(storage.size, 0);
});

test('皮肤主题：system 默认值映射为 auto', async () => {
  let applied: UnionKey.ThemeScheme | null = null;
  const mode = await applySkinDefaultTheme(
    async () => ({ data: { defaultTheme: 'system' } }),
    () => false,
    value => {
      applied = value;
    }
  );

  assert.equal(mode, 'auto');
  assert.equal(applied, 'auto');
});

test('皮肤主题：用户已手动选择主题时不被站点默认值覆盖', async () => {
  let applied = false;
  const mode = await applySkinDefaultTheme(
    async () => ({ data: { defaultTheme: 'dark' } }),
    () => hasSavedThemePreference('Y', null),
    () => {
      applied = true;
    }
  );

  assert.equal(mode, null);
  assert.equal(applied, false);
});

test('皮肤主题：请求期间用户主动选择主题，返回后不再覆盖', async () => {
  let chosen = false;
  let applied = false;
  const mode = await applySkinDefaultTheme(
    async () => {
      chosen = true;
      return { data: { defaultTheme: 'dark' } };
    },
    () => hasSavedThemePreference(chosen ? 'Y' : undefined, null),
    () => {
      applied = true;
    }
  );

  assert.equal(mode, null);
  assert.equal(applied, false);
});

test('皮肤主题：读取失败或值非法时静默回退，保持原主题', async () => {
  let applied = false;
  const failed = await applySkinDefaultTheme(
    async () => {
      throw new Error('network');
    },
    () => false,
    () => {
      applied = true;
    }
  );
  const invalid = await applySkinDefaultTheme(
    async () => ({ data: { defaultTheme: 'unknown' } }),
    () => false,
    () => {
      applied = true;
    }
  );

  assert.equal(failed, null);
  assert.equal(invalid, null);
  assert.equal(applied, false);
});
