/**
 * 表单分组辅助。
 *
 * 上游 `@newlifex/cube` 尚未导出该函数，先在本仓库保留；上游提供后可删除本文件并改回共享包。
 */

/** 表单分组（内部页签） */
export interface FieldGroup<T> {
  /** 后端分类名。空串表示未分类，归入基础信息 */
  category: string;
  /** 该分组内的字段，保持原有顺序 */
  fields: T[];
}

/**
 * 按字段分类拆分为表单页签
 *
 * 未带分类的字段归入基础信息；基础信息固定排第一页签，其余分类按首次出现顺序排列。
 *
 * @param fields 表单字段（按界面顺序）
 * @param categoryOf 取字段分类的函数
 * @returns 分组列表；无字段时返回空数组
 */
export function groupFieldsByCategory<T>(
  fields: T[],
  categoryOf: (item: T) => string | null | undefined,
): FieldGroup<T>[] {
  const groups: FieldGroup<T>[] = [];
  const byCategory = new Map<string, FieldGroup<T>>();

  for (const item of fields ?? []) {
    const category = String(categoryOf(item) ?? '').trim();
    let group = byCategory.get(category);
    if (!group) {
      group = { category, fields: [] };
      byCategory.set(category, group);
      groups.push(group);
    }
    group.fields.push(item);
  }

  const basic = groups.find(group => group.category === '');
  return basic ? [basic, ...groups.filter(group => group !== basic)] : groups;
}
