import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type AuthRouteInitDeps,
  type AuthRouteInitializer,
  createAuthRouteInitializer
} from '../src/shared/auth-route-init';

/** 可手动完成的异步结果 */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** 记录调用次数与回写结果的假依赖 */
function createHarness(overrides: Partial<AuthRouteInitDeps<string[]>> = {}) {
  const calls = { loadUserInfo: 0, loadMenuTree: 0, failed: 0 };
  const state = { hasUserInfo: false, applied: [] as string[][] };

  const deps: AuthRouteInitDeps<string[]> = {
    hasUserInfo: () => state.hasUserInfo,
    loadUserInfo: async () => {
      calls.loadUserInfo += 1;
      state.hasUserInfo = true;
      return true;
    },
    loadMenuTree: async () => {
      calls.loadMenuTree += 1;
      return ['菜单'];
    },
    applyMenuTree: tree => {
      state.applied.push(tree);
    },
    onMenuTreeFailed: async () => {
      calls.failed += 1;
    },
    ...overrides
  };

  return { deps, calls, state };
}

test('auth-route-init: 正常初始化先拉用户信息再拉菜单并回写', async () => {
  const { deps, calls, state } = createHarness();
  const initializer = createAuthRouteInitializer(deps);

  assert.equal(await initializer.init(), true);
  assert.deepEqual(state.applied, [['菜单']]);
  assert.equal(calls.loadUserInfo, 1);
  assert.equal(calls.loadMenuTree, 1);
});

test('auth-route-init: 首次 Auth/Info 失败并同步登出，不再领取菜单也不回写', async () => {
  const info = deferred<boolean>();
  let initializer!: AuthRouteInitializer;
  const { deps, calls, state } = createHarness({
    // 与 authStore.initUserInfo 一致：失败时同步触发 resetStore，其首个同步步骤即 close()
    loadUserInfo: async () => {
      const ok = await info.promise;
      if (!ok) initializer.close();
      return ok;
    }
  });
  initializer = createAuthRouteInitializer(deps);

  const pending = initializer.init();
  info.resolve(false);

  assert.equal(await pending, false);
  assert.equal(calls.loadMenuTree, 0);
  assert.deepEqual(state.applied, []);
  assert.equal(calls.failed, 0);
});

test('auth-route-init: 登出开始后到达的旧菜单响应不回写，且不触发失败登出', async () => {
  const tree = deferred<string[]>();
  const { deps, calls, state } = createHarness({ loadMenuTree: () => tree.promise });
  state.hasUserInfo = true;
  const initializer = createAuthRouteInitializer(deps);

  const pending = initializer.init();
  initializer.close();
  tree.resolve(['旧用户菜单']);

  assert.equal(await pending, false);
  assert.deepEqual(state.applied, []);
  assert.equal(calls.failed, 0);
});

test('auth-route-init: 登出期间调用初始化直接拒绝，重置完成后才可重新初始化', async () => {
  const { deps, calls, state } = createHarness();
  state.hasUserInfo = true;
  const initializer = createAuthRouteInitializer(deps);

  initializer.close();
  // 登出异步进行中，守卫/页面又触发了初始化：不得领取新令牌
  assert.equal(await initializer.init(), false);
  assert.equal(calls.loadMenuTree, 0);
  assert.deepEqual(state.applied, []);

  initializer.open();
  assert.equal(await initializer.init(), true);
  assert.equal(calls.loadMenuTree, 1);
  assert.deepEqual(state.applied, [['菜单']]);
});

test('auth-route-init: 并发初始化共享同一个在途 Promise，守卫等到的是同一次完成', async () => {
  const tree = deferred<string[]>();
  const { deps, calls, state } = createHarness({
    loadMenuTree: () => {
      calls.loadMenuTree += 1;
      return tree.promise;
    }
  });
  state.hasUserInfo = true;
  const initializer = createAuthRouteInitializer(deps);

  const first = initializer.init();
  const second = initializer.init();
  assert.equal(first, second);

  let secondDone = false;
  const secondFinished = second.then(() => {
    secondDone = true;
  });
  await Promise.resolve();
  assert.equal(secondDone, false, '菜单尚未注册时，等待方不能提前完成');

  tree.resolve(['菜单']);
  assert.deepEqual(await Promise.all([first, second, secondFinished]), [true, true, undefined]);
  assert.equal(calls.loadMenuTree, 1);
  assert.deepEqual(state.applied, [['菜单']]);
});

test('auth-route-init: 完成后再次初始化会重新拉取（如重新登录）', async () => {
  const { deps, calls, state } = createHarness();
  state.hasUserInfo = true;
  const initializer = createAuthRouteInitializer(deps);

  await initializer.init();
  await initializer.init();

  assert.equal(calls.loadMenuTree, 2);
});

test('auth-route-init: 菜单拉取失败只触发一次失败登出；回写抛错同样按失败处理', async () => {
  const failing = createHarness({
    loadMenuTree: async () => {
      throw new Error('menu failed');
    }
  });
  failing.state.hasUserInfo = true;
  const first = createAuthRouteInitializer(failing.deps);
  assert.equal(await first.init(), false);
  assert.equal(failing.calls.failed, 1);

  const applyThrows = createHarness({
    applyMenuTree: () => {
      throw new Error('apply failed');
    }
  });
  applyThrows.state.hasUserInfo = true;
  const second = createAuthRouteInitializer(applyThrows.deps);
  assert.equal(await second.init(), false);
  assert.equal(applyThrows.calls.failed, 1);
});

test('auth-route-init: 过期的拉取失败不再登出', async () => {
  const tree = deferred<string[]>();
  const { deps, calls, state } = createHarness({ loadMenuTree: () => tree.promise });
  state.hasUserInfo = true;
  const initializer = createAuthRouteInitializer(deps);

  const pending = initializer.init();
  initializer.close();
  tree.reject(new Error('401'));

  assert.equal(await pending, false);
  assert.equal(calls.failed, 0);
});
