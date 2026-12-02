/**
 * 表单呈现与提交的纯逻辑。
 *
 * - 预设默认值（`form.patch[字段].defaultValue`）在新增时作为初值，提交时留空回填；
 * - `requiredWhen`/`visibleWhen` 由皮肤求值；
 * - 虚拟字段（`virtual=true`）只渲染不提交；
 * - 多选值提交时转逗号串，避免后端 String 绑定报错。
 */
import type { DataField } from '@newlifex/cube';

/** 字段呈现补丁（与共享包 PagePreset 的 patch 对齐，额外支持默认值） */
export interface FormFieldPatch {
  /** 新增默认值 */
  defaultValue?: unknown;
  /** 隐藏条件 */
  visibleWhen?: (model: Record<string, unknown>) => boolean;
  /** 必填条件 */
  requiredWhen?: (model: Record<string, unknown>) => boolean;
}

/** 表单预设 */
export interface FormPreset {
  /** 字段补丁（大小写不敏感的字段名键） */
  patch?: Record<string, FormFieldPatch>;
  /** 列数 */
  columns?: 1 | 2 | 3;
  /** 分组方式 */
  groupBy?: 'auto' | 'category' | 'tabs' | 'flat' | 'sections';
}

/** 取字段补丁（字段名大小写不敏感） */
export function fieldPatchOf(preset: FormPreset | null | undefined, name: string): FormFieldPatch | undefined {
  const patch = preset?.patch;
  if (!patch || !name) return undefined;
  const key = Object.keys(patch).find(item => item.toLowerCase() === name.toLowerCase());
  return key ? patch[key] : undefined;
}

/**
 * 应用默认值：仅填充空值，不覆盖已有输入
 *
 * @param model 表单值
 * @param fields 表单字段
 * @param preset 表单预设
 * @returns 新表单值
 */
export function applyPresetDefaults(
  model: Record<string, unknown>,
  fields: DataField[],
  preset: FormPreset | null | undefined
): Record<string, unknown> {
  const next = { ...model };
  for (const field of fields ?? []) {
    const patch = fieldPatchOf(preset, field.name);
    if (!patch || patch.defaultValue === undefined) continue;
    const value = next[field.name];
    if (value === null || value === undefined || value === '') next[field.name] = patch.defaultValue;
  }
  return next;
}

/** 字段是否可见（按 visibleWhen 求值） */
export function isFieldVisible(
  field: DataField,
  model: Record<string, unknown>,
  preset?: FormPreset | null
): boolean {
  if (field.visible === false) return false;
  const patch = fieldPatchOf(preset, field.name);
  return patch?.visibleWhen ? patch.visibleWhen(model) !== false : true;
}

/** 字段是否必填（requiredWhen 优先于静态 required） */
export function isFieldRequired(
  field: DataField,
  model: Record<string, unknown>,
  preset?: FormPreset | null
): boolean {
  const patch = fieldPatchOf(preset, field.name);
  if (patch?.requiredWhen) return patch.requiredWhen(model) === true;
  return field.required === true;
}

/** 是否虚拟字段（只渲染不提交） */
export function isVirtualField(field: DataField): boolean {
  return field.virtual === true || Boolean(field.mapField);
}

/** 表单分组方式 */
export type FormLayout = 'flat' | 'sections' | 'tabs';

/**
 * 解析表单布局
 *
 * - 显式 groupBy 优先（category 视作 sections）；
 * - auto：分类 ≤1 平铺；分类 2~3 且字段 ≤24 分区；更多分类或更多字段切页签。
 *
 * @param fields 表单字段
 * @param preset 表单预设
 * @returns 布局方式
 */
export function resolveFormLayout(fields: DataField[], preset?: FormPreset | null): FormLayout {
  const mode = preset?.groupBy;
  if (mode === 'flat' || mode === 'tabs' || mode === 'sections') return mode;
  if (mode === 'category') return 'sections';

  const categories = new Set((fields ?? []).map(field => String(field.category ?? '').trim()));
  const count = fields?.length ?? 0;
  if (categories.size <= 1) return 'flat';
  if (categories.size <= 3 && count <= 24) return 'sections';
  return 'tabs';
}

/** 首个包含可编辑字段的分组下标（修复新增弹窗默认落在只读页签） */
export function firstEditableGroupIndex(
  groups: Array<{
    fields: Array<{
      readOnly?: boolean;
      primaryKey?: boolean;
      virtual?: boolean;
      field?: { readOnly?: boolean; primaryKey?: boolean; virtual?: boolean };
    }>;
  }>
): number {
  const editable = (item: {
    readOnly?: boolean;
    primaryKey?: boolean;
    virtual?: boolean;
    field?: { readOnly?: boolean; primaryKey?: boolean; virtual?: boolean };
  }) => {
    const field = item.field ?? item;
    return field.readOnly !== true && field.primaryKey !== true && field.virtual !== true;
  };
  const index = groups.findIndex(group => group.fields.some(editable));
  return index >= 0 ? index : 0;
}

/**
 * 提交模型序列化
 *
 * - 虚拟/映射展示字段与只读字段不提交；
 * - 多选数组转逗号串；
 * - undefined 与空串剔除（nullable 字段保留空串以清空旧值）。
 *
 * @param fields 表单字段
 * @param model 表单值
 * @param submitKeys 字段提交键（映射字段取关联键）；缺省用字段名
 * @returns 提交载荷
 */
export function serializeSubmitModel(
  fields: DataField[],
  model: Record<string, unknown>,
  submitKeys?: (field: DataField) => string | undefined
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields ?? []) {
    const key = submitKeys?.(field) ?? field.name;
    if (!key) continue;
    if (field.virtual === true) continue;
    if (field.mapField && key === field.name) continue;
    if (field.readOnly === true || field.primaryKey === true) continue;

    const value = model[field.name];
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      const csv = value.map(item => String(item)).join(',');
      if (csv) payload[key] = csv;
      continue;
    }
    if (typeof value === 'string' && value.trim() === '' && field.nullable !== true) continue;
    payload[key] = value;
  }
  return payload;
}
