import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CUBE_THEME_FAMILIES,
  CUBE_THEME_PRESETS,
  DEFAULT_CUBE_THEME_FAMILY,
  getCubeThemePreset,
  isCubeThemeFamily
} from '../src/theme/families';

test('六套主题气质：编号唯一、主色与语义色齐全、默认清岚存在', () => {
  assert.equal(CUBE_THEME_FAMILIES.length, 6);
  assert.equal(new Set(CUBE_THEME_FAMILIES).size, 6);
  assert.ok(isCubeThemeFamily(DEFAULT_CUBE_THEME_FAMILY));
  for (const preset of CUBE_THEME_PRESETS) {
    for (const color of Object.values(preset.palette)) {
      assert.match(color, /^#[0-9a-f]{6}$/i, `${preset.id} 色值需为 6 位十六进制`);
    }
    for (const surface of [preset.light, preset.dark]) {
      for (const rgb of Object.values(surface)) {
        assert.match(rgb, /^\d{1,3} \d{1,3} \d{1,3}$/, `${preset.id} 表面需为 rgb 三元组`);
      }
    }
  }
});

test('主题气质：未知编号回退清岚，不返回空对象', () => {
  assert.equal(getCubeThemePreset('not-exist').id, 'qinglan');
  assert.equal(getCubeThemePreset(undefined).id, 'qinglan');
  assert.equal(isCubeThemeFamily('custom'), false);
});
