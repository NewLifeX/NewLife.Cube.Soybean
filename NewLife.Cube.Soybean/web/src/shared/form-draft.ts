/**
 * 实体/设置表单的会话草稿。
 *
 * 只保存输入值，不保存权限、附件或服务端字段；按“命名空间+接口+主键+模式”隔离。
 * 提交前记录修订号，只有当前草稿仍对应这次修订时才允许被成功回调删除，
 * 避免慢保存期间产生的新输入被旧成功回调清掉。
 */
export interface FormDraft {
  revision: string;
  values: Record<string, unknown>;
}

const scopeKey = (scope: string) => `soybean-form-draft:${scope}`;

/** 不同接口、对象和模式各自隔离；名称不参与 ID 或路径拼接 */
export function formDraftScope(values: {
  namespace: string;
  collection: string;
  key?: number | string | null;
  mode?: string;
}): string {
  return JSON.stringify([values.namespace, values.collection, values.key ?? 'new', values.mode ?? 'edit']);
}

function validValue(item: unknown): boolean {
  if (item === null) return true;
  if (typeof item === 'string') return item.length <= 20000;
  if (typeof item === 'number') return Number.isFinite(item);
  return typeof item === 'boolean';
}

/** 读取草稿；单个损坏字段只忽略自身，没有可用输入时返回 null */
export function readDraft(storage: Pick<Storage, 'getItem'>, scope: string): FormDraft | null {
  try {
    const draft = JSON.parse(storage.getItem(scopeKey(scope)) ?? 'null') as Partial<FormDraft> | null;
    if (!draft || typeof draft !== 'object' || !draft.values || typeof draft.values !== 'object' || Array.isArray(draft.values)) {
      return null;
    }
    if (Object.keys(draft.values).length > 128 || Object.hasOwn(draft.values, '__proto__')) return null;

    const values: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(draft.values)) {
      if (Array.isArray(value) ? value.every(validValue) : validValue(value)) values[key] = value;
    }
    return Object.keys(values).length
      ? { revision: typeof draft.revision === 'string' ? draft.revision : '', values }
      : null;
  } catch {
    return null;
  }
}

/** 写入草稿并返回带新修订号的快照 */
export function writeDraft(
  storage: Pick<Storage, 'setItem'>,
  scope: string,
  values: Record<string, unknown>
): FormDraft {
  const draft: FormDraft = {
    revision: `${Date.now()}:${Math.random().toString(36).slice(2)}`,
    values: { ...values }
  };
  storage.setItem(scopeKey(scope), JSON.stringify(draft));
  return draft;
}

/** 成功保存：只有修订未变化时才删除草稿 */
export function removeSavedDraft(
  storage: Pick<Storage, 'getItem' | 'removeItem'>,
  scope: string,
  revision: string
): boolean {
  try {
    const current = readDraft(storage, scope);
    if (!current || current.revision !== revision) return false;
    storage.removeItem(scopeKey(scope));
    return true;
  } catch {
    return false;
  }
}

/** 用户明确放弃修改时删除草稿 */
export function removeDraft(storage: Pick<Storage, 'removeItem'>, scope: string): void {
  try {
    storage.removeItem(scopeKey(scope));
  } catch {
    // 浏览器禁用存储不影响继续编辑
  }
}
