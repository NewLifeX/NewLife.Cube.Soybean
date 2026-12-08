/**
 * 登录后路由初始化（用户信息 → 菜单树 → 注册路由）的时序控制。
 *
 * 纯逻辑、依赖可注入，不依赖 router/pinia，便于单测：
 * - 并发调用共享同一个在途 Promise，守卫等待的是同一次初始化，不会出现“后一次使前一次失效”；
 * - 登出/重置开始时同步 `close()`：在途初始化的结果被丢弃，登出期间不再启动新的初始化，
 *   直到重置完成后 `open()`；
 * - 过期结果既不回写，也不触发失败登出。
 */
export interface AuthRouteInitDeps<T> {
  /** 是否已有用户信息 */
  hasUserInfo(): boolean;
  /** 拉取用户信息；失败时由实现方负责登出，并返回 false */
  loadUserInfo(): Promise<boolean>;
  /** 拉取菜单树 */
  loadMenuTree(): Promise<T>;
  /** 回写菜单树并注册路由；抛错按拉取失败处理 */
  applyMenuTree(tree: T): void;
  /** 菜单树拉取/应用失败（仅当前有效的初始化会调用） */
  onMenuTreeFailed(): Promise<void>;
}

export interface AuthRouteInitializer {
  /** 初始化；返回是否完成了菜单注册（被丢弃、失败、已关闭都为 false） */
  init(): Promise<boolean>;
  /** 登出/重置开始：同步使在途初始化失效，并拒绝新的初始化 */
  close(): void;
  /** 登出/重置完成：允许重新初始化（如再次登录） */
  open(): void;
}

/** 创建登录后路由初始化器 */
export function createAuthRouteInitializer<T>(deps: AuthRouteInitDeps<T>): AuthRouteInitializer {
  let generation = 0;
  let closed = false;
  let inflight: Promise<boolean> | undefined;

  async function run(runGeneration: number): Promise<boolean> {
    const isCurrent = () => !closed && runGeneration === generation;

    if (!deps.hasUserInfo()) {
      const ok = await deps.loadUserInfo();
      if (!ok || !isCurrent()) return false;
    }

    try {
      const tree = await deps.loadMenuTree();
      if (!isCurrent()) return false;

      deps.applyMenuTree(tree);
      return true;
    } catch {
      if (isCurrent()) await deps.onMenuTreeFailed();
      return false;
    }
  }

  return {
    init() {
      if (closed) return Promise.resolve(false);
      if (inflight) return inflight;

      const promise: Promise<boolean> = run(generation).finally(() => {
        if (inflight === promise) inflight = undefined;
      });
      inflight = promise;

      return promise;
    },
    close() {
      closed = true;
      generation += 1;
      inflight = undefined;
    },
    open() {
      closed = false;
    }
  };
}
