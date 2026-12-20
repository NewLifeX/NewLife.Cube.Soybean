import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveDownloadFilename } from '../src/shared/profile-export';

test('个人数据导出：优先解析 filename* 并解码 UTF-8，其次解析普通 filename', () => {
  assert.equal(
    resolveDownloadFilename("attachment; filename*=UTF-8''%E7%94%A8%E6%88%B7-personal-data-20261221.json"),
    '用户-personal-data-20261221.json'
  );
  assert.equal(
    resolveDownloadFilename('attachment; filename="admin-personal-data-20261221.json"'),
    'admin-personal-data-20261221.json'
  );
});

test('个人数据导出：缺失或非法文件名回退默认值，并去掉路径分隔符', () => {
  assert.equal(resolveDownloadFilename(undefined), 'personal-data.json');
  assert.equal(resolveDownloadFilename('attachment'), 'personal-data.json');
  assert.equal(resolveDownloadFilename('attachment; filename="../../evil.json"'), 'evil.json');
  assert.equal(resolveDownloadFilename('attachment; filename="a:b?.json"'), 'a_b_.json');
});
