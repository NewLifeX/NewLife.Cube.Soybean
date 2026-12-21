<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { TableInstance } from 'element-plus';
import { usePageLogic } from '@newlifex/cube/pinia';
import { ApiError, EXPORT_FORMATS, resolveColumnAlign, resolveColumnWidth, resolveUrl } from '@newlifex/cube';
import type { FieldError, FieldMapping, ToolbarItem } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useAuthStore } from '@/store/modules/auth';
import { useRouteStore } from '@/store/modules/route';
import { getFieldValue } from '@/shared/field-lookup';
import { resolveMenuByPath } from '@/shared/menu-search';
import {
  columnFixedOf,
  mergeColumnPrefs,
  moveColumn,
  parseColumnPrefs,
  serializeColumnPrefs,
  setColumnFixed,
  setColumnVisible
} from '@/shared/column-prefs';
import { cellClassList, normalizeColor, resolveCellColor, resolveRowStyle } from '@/shared/cell-style';
import { estimateColumnWidth, rangeColumnClasses, resolveDeclaredColumnWidth } from '@/shared/column-width';
import { auditColumnClasses, auditColumnRole, isAuditLogPage, resolvePurposeColumnRange } from '@/shared/audit-layout';
import { hasChartData } from '@/shared/chart-map';
import { getCellRenderer, getToolbarRenderer } from '@/shared/renderers';
import { buildRolePermissionSavePayload } from '@/shared/role-permission';
import { resolvePageUrl } from '@/shared/query';
import { resolveIconName } from '@/utils/icon';
import { $t } from '@/locales';
import {
  buildFieldTogglePayload,
  buildSearchControl,
  buildTreeRows,
  canSort,
  formatCell,
  getCellLink,
  getRowValue,
  isEnableField,
  isSwitchableBooleanField,
  joinBatchKeys,
  resolveImageSrc
} from '../shared';
import DynamicSearchBar from './search-bar.vue';
import EntityFormDialog from './entity-form-dialog.vue';
import EntityChartDialog from './entity-chart-dialog.vue';

defineOptions({ name: 'EntityList' });

interface Props {
  /** 实体接口前缀，如 /Admin/User */
  type: string;
  /** 页面标题 */
  title?: string;
  /** 嵌入模式（用户详情关联列表）：隐藏新增/导入/批量操作与标题 */
  embedded?: boolean;
  /** 固定查询条件（与搜索条件合并） */
  baseQuery?: Record<string, unknown>;
  /** 初始排序（缺省按 setting.orderByKey 使用主键降序） */
  defaultSort?: { sort?: string; desc?: boolean };
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  embedded: false,
  baseQuery: () => ({}),
  defaultSort: undefined
});

const emit = defineEmits<{
  loaded: [total: number];
}>();

const route = useRoute();
const router = useRouter();

const authStore = useAuthStore();
const routeStore = useRouteStore();

const page = usePageLogic(
  cubeApi,
  props.type,
  20,
  undefined,
  authStore.cubeInfo.permission,
  Boolean(authStore.cubeInfo.isSystemAdmin)
);

const { loading, tableData, statData, listFields, searchFields, pagination } = page;
const {
  addFields,
  editFields,
  detailFields,
  canAdd,
  canEdit,
  canDelete,
  canExport,
  canImport,
  formLoading,
  pkField,
  entity
} = page;

/** 整页只读（如审计日志）：后端没有写入端点，只保留查看 */
const readOnly = computed(() => page.pageSetting.value?.isReadOnly === true);

/** 审计日志页面：结论列醒目、详细信息给足宽度（SPA-66r） */
const auditPage = computed(() => isAuditLogPage(props.type));

/** 列表页头：按当前列表实际对应的实体地址（设置中心页内切换也随之变化）从 MenuTree 匹配菜单名与 remark；嵌入列表不展示页头 */
const menuMatch = computed(() => (props.embedded ? undefined : resolveMenuByPath(routeStore.menuTree, props.type)));
const displayTitle = computed(
  () => menuMatch.value?.title || props.title || page.entity.value?.displayName || props.type
);
const menuRemark = computed(() => (props.embedded ? '' : menuMatch.value?.remark || ''));

/** 页面能力开关（/meta setting）：工具栏、勾选列、删除二次确认、双击进入编辑 */
const showToolbar = computed(() => page.pageSetting.value?.enableToolbar !== false);
const allowSelect = computed(
  () => page.pageSetting.value?.enableSelect !== false && canDelete.value && !readOnly.value && !props.embedded
);
const confirmBeforeDelete = computed(() => page.pageSetting.value?.doubleDelete !== false);
const enableRowDoubleClick = computed(() => page.pageSetting.value?.enableTableDoubleClick !== false);
const showFooter = computed(() => page.pageSetting.value?.enableFooter !== false);

const errorMessage = ref('');
/** /meta 不存在（接口型控制器）：显示降级说明页，不白屏、不 404 */
const metaUnavailable = ref(false);
const metaError = ref('');
const searchParams = ref<Record<string, unknown>>({ ...props.baseQuery });
/** 非嵌入列表用 URL 查询回填搜索表单（嵌入式关联列表有自己的 baseQuery） */
const searchInitialQuery = computed<Record<string, unknown>>(() =>
  props.embedded ? {} : (route.query as Record<string, unknown>)
);
const sortParams = ref<Record<string, unknown>>({});

/** 表头排序箭头（首次主键降序时同步显示） */
const tableDefaultSort = computed<{ prop: string; order: 'ascending' | 'descending' } | undefined>(() => {
  const sort = String(sortParams.value.sort || '');
  if (!sort) return undefined;
  return { prop: sort, order: sortParams.value.desc === false ? 'ascending' : 'descending' };
});

const controls = computed(() => searchFields.value.map(item => buildSearchControl(item.field)));

/** 后端声明为树形实体（/meta 的 setting.tree）：隐藏搜索与分页，一次取全量 */
const backendTree = computed(() => page.pageSetting.value?.tree === true);

/** 额外按树展示的层级实体：后端未声明 tree，但保留搜索与分页 */
const TREE_DISPLAY_TYPES = new Set(['/admin/department', '/cube/area']);

const treeDisplay = computed(() => backendTree.value || TREE_DISPLAY_TYPES.has(props.type.toLowerCase()));

/** 前端树形展示（部门/地区）默认展开全部节点；后端树形（菜单）保持折叠 */
const expandAll = computed(() => treeDisplay.value && !backendTree.value);

const tableRows = computed(() =>
  treeDisplay.value ? buildTreeRows(tableData.value, page.pkField.value) : tableData.value
);

/** 列设置项：树形模式下节点名虚字段不参与表格，也不出现在设置里 */
const columnSettingFields = computed(() =>
  treeDisplay.value
    ? listFields.value.filter(field => field.field.name.toLowerCase() !== 'treenodename')
    : listFields.value
);

/* ---------------- 列设置 ---------------- */

function storageKey() {
  return `${import.meta.env.VITE_STORAGE_PREFIX || ''}listColumns:${props.type}`;
}

const columnPrefs = ref(parseColumnPrefs(readColumnRaw()));

function readColumnRaw(): string | null {
  try {
    return localStorage.getItem(storageKey());
  } catch {
    return null;
  }
}

const mergedFields = computed(() => mergeColumnPrefs(columnSettingFields.value, columnPrefs.value));

const visibleFields = computed(() => {
  const fields = mergedFields.value.filter(field => field.visible);
  if (!treeDisplay.value) return fields;

  // API 列表不返回节点名虚字段，改用名称列作为树列并置于首列承载展开箭头
  const rest = fields.filter(field => field.field.name.toLowerCase() !== 'treenodename');
  const nameIndex = rest.findIndex(field => ['displayname', 'name'].includes(field.field.name.toLowerCase()));
  if (nameIndex > 0) rest.unshift(...rest.splice(nameIndex, 1));
  return rest;
});

function toggleColumn(field: FieldMapping, visible: boolean) {
  columnPrefs.value = setColumnVisible(columnPrefs.value, field.field.name, visible);
}

function shiftColumn(field: FieldMapping, delta: number) {
  columnPrefs.value = moveColumn(
    columnPrefs.value,
    mergedFields.value.map(item => item.field.name),
    field.field.name,
    delta
  );
}

watch(
  columnPrefs,
  value => {
    try {
      localStorage.setItem(storageKey(), serializeColumnPrefs(value));
    } catch {
      // 忽略存储失败（隐私模式等）
    }
  },
  { deep: true }
);

function resetColumnSetting() {
  columnPrefs.value = { order: [], hidden: [] };
}

/** 当前列的固定方向：用户偏好优先，其次元数据 */
function fixedOf(field: FieldMapping): 'left' | 'right' | undefined {
  return columnFixedOf(columnPrefs.value, field.field.name) ?? field.field.fixed;
}

function changeColumnFixed(field: FieldMapping, value: unknown) {
  const next = value === 'left' || value === 'right' ? value : '';
  columnPrefs.value = setColumnFixed(columnPrefs.value, field.field.name, next);
}

/* ---------------- 单元格样式 ---------------- */

/** 彩色文字：props.color / props.colors 按值着色 */
function cellColor(field: FieldMapping, row: Record<string, unknown>) {
  return resolveCellColor(field.field, getRowValue(row, field.field.name));
}

function cellClasses(field: FieldMapping) {
  return cellClassList(field.field);
}

/** 行底色：props.rowColor / props.rowColorField */
function rowStyle({ row }: { row: Record<string, unknown> }) {
  return resolveRowStyle(
    listFields.value.map(item => item.field),
    row
  );
}

/** 已注册的单元格渲染器（field.view）；未注册返回空 */
function customCell(field: FieldMapping, row: Record<string, unknown>) {
  const renderer = getCellRenderer(field.field.view);
  if (!renderer) return null;
  return renderer(field.field, row);
}

function customCellText(field: FieldMapping, row: Record<string, unknown>) {
  const result = customCell(field, row);
  if (result === null || result === undefined) return '';
  return typeof result === 'string' ? result : result.text;
}

function customCellLink(field: FieldMapping, row: Record<string, unknown>) {
  const result = customCell(field, row);
  return result && typeof result === 'object' ? result.link || '' : '';
}

function customCellColor(field: FieldMapping, row: Record<string, unknown>) {
  const result = customCell(field, row);
  return result && typeof result === 'object' ? normalizeColor(result.color) : '';
}

function customCellTarget(field: FieldMapping, row: Record<string, unknown>) {
  const result = customCell(field, row);
  return result && typeof result === 'object' ? result.target : undefined;
}

/* ---------------- 表格 ---------------- */

function rowKey(row: Record<string, unknown>) {
  return String(getRowValue(row, page.pkField.value) ?? '');
}

function columnLabel(field: FieldMapping) {
  return field.field.header || field.field.displayName || field.field.name;
}

/** 树列承载展开箭头与缩进，需要更宽的固定下限 */
function columnMinWidth(field: FieldMapping) {
  if (treeDisplay.value && visibleFields.value[0] === field) return 240;
  return field.field.width === 'auto' ? 120 : undefined;
}

/** 声明了 minWidth/maxWidth 的列：区间内自适应（SPA-21s） */
function columnRange(field: FieldMapping) {
  return resolvePurposeColumnRange(field.field as unknown as Record<string, unknown>, auditPage.value);
}

/**
 * 区间列的最终宽度：按表头与当前页内容估算后收敛到 [minWidth, maxWidth]。
 *
 * 必须落成具体 `width`——Element Plus 固定布局会按 `width ?? minWidth` 定死列宽，
 * 只给 `min-width` 再配 CSS `max-width` 时，区间列会一直停在最小值。
 */
function columnWidth(field: FieldMapping) {
  const range = columnRange(field);
  if (!range) return resolveColumnWidth(field.field);
  const texts = tableRows.value.map(row => cellText(field, row));
  return resolveDeclaredColumnWidth(range, field.field.width, estimateColumnWidth(range, columnLabel(field), texts, canSort(field)));
}

/** 区间列的类名：追加伸缩标记，保留字段自带样式类；审计页的结论/详情列另有用途类 */
function columnClass(field: FieldMapping) {
  const classes = [...cellClassList(field.field), ...auditColumnClasses(field.field.name, auditPage.value)];
  return rangeColumnClasses(columnRange(field), classes).join(' ') || undefined;
}

function cellLink(field: FieldMapping, row: Record<string, unknown>) {
  return getCellLink(field.field, row);
}

function cellText(field: FieldMapping, row: Record<string, unknown>) {
  if (field.field.text) return resolveUrl(field.field.text, row);
  return formatCell(field.field, row);
}

/** 同实体下钻链接（如地区父级 /Cube/Area?Id=110000、下级 ?parentId=110000） */
function drillParentId(href: string) {
  const [path, query = ''] = href.split('?');
  if (path.replace(/\/+$/, '').toLowerCase() !== props.type.toLowerCase()) return '';
  const params = new URLSearchParams(query);
  const id = params.get('parentId') || params.get('Id') || '';
  return /^\d+$/.test(id) && Number(id) > 0 ? id : '';
}

/** 点击下钻链接不跳转，直接在当前列表按父级编号过滤 */
function handleCellLinkClick(event: MouseEvent, field: FieldMapping, row: Record<string, unknown>) {
  if ((field.field.dataAction || '').toLowerCase() === 'action') {
    event.preventDefault();
    void runCellAction(field, row);
    return;
  }

  const href = cellLink(field, row);
  const [path] = href.split('?');
  // 只拦截指向本实体的链接，其余（如外链）保持默认跳转
  if (path.replace(/\/+$/, '').toLowerCase() !== props.type.toLowerCase()) return;
  event.preventDefault();
  const id = drillParentId(href);
  if (!id) return;
  searchParams.value = { ...searchParams.value, parentId: id };
  page.setPagination(1);
  loadData();
}

/** 行内动作链接（如 CronJob 的立即执行）：请求后刷新列表 */
async function runCellAction(field: FieldMapping, row: Record<string, unknown>) {
  // 动作名取链接路径最后一段（/Cube/CronJob/ExecuteNow?id={Id} → ExecuteNow），
  // 字段名只是展示列名（如 Execute），不能当作后端动作
  const href = String(field.field.url ?? '');
  const path = href.split('?')[0].replace(/\/+$/, '');
  const action = path.split('/').pop() || field.field.name;
  try {
    await cubeApi.page.postAction(props.type, action, { id: rowKey(row) });
    ElMessage.success($t('common.updateSuccess'));
    await loadData();
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  }
}

/** 图片列的图片地址；非图片字段或值不像图片地址时返回空串，退回文本渲染 */
function cellImageSrc(field: FieldMapping, row: Record<string, unknown>) {
  if (field.widget !== 'image') return '';
  return resolveImageSrc(getRowValue(row, field.field.name));
}

function cellLinkTarget(field: FieldMapping) {
  return field.field.target === '_blank' ? '_blank' : undefined;
}

/** 固定居中的列：图标、类型、数据范围、数据部门、创建者、更新者、落库值、审计日志链接、地区层级/下级/父级 */
const CENTER_COLUMNS = new Set([
  'icon',
  'type',
  'datascope',
  'datadepartmentids',
  'createuser',
  'updateuser',
  'storeddisplayname',
  'link',
  'linkid',
  'level',
  'sub',
  'parentid'
]);

/** 表头统一居中；数值列右对齐便于比较大小，其余（名称/用户/种类/类别等）统一居中 */
function columnAlign(field: FieldMapping) {
  const textAlign = field.field.textAlign;
  if (typeof textAlign === 'string' && ['left', 'center', 'right'].includes(textAlign)) return textAlign;
  if (typeof textAlign === 'number') return (['left', 'center', 'right'] as const)[textAlign] ?? 'center';

  if (CENTER_COLUMNS.has(field.field.name.toLowerCase())) return 'center';
  const typeName = (field.field.typeName || '').toLowerCase();
  const timeLike = ['date', 'datetime', 'datetimeoffset', 'time', 'timespan'].includes(typeName);
  if (timeLike) return 'center';
  return resolveColumnAlign(field.field) === 'right' ? 'right' : 'center';
}

const statText = computed(() => {
  if (!statData.value) return '';
  const row = statData.value;
  return listFields.value
    .map(field => {
      const value = getRowValue(row, field.field.name);
      if (value === undefined || value === null || value === '') return '';
      return `${columnLabel(field)} ${formatCell(field.field, row)}`;
    })
    .filter(Boolean)
    .slice(0, 6)
    .join('　');
});

/** 统计行：优先使用后端 stat；后端未下发时按当前页数值列求和（页面级合计） */
const pageStat = computed<Record<string, unknown> | null>(() => {
  if (statData.value) return statData.value;
  const rows = tableData.value;
  if (!rows.length) return null;

  const result: Record<string, unknown> = {};
  for (const item of listFields.value) {
    const field = item.field;
    if (field.virtual) continue;
    const typeName = (field.typeName || '').toLowerCase();
    const itemType = (field.itemType || '').toLowerCase();
    const numeric =
      ['int16', 'int32', 'int64', 'byte', 'decimal', 'double', 'single', 'float'].includes(typeName) ||
      ['percent', 'money', 'decimal', 'gmk', 'integer'].some(flag => itemType.includes(flag));
    if (!numeric) continue;

    let sum = 0;
    let hasValue = false;
    for (const row of rows) {
      const value = Number(getRowValue(row, field.name));
      if (!Number.isFinite(value)) continue;
      sum += value;
      hasValue = true;
    }
    if (hasValue) result[field.name] = sum;
  }
  return Object.keys(result).length ? result : null;
});

/** 统计行来源：后端 stat 或当前页合计 */
const statFromServer = computed(() => Boolean(statData.value));

/** 统计行：与表格同列格式，主键列显示“总计” */
const showStatRow = computed(
  () =>
    showFooter.value && Boolean(pageStat.value) && !treeDisplay.value && !errorMessage.value && !metaUnavailable.value
);

function summaryMethod({ columns }: { columns: Array<{ property?: string }> }) {
  const stat = pageStat.value;
  if (!stat) return columns.map(() => '');
  return columns.map(column => {
    const name = column.property || '';
    if (!name) return '';
    if (name.toLowerCase() === (page.pkField.value || 'id').toLowerCase()) return $t('page.list.statTotal');
    const field = listFields.value.find(item => item.field.name.toLowerCase() === name.toLowerCase());
    if (!field) return '';
    const value = getRowValue(stat, field.field.name);
    if (value === undefined || value === null || value === '') return '';
    return formatCell(field.field, stat);
  });
}

/* ---------------- 数据加载 ---------------- */

async function loadData() {
  errorMessage.value = '';
  try {
    await page.loadData({ ...props.baseQuery, ...searchParams.value, ...sortParams.value });
    emit('loaded', pagination.totalCount);
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

/** 首次排序是否已应用：主键降序只在进入页面时发送一次，用户改排序后不再覆盖 */
const initialSortApplied = ref(false);

/** 应用初始排序：显式 defaultSort 优先，其次 setting.orderByKey 使用主键降序 */
function applyInitialSort() {
  if (initialSortApplied.value) return;
  initialSortApplied.value = true;

  if (props.defaultSort?.sort) {
    sortParams.value = { sort: props.defaultSort.sort, desc: props.defaultSort.desc !== false };
    return;
  }
  if (page.pageSetting.value?.orderByKey) {
    // 只发 sort 会被后端解释为升序，必须同时带 desc=true
    sortParams.value = { sort: page.pkField.value, desc: true };
  }
}

async function reload() {
  errorMessage.value = '';
  metaUnavailable.value = false;
  metaError.value = '';
  try {
    await page.loadFields();
    // 后端树形列表一次取全量，分页会裁掉父节点导致树不完整；前端树形展示保留分页
    if (backendTree.value) page.setPagination(1, 1000);
    applyInitialSort();
    await loadData();
    // 字段与页头就绪后再探测图表，失败不影响列表
    if (!props.embedded) probeChart().catch(() => undefined);
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    const message = error instanceof Error ? error.message : String(error);
    // 接口型控制器没有 /meta：降级为说明页（H-07），不显示“加载失败”让用户无路可走
    if (status === 404 || /\/meta|meta.*not|not found/i.test(message)) {
      metaUnavailable.value = true;
      metaError.value = message;
      return;
    }
    errorMessage.value = message;
  }
}

/** 降级页展示的接口清单 */
const fallbackEndpoints = computed(() => [
  `GET ${props.type}/meta`,
  `GET ${props.type}`,
  `GET ${props.type}/{id}`,
  `GET ${props.type}/export`,
  `POST ${props.type}/import`
]);

function handleSearch(params: Record<string, unknown>) {
  searchParams.value = params;
  page.setPagination(1);
  loadData();
}

function handleReset() {
  searchParams.value = { ...props.baseQuery };
  page.setPagination(1);
  loadData();
}

function handleSortChange({ prop, order }: { prop: string | null; order: 'ascending' | 'descending' | null }) {
  sortParams.value = prop && order ? { sort: prop, desc: order === 'descending' } : {};
  page.setPagination(1);
  loadData();
}

function handlePageChange(pageIndex: number) {
  page.setPagination(pageIndex);
  loadData();
}

function handlePageSizeChange(pageSize: number) {
  page.setPagination(1, pageSize);
  loadData();
}

watch(
  () => props.baseQuery,
  value => {
    searchParams.value = { ...value };
    page.setPagination(1);
    loadData();
  },
  { deep: true }
);

/* ---------------- 布尔开关 / 图标 ---------------- */

const togglingKeys = ref<Set<string>>(new Set());

/** 列表布尔字段显示为开关：有修改权限且非虚拟/只读列 */
function isBooleanField(field: FieldMapping) {
  return isSwitchableBooleanField(field.field, canEdit.value, readOnly.value);
}

function toggleKey(field: FieldMapping, row: Record<string, unknown>) {
  return `${rowKey(row)}:${field.field.name}`;
}

function isToggling(field: FieldMapping, row: Record<string, unknown>) {
  return togglingKeys.value.has(toggleKey(field, row));
}

function isChecked(field: FieldMapping, row: Record<string, unknown>) {
  return Boolean(getRowValue(row, field.field.name));
}

/** 行内开关：后端 Update 为部分更新，只提交主键 + 本字段 */
async function handleBooleanChange(
  field: FieldMapping,
  row: Record<string, unknown>,
  value: string | number | boolean
) {
  const checked = value === true;
  const key = rowKey(row);
  const tk = toggleKey(field, row);
  togglingKeys.value = new Set(togglingKeys.value).add(tk);
  try {
    const payload = buildFieldTogglePayload(page.pkField.value, key, field.field.name, checked);
    await cubeApi.page.update(props.type, payload, key);
    if (isEnableField(field.field)) {
      ElMessage.success($t(checked ? 'page.list.enableSuccess' : 'page.list.disableSuccess'));
    } else {
      ElMessage.success($t('common.modifySuccess'));
    }
    await loadData();
  } catch (error) {
    // 业务错误已由请求层统一提示，这里只兜底非 ApiError（网络等）
    if (!(error instanceof ApiError)) ElMessage.error(errorText(error));
  } finally {
    const next = new Set(togglingKeys.value);
    next.delete(tk);
    togglingKeys.value = next;
  }
}

/** 图标列的 Iconify 名称；非图标字段或空值时返回空串 */
function cellIconName(field: FieldMapping, row: Record<string, unknown>) {
  if ((field.field.name || '').toLowerCase() !== 'icon') return '';
  return resolveIconName(getRowValue(row, field.field.name));
}

/* ---------------- 新增 / 编辑 / 删除 ---------------- */

const tableRef = ref<TableInstance>();
const selectedRows = ref<Record<string, unknown>[]>([]);
const formVisible = ref(false);
const formMode = ref<'add' | 'edit' | 'view'>('add');
const formRecord = ref<Record<string, unknown> | null>(null);
/** 提交失败时后端返回的字段级错误，回填到弹窗 */
const formFieldErrors = ref<FieldError[]>([]);

/** 查看模式优先使用后端下发的详情字段，未声明时退回编辑字段 */
const formFields = computed(() => {
  if (formMode.value === 'add') return addFields.value;
  if (formMode.value === 'view' && detailFields.value.length) return detailFields.value;
  return editFields.value;
});
/** 表单映射下拉的额外选项来源：列表/搜索字段中带数据字典的字段（如部门搜索项） */
const optionFields = computed(() => [...listFields.value, ...searchFields.value]);
const selectedKeys = computed(() => selectedRows.value.map(row => rowKey(row)));

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function handleSelectionChange(rows: Record<string, unknown>[]) {
  selectedRows.value = rows;
}

function openAdd() {
  formMode.value = 'add';
  formRecord.value = null;
  formFieldErrors.value = [];
  formVisible.value = true;
}

async function openEdit(row: Record<string, unknown>) {
  let record = row;
  try {
    record = await page.getDetail(rowKey(row));
  } catch {
    // 详情接口不可用时退回列表行数据
  }
  formMode.value = 'edit';
  formRecord.value = record;
  formFieldErrors.value = [];
  formVisible.value = true;
}

/** 查看详情：同样先取详情回显，弹窗只读展示 */
async function openView(row: Record<string, unknown>) {
  let record = row;
  try {
    record = await page.getDetail(rowKey(row));
  } catch {
    // 详情接口不可用时退回列表行数据
  }
  formMode.value = 'view';
  formRecord.value = record;
  formFieldErrors.value = [];
  formVisible.value = true;
}

async function handleFormSubmit(data: Record<string, unknown>) {
  if (formMode.value === 'view') {
    formVisible.value = false;
    return;
  }
  const isAdd = formMode.value === 'add';
  try {
    if (isAdd) {
      await page.add(data);
      ElMessage.success($t('common.addSuccess'));
      page.setPagination(1);
    } else {
      await page.update(data);
      // 租户上下文下普通 Update 会还原 Permission，必须再走专用接口合并保存受限权限位
      const rolePermission = buildRolePermissionSavePayload(props.type, data);
      if (rolePermission) await cubeApi.page.postAction(props.type, 'SavePermission', rolePermission);
      ElMessage.success($t('common.modifySuccess'));
    }
    formFieldErrors.value = [];
    formVisible.value = false;
    await loadData();
  } catch (error) {
    // 后端字段级错误回填弹窗，其余错误由请求层统一提示
    if (error instanceof ApiError && error.fieldErrors?.length) {
      formFieldErrors.value = error.fieldErrors;
    }
    ElMessage.error(errorText(error));
  }
}

async function handleDelete(row: Record<string, unknown>) {
  if (confirmBeforeDelete.value) {
    try {
      await ElMessageBox.confirm($t('common.confirmDelete'), $t('common.warning'), { type: 'warning' });
    } catch {
      return;
    }
  }
  try {
    await page.remove(rowKey(row));
    ElMessage.success($t('common.deleteSuccess'));
    if (tableData.value.length === 1 && pagination.pageIndex > 1) page.setPagination(pagination.pageIndex - 1);
    await loadData();
  } catch (error) {
    ElMessage.error(errorText(error));
  }
}

/** 双击行进入编辑（只读页面进入查看） */
function handleRowDoubleClick(row: Record<string, unknown>) {
  if (!enableRowDoubleClick.value) return;
  if (canEdit.value && !readOnly.value) void openEdit(row);
  else void openView(row);
}

async function handleBatchDelete() {
  const keys = selectedKeys.value;
  if (!keys.length) return;
  try {
    await ElMessageBox.confirm($t('page.list.confirmBatchDelete', { count: keys.length }), $t('common.warning'), {
      type: 'warning'
    });
  } catch {
    return;
  }
  try {
    await page.deleteSelect(keys);
    ElMessage.success($t('common.deleteSuccess'));
    tableRef.value?.clearSelection();
    if (tableData.value.length === keys.length && pagination.pageIndex > 1)
      page.setPagination(pagination.pageIndex - 1);
    await loadData();
  } catch (error) {
    ElMessage.error(errorText(error));
  }
}

/** 批量启用/停用：后端 EnableSelect/DisableSelect 接收 keys 主键集合 */
async function handleBatchEnable(enable: boolean) {
  const keys = selectedKeys.value;
  if (!keys.length) return;
  const confirmText = enable
    ? $t('page.list.confirmBatchEnable', { count: keys.length })
    : $t('page.list.confirmBatchDisable', { count: keys.length });
  try {
    await ElMessageBox.confirm(confirmText, $t('common.warning'), { type: 'warning' });
  } catch {
    return;
  }
  try {
    // 后端按逗号串解析 keys（查询串/表单/JSON 均可），数组会被当成单个值忽略
    const res = await cubeApi.page.postAction(props.type, enable ? 'enableSelect' : 'disableSelect', {
      keys: joinBatchKeys(keys)
    });
    ElMessage.success(res?.message || $t(enable ? 'page.list.enableSuccess' : 'page.list.disableSuccess'));
    tableRef.value?.clearSelection();
    selectedRows.value = [];
    await loadData();
  } catch (error) {
    if (error instanceof ApiError) ElMessage.error(error.message || $t('page.list.toolbarFailed'));
    else ElMessage.error(errorText(error) || $t('page.list.toolbarFailed'));
  }
}

/** 批量启用/停用只在列表含可切换的 Enable 字段时出现 */
const showBatchEnable = computed(() =>
  listFields.value.some(field => isEnableField(field.field) && isBooleanField(field))
);

/** 当前查询条件（去掉分页/排序），用于“删除全部”和开发工具 */
const currentConditions = computed(() => {
  const params: Record<string, unknown> = {};
  const merged = { ...props.baseQuery, ...searchParams.value };
  Object.entries(merged).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || key === 'sort' || key === 'desc') return;
    if (Array.isArray(value) && !value.length) return;
    params[key] = value;
  });
  return params;
});

const hasConditions = computed(() => Object.keys(currentConditions.value).length > 0);

/** 删除全部：按当前查询条件删除，后端拒绝无条件的全表删除 */
async function handleDeleteAll() {
  if (!hasConditions.value) {
    ElMessage.warning($t('page.list.deleteAllNeedQuery'));
    return;
  }
  try {
    await ElMessageBox.confirm($t('page.list.deleteAllConfirm'), $t('common.warning'), { type: 'warning' });
  } catch {
    return;
  }
  try {
    await cubeApi.page.deleteAll(props.type, currentConditions.value);
    ElMessage.success($t('common.deleteSuccess'));
    page.setPagination(1);
    await loadData();
  } catch (error) {
    ElMessage.error(errorText(error));
  }
}

/** 软删除恢复：列表里出现 Deleted=true 的行时提供恢复入口 */
const hasDeleteField = computed(() =>
  listFields.value.some(field => /^(deleted|isdelete|isdeleted)$/i.test(field.field.name))
);

function isDeletedRow(row: Record<string, unknown>) {
  return hasDeleteField.value && Boolean(getRowValue(row, 'Deleted') ?? getRowValue(row, 'IsDelete') ?? false);
}

async function handleRestore(row: Record<string, unknown>) {
  try {
    await ElMessageBox.confirm($t('page.list.restoreConfirm'), $t('common.warning'), { type: 'warning' });
  } catch {
    return;
  }
  try {
    await cubeApi.page.restore(props.type, rowKey(row));
    ElMessage.success($t('page.list.restoreSuccess'));
    await loadData();
  } catch (error) {
    ElMessage.error(errorText(error));
  }
}

const EXPORT_EXTENSIONS: Record<string, string> = {
  Excel: 'xlsx',
  Csv: 'csv',
  Json: 'json',
  Xml: 'xml',
  Zip: 'zip'
};

/** 导出：带 Authorization 请求 blob，再触发浏览器下载（window.open 不会带令牌头） */
async function handleExport(format: string) {
  try {
    const base = page.getExportUrl(format);
    // 导出携带当前查询条件，保证导出内容与列表筛选一致
    const query = new URLSearchParams();
    Object.entries(currentConditions.value).forEach(([key, value]) => {
      if (value === null || value === undefined || value === '') return;
      query.set(key, Array.isArray(value) ? value.join(',') : String(value));
    });
    const text = query.toString();
    const url = text ? `${base}${base.includes('?') ? '&' : '?'}${text}` : base;
    const res = await cubeApi.client.get<Blob>(url, { responseType: 'blob' });
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data as unknown as BlobPart]);
    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${entity.value?.name || props.type.split('/').pop() || 'export'}.${EXPORT_EXTENSIONS[format] || 'dat'}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(objectUrl);
  } catch {
    ElMessage.error($t('page.list.exportFailed'));
  }
}

/* ---------------- 高级：导入 ---------------- */

/** 支持的文件类型：Excel/Csv/Json/Zip，后端 Import 按扩展名自动识别 */
const IMPORT_ACCEPT = '.xls,.xlsx,.csv,.json,.zip';

const importInput = ref<HTMLInputElement | null>(null);

/** 导入结果弹窗：汇总 + 逐行失败明细（后端 C-07） */
const importResult = ref<{
  visible: boolean;
  fileName: string;
  success: boolean;
  message: string;
  total: number;
  successCount: number;
  invalidCount: number;
  failedCount: number;
  errors: Array<{ key: string; row: number; rowLabel: string; sheet: string; message: string }>;
}>({
  visible: false,
  fileName: '',
  success: false,
  message: '',
  total: 0,
  successCount: 0,
  invalidCount: 0,
  failedCount: 0,
  errors: []
});

const importSummary = computed(() => [
  { key: 'total', label: $t('page.list.importTotal'), value: importResult.value.total, tone: '' },
  {
    key: 'success',
    label: $t('page.list.importSuccessRows'),
    value: importResult.value.successCount,
    tone: 'is-success'
  },
  { key: 'invalid', label: $t('page.list.importInvalid'), value: importResult.value.invalidCount, tone: 'is-invalid' },
  { key: 'failed', label: $t('page.list.importFailedRows'), value: importResult.value.failedCount, tone: 'is-failed' }
]);

/** 归一化后端导入报告，缺失字段按 0/空处理，兼容旧版只回 message 的响应 */
function normalizeImportReport(data: unknown) {
  const source = (data ?? {}) as Record<string, unknown>;
  const raw = Array.isArray(source.errors) ? (source.errors as Array<Record<string, unknown>>) : [];
  const errors = raw.map((item, index) => {
    const row = Number(item.row ?? 0) || 0;
    return {
      key: String(index),
      row,
      rowLabel: row > 0 ? String(row) : $t('page.list.importBatch'),
      sheet: item.sheet == null ? '' : String(item.sheet),
      message: String(item.message ?? '')
    };
  });
  return {
    total: Number(source.total ?? 0) || 0,
    successCount: Number(source.success ?? 0) || 0,
    invalidCount: Number(source.invalid ?? 0) || 0,
    failedCount: Number(source.failed ?? errors.length) || 0,
    errors
  };
}

/** 单元格转 Csv：含逗号/引号/换行时加引号并转义 */
function csvCellValue(value: unknown): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 下载失败行 Csv（带 BOM，便于 Excel 打开） */
function downloadImportErrors() {
  const errors = importResult.value.errors;
  if (!errors.length) return;
  const header = [$t('page.list.importRow'), $t('page.list.importSheet'), $t('page.list.importReason')]
    .map(csvCellValue)
    .join(',');
  const lines = errors.map(item => [item.row, item.sheet, item.message].map(csvCellValue).join(','));
  const blob = new Blob([`\uFEFF${[header, ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const name = importResult.value.fileName.replace(/\.[^.]+$/, '') || 'import';
  downloadBlob(blob, `${name}_errors.csv`);
}

function openImport() {
  importInput.value?.click();
}

function handleAdvancedCommand(command: string) {
  if (command === 'import') {
    openImport();
    return;
  }
  if (command === 'deleteAll') {
    void handleDeleteAll();
    return;
  }
  if (
    command === 'developBackup' ||
    command === 'developBackupExport' ||
    command === 'developRestore' ||
    command === 'developClear'
  ) {
    // 命令名与后端 act 不是简单去前缀：备份导出对应 BackupAndExport
    const acts = {
      developBackup: 'Backup',
      developBackupExport: 'BackupAndExport',
      developRestore: 'Restore',
      developClear: 'Clear'
    } as const;
    void runDevelop(acts[command]);
    return;
  }
  void handleExport(command);
}

async function handleImportChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // 清空选择，允许再次导入同一文件
  input.value = '';
  if (!file) return;

  const ext = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
  if (!IMPORT_ACCEPT.split(',').includes(ext)) {
    ElMessage.warning($t('page.list.importUnsupported'));
    return;
  }

  try {
    const res = await page.importFile(file);
    const message = res.message || $t('page.list.importSuccess');
    const report = normalizeImportReport(res.data);
    importResult.value = {
      visible: true,
      fileName: file.name,
      success: true,
      message,
      ...report
    };
    page.setPagination(1);
    await loadData();
  } catch (error) {
    importResult.value = {
      visible: true,
      fileName: file.name,
      success: false,
      message: errorText(error) || $t('page.list.importFailed'),
      total: 0,
      successCount: 0,
      invalidCount: 0,
      failedCount: 0,
      errors: []
    };
  }
}

/* ---------------- 高级：开发工具（备份/恢复/清空） ---------------- */

/** 开发工具：后端 SysConfig.Develop + 系统管理员双开关 */
const showDevelop = computed(
  () => page.pageSetting.value?.develop === true && page.pageSetting.value?.isSystem === true && !props.embedded
);

/** 清空表只在无查询条件且列表有数据时可用，避免误删筛选后的数据 */
const canClearTable = computed(() => showDevelop.value && !hasConditions.value && pagination.totalCount > 0);

function downloadBlob(blob: Blob, fileName: string) {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(objectUrl);
}

async function runDevelop(act: 'Backup' | 'BackupAndExport' | 'Restore' | 'Clear') {
  if (!showDevelop.value) return;

  // 备份与备份导出同样属于开发工具，执行前必须二次确认
  if (act === 'Backup' || act === 'BackupAndExport') {
    try {
      await ElMessageBox.confirm($t('page.list.developBackupConfirm'), $t('common.warning'), { type: 'warning' });
    } catch {
      return;
    }
  }

  if (act === 'Restore') {
    try {
      await ElMessageBox.confirm($t('page.list.developRestoreConfirm'), $t('common.warning'), { type: 'warning' });
    } catch {
      return;
    }
  }

  if (act === 'Clear') {
    if (!canClearTable.value) {
      ElMessage.warning($t('page.list.developOnlyDev'));
      return;
    }
    const name = entity.value?.name || props.type.split('/').pop() || '';
    try {
      await ElMessageBox.prompt($t('page.list.developClearConfirm', { name }), $t('page.list.developClearTitle'), {
        type: 'warning',
        inputPlaceholder: name,
        inputValidator: value => value === name
      });
    } catch {
      return;
    }
  }

  try {
    if (act === 'BackupAndExport') {
      const res = await cubeApi.client.get<Blob>(`${props.type}/Develop`, {
        params: { act },
        responseType: 'blob'
      });
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data as unknown as BlobPart]);
      downloadBlob(blob, `${entity.value?.name || props.type.split('/').pop() || 'entity'}_${Date.now()}.gz`);
      ElMessage.success($t('page.list.developBackup'));
      return;
    }

    const res = await cubeApi.page.getAction<Record<string, unknown>>(props.type, 'Develop', { act });
    const message = String(getFieldValue(res, 'message') ?? '');
    if (message) ElMessage.success(message);
    else ElMessage.success($t('page.list.developBackup'));
    if (act === 'Restore' || act === 'Clear') {
      page.setPagination(1);
      await loadData();
    }
  } catch (error) {
    ElMessage.error(errorText(error) || $t('page.list.developFailed'));
  }
}

/* ---------------- 行内跳转（用户详情） ---------------- */

const isUserType = computed(() => props.type.toLowerCase() === '/admin/user');

/** 用户列表的昵称/名称/头像单元格可点击进入详情 */
const USER_LINK_FIELDS = new Set(['displayname', 'name', 'nickname', 'avatar']);

function isUserLinkField(field: FieldMapping) {
  return isUserType.value && USER_LINK_FIELDS.has(field.field.name.toLowerCase());
}

function userDetailPath(row: Record<string, unknown>) {
  const id = rowKey(row);
  const from = encodeURIComponent(route.fullPath);
  return `/Admin/User/Detail/${encodeURIComponent(id)}?from=${from}`;
}

function openUserDetail(row: Record<string, unknown>) {
  router.push(userDetailPath(row));
}

/* ---------------- 图表 ---------------- */

const chartVisible = ref(false);
const chartLoading = ref(false);
const chartList = ref<unknown[]>([]);

/** 图表入口是否显示：挂载时探测过一次 `/charts` 且有数据（SPA-30r）；探测失败按有入口处理，点击时再提示 */
const chartProbed = ref(false);
const chartProbeResult = ref(true);
const chartAvailable = computed(() => !chartProbed.value || chartProbeResult.value);

/** 探测 `/charts`：无数据则隐藏图表按钮，避免每个列表多一个空入口 */
async function probeChart() {
  try {
    const list = (await page.loadChart()) ?? [];
    chartProbeResult.value = hasChartData(list);
    chartList.value = Array.isArray(list) ? (list as unknown[]) : [];
  } catch {
    // 接口不可用时保留入口，由点击后的错误提示给出原因
    chartProbeResult.value = true;
  } finally {
    chartProbed.value = true;
  }
}

async function openChart() {
  chartVisible.value = true;
  chartLoading.value = true;
  try {
    chartList.value = (await page.loadChart()) ?? [];
    chartProbeResult.value = hasChartData(chartList.value);
  } catch {
    chartList.value = [];
    ElMessage.error($t('page.list.chartFailed'));
  } finally {
    chartLoading.value = false;
  }
}

/* ---------------- 工具栏自定义按钮 ---------------- */

const toolbar = computed<ToolbarItem[]>(() => page.toolbar.value ?? []);
const formPreset = computed(() => page.preset.value as unknown as import('@/shared/form-preset').FormPreset | null);
const toolbarUpload = ref<HTMLInputElement | null>(null);
const pendingToolbar = ref<ToolbarItem | null>(null);

function toolbarQuery(item: ToolbarItem) {
  const params: Record<string, unknown> = { ...props.baseQuery, ...searchParams.value };
  if (item.include?.includes('keys') && selectedKeys.value.length) params.keys = selectedKeys.value.join(',');
  return params;
}

function toolbarTarget(item: ToolbarItem) {
  if (!item.url) return '';
  const url = resolvePageUrl(item.url, {}, toolbarQuery(item));
  if (!item.appendQuery) return url;
  const query = new URLSearchParams();
  Object.entries(toolbarQuery(item)).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    query.set(key, String(value));
  });
  const text = query.toString();
  return text ? `${url}${url.includes('?') ? '&' : '?'}${text}` : url;
}

async function handleToolbar(item: ToolbarItem) {
  if (item.requiresSelection && !selectedKeys.value.length) {
    ElMessage.warning($t('page.list.selected', { count: 0 }));
    return;
  }

  if (item.confirm) {
    try {
      await ElMessageBox.confirm(item.confirm, $t('common.warning'), { type: 'warning' });
    } catch {
      return;
    }
  }

  if (item.kind === 'link') {
    const url = toolbarTarget(item);
    if (!url) return;
    if (item.target === '_blank') window.open(url, '_blank');
    else window.location.href = url;
    return;
  }

  if (item.kind === 'upload') {
    pendingToolbar.value = item;
    toolbarUpload.value?.click();
    return;
  }

  if (item.kind === 'request') {
    await runToolbarRequest(item);
    return;
  }

  // custom：优先走已注册渲染器；未注册时退回 action 请求，最后给出可诊断提示
  if (item.kind === 'custom') {
    const renderer = getToolbarRenderer(item.renderer);
    if (renderer) {
      const handled = await renderer({
        type: props.type,
        item,
        keys: selectedKeys.value,
        query: toolbarQuery(item),
        reload: loadData,
        openImport,
        exportFormat: handleExport
      });
      if (handled !== false) return;
    }
    if (item.action) {
      await runToolbarRequest(item);
      return;
    }
    ElMessage.warning($t('page.list.rendererMissing', { name: item.renderer || item.name }));
    return;
  }

  // 其它未知类型降级提示，不误发请求
  ElMessage.warning($t('page.list.toolbarFailed'));
}

async function runToolbarRequest(item: ToolbarItem, formData?: FormData) {
  if (!item.action) return;
  const method = (item.method || 'GET').toUpperCase();
  const params = toolbarQuery(item);
  try {
    const res =
      method === 'POST'
        ? formData
          ? await cubeApi.client.post<Record<string, unknown>>(`${props.type}/${item.action}`, formData)
          : await cubeApi.client.post<Record<string, unknown>>(`${props.type}/${item.action}`, params)
        : await cubeApi.client.get<Record<string, unknown>>(`${props.type}/${item.action}`, { params });
    const body = (getFieldValue(res, 'data') ?? {}) as Record<string, unknown>;
    const message = String(getFieldValue(body, 'message') ?? getFieldValue(body, 'msg') ?? '');
    const code = getFieldValue(body, 'code');
    if (message) {
      if (code === undefined || code === 0 || code === 200) ElMessage.success(message);
      else ElMessage.error(message);
    }
    const url = getFieldValue(body, 'url');
    if (url) {
      window.open(String(url), '_blank');
      return;
    }
    if (getFieldValue(body, 'refresh') || getFieldValue(body, 'time') || message) await loadData();
  } catch {
    ElMessage.error($t('page.list.toolbarFailed'));
  }
}

async function handleToolbarUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  const item = pendingToolbar.value;
  pendingToolbar.value = null;
  if (!file || !item) return;

  const formData = new FormData();
  formData.append('file', file);
  await runToolbarRequest(item, formData);
}

/* ---------------- 树节点排序 ---------------- */

async function moveTreeRow(row: Record<string, unknown>, delta: number) {
  const id = rowKey(row);
  const action = delta < 0 ? 'Up' : 'Down';
  try {
    await cubeApi.page.postAction(props.type, action, { id });
    await loadData();
  } catch {
    ElMessage.warning($t('page.list.treeSortUnsupported'));
  }
}

onMounted(reload);
</script>

<template>
  <ElCard class="entity-list" body-class="entity-list__body">
    <template v-if="!embedded || showToolbar" #header>
      <div class="entity-list__header">
        <div v-if="!embedded" class="entity-list__heading">
          <div class="entity-list__title-row">
            <span class="entity-list__title" :title="displayTitle">{{ displayTitle }}</span>
            <ElTag v-if="page.pageSetting.value?.isReadOnly" size="small" type="info">
              {{ $t('page.list.readOnly') }}
            </ElTag>
          </div>
          <span v-if="menuRemark" class="entity-list__remark" :title="menuRemark">{{ menuRemark }}</span>
        </div>
        <div v-if="showToolbar" class="entity-list__toolbar">
          <ElButton :loading="loading" @click="reload">
            <SvgIcon icon="mdi:refresh" class="mr-4px text-icon" />
            {{ $t('common.refresh') }}
          </ElButton>
          <ElPopover placement="bottom-end" trigger="click" :width="260">
            <template #reference>
              <ElButton>
                <SvgIcon icon="mdi:table-column" class="mr-4px text-icon" />
                {{ $t('common.columnSetting') }}
              </ElButton>
            </template>
            <div class="max-h-360px overflow-auto">
              <div v-for="(field, index) in mergedFields" :key="field.field.name" class="column-setting-row">
                <ElCheckbox
                  :model-value="field.visible"
                  class="flex-1"
                  @change="value => toggleColumn(field, Boolean(value))"
                >
                  {{ columnLabel(field) }}
                </ElCheckbox>
                <ElSelect
                  :model-value="fixedOf(field) || ''"
                  size="small"
                  class="w-92px"
                  :title="$t('page.list.columnFixed')"
                  @update:model-value="value => changeColumnFixed(field, value)"
                >
                  <ElOption :label="$t('page.list.columnFixedNone')" value="" />
                  <ElOption :label="$t('page.list.columnFixedLeft')" value="left" />
                  <ElOption :label="$t('page.list.columnFixedRight')" value="right" />
                </ElSelect>
                <ElButton link :disabled="index === 0" @click="shiftColumn(field, -1)">
                  <SvgIcon icon="mdi:arrow-up" />
                </ElButton>
                <ElButton link :disabled="index === mergedFields.length - 1" @click="shiftColumn(field, 1)">
                  <SvgIcon icon="mdi:arrow-down" />
                </ElButton>
              </div>
            </div>
            <div class="mt-8px text-right">
              <ElButton size="small" text @click="resetColumnSetting">{{ $t('page.list.columnReset') }}</ElButton>
            </div>
          </ElPopover>
          <ElButton v-if="chartAvailable" @click="openChart">
            <SvgIcon icon="mdi:chart-bar" class="mr-4px text-icon" />
            {{ $t('page.list.chart') }}
          </ElButton>
          <ElButton
            v-for="item in toolbar"
            :key="item.name"
            :type="(item.type as any) || 'default'"
            :disabled="item.requiresSelection && !selectedKeys.length"
            @click="handleToolbar(item)"
          >
            <SvgIcon v-if="item.icon" :icon="resolveIconName(item.icon)" class="mr-4px text-icon" />
            {{ item.displayName || item.name }}
          </ElButton>
          <ElButton v-if="!readOnly && !embedded" type="primary" :disabled="!canAdd" @click="openAdd">
            <SvgIcon icon="mdi:plus" class="mr-4px text-icon" />
            {{ $t('common.add') }}
          </ElButton>
          <ElButton
            v-if="!readOnly && !embedded"
            type="danger"
            plain
            :disabled="!canDelete || !selectedKeys.length"
            @click="handleBatchDelete"
          >
            {{ $t('common.batchDelete') }}
            <span v-if="selectedKeys.length">({{ selectedKeys.length }})</span>
          </ElButton>
          <ElButton
            v-if="!readOnly && !embedded && canDelete"
            type="danger"
            link
            :disabled="!hasConditions"
            @click="handleDeleteAll"
          >
            {{ $t('page.list.deleteAll') }}
          </ElButton>
          <ElDropdown
            v-if="!embedded"
            trigger="click"
            :disabled="!canExport && !canImport && !showDevelop"
            @command="handleAdvancedCommand"
          >
            <ElButton>
              {{ $t('page.list.advanced') }}
              <SvgIcon icon="mdi:chevron-down" class="ml-4px text-icon" />
            </ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem
                  v-for="format in EXPORT_FORMATS"
                  :key="format.key"
                  :command="format.key"
                  :disabled="!canExport"
                >
                  {{ format.label }}
                </ElDropdownItem>
                <ElDropdownItem v-if="!readOnly" divided command="import" :disabled="!canImport">
                  {{ $t('page.list.import') }}
                </ElDropdownItem>
                <ElDropdownItem v-if="!readOnly && canDelete" command="deleteAll" :disabled="!hasConditions" divided>
                  {{ $t('page.list.deleteAll') }}
                </ElDropdownItem>
                <template v-if="showDevelop">
                  <ElDropdownItem divided command="developBackup">{{ $t('page.list.developBackup') }}</ElDropdownItem>
                  <ElDropdownItem command="developBackupExport">
                    {{ $t('page.list.developBackupExport') }}
                  </ElDropdownItem>
                  <ElDropdownItem command="developRestore">{{ $t('page.list.developRestore') }}</ElDropdownItem>
                  <ElDropdownItem command="developClear" :disabled="!canClearTable">
                    {{ $t('page.list.developClear') }}
                  </ElDropdownItem>
                </template>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
          <input ref="importInput" type="file" class="hidden" :accept="IMPORT_ACCEPT" @change="handleImportChange" />
          <input ref="toolbarUpload" type="file" class="hidden" @change="handleToolbarUpload" />
        </div>
      </div>
    </template>

    <div class="entity-list__panel">
      <DynamicSearchBar
        v-if="controls.length && !backendTree"
        :controls="controls"
        :loading="loading"
        :initial-query="searchInitialQuery"
        @search="handleSearch"
        @reset="handleReset"
      />

      <!-- 批量条：选中后浮出，提供批量启用/停用/删除与取消选择 -->
      <div v-if="allowSelect && selectedKeys.length" class="entity-list__batch-bar">
        <span class="font-600">{{ $t('page.list.batchBar', { count: selectedKeys.length }) }}</span>
        <ElButton v-if="showBatchEnable" size="small" @click="handleBatchEnable(true)">
          {{ $t('page.list.batchEnable') }}
        </ElButton>
        <ElButton v-if="showBatchEnable" size="small" @click="handleBatchEnable(false)">
          {{ $t('page.list.batchDisable') }}
        </ElButton>
        <ElButton size="small" type="danger" plain @click="handleBatchDelete">{{ $t('common.batchDelete') }}</ElButton>
        <ElButton size="small" text @click="tableRef?.clearSelection()">{{ $t('page.list.clearSelection') }}</ElButton>
      </div>

      <ElResult
        v-if="metaUnavailable"
        icon="info"
        :title="$t('page.list.noMetaTitle')"
        :sub-title="$t('page.list.noMetaDesc')"
      >
        <template #extra>
          <div class="entity-list__fallback">
            <p class="mb-8px font-600">{{ $t('page.list.noMetaEndpoints') }}</p>
            <ul class="entity-list__endpoints">
              <li v-for="endpoint in fallbackEndpoints" :key="endpoint">
                <code>{{ endpoint }}</code>
              </li>
            </ul>
            <p v-if="metaError" class="mt-8px text-12px text-[var(--el-text-color-secondary)]">{{ metaError }}</p>
            <ElButton type="primary" @click="reload">{{ $t('page.list.retry') }}</ElButton>
            <ElButton @click="router.push('/workbench')">{{ $t('common.backToHome') }}</ElButton>
          </div>
        </template>
      </ElResult>

      <ElResult v-else-if="errorMessage" icon="error" :title="$t('page.list.loadFailed')" :sub-title="errorMessage">
        <template #extra>
          <ElButton type="primary" @click="reload">{{ $t('page.list.retry') }}</ElButton>
        </template>
      </ElResult>

      <ElTable
        v-else
        ref="tableRef"
        v-loading="loading"
        :data="tableRows"
        :row-key="rowKey"
        :tree-props="{ children: 'children' }"
        :default-expand-all="expandAll"
        :default-sort="tableDefaultSort"
        :row-style="rowStyle"
        :show-summary="showStatRow"
        :summary-method="summaryMethod"
        height="100%"
        scrollbar-always-on
        stripe
        border
        class="entity-list__table"
        :class="{ 'entity-list__table--audit': auditPage }"
        @sort-change="handleSortChange"
        @selection-change="handleSelectionChange"
        @row-dblclick="handleRowDoubleClick"
      >
        <ElTableColumn v-if="allowSelect" type="selection" width="46" />
        <ElTableColumn
          v-for="field in visibleFields"
          :key="field.field.name"
          :prop="field.field.name"
          :label="columnLabel(field)"
          :width="columnWidth(field)"
          :min-width="columnMinWidth(field)"
          :align="columnAlign(field)"
          header-align="center"
          :fixed="fixedOf(field)"
          :sortable="canSort(field) ? 'custom' : false"
          :class-name="columnClass(field)"
          :label-class-name="columnClass(field)"
          show-overflow-tooltip
        >
          <template #header>
            <ElTooltip v-if="field.field.headerTitle" :content="field.field.headerTitle" placement="top">
              <span>{{ columnLabel(field) }}</span>
            </ElTooltip>
            <span v-else>{{ columnLabel(field) }}</span>
          </template>
          <template #default="{ row }">
            <template v-if="customCell(field, row)">
              <ElLink
                v-if="customCellLink(field, row)"
                :href="customCellLink(field, row)"
                :target="customCellTarget(field, row)"
                type="primary"
              >
                {{ customCellText(field, row) }}
              </ElLink>
              <span v-else :style="{ color: customCellColor(field, row) || undefined }">
                {{ customCellText(field, row) }}
              </span>
            </template>
            <span
              v-else-if="
                auditPage &&
                isBooleanField(field) &&
                auditColumnRole(field.field.name) === 'conclusion'
              "
              class="entity-list__outcome-badge"
              :class="
                isChecked(field, row)
                  ? 'entity-list__outcome-badge--success'
                  : 'entity-list__outcome-badge--fail'
              "
            >
              <span aria-hidden="true">{{ isChecked(field, row) ? '✓' : '✕' }}</span>
              <span>{{
                isChecked(field, row)
                  ? $t('page.list.importSuccessRows')
                  : $t('page.list.importFailedRows')
              }}</span>
            </span>
            <ElSwitch
              v-else-if="isBooleanField(field)"
              :model-value="isChecked(field, row)"
              :loading="isToggling(field, row)"
              :disabled="isToggling(field, row)"
              @change="value => handleBooleanChange(field, row, value)"
            />
            <span
              v-else-if="cellIconName(field, row)"
              class="entity-list__icon"
              :title="String(getRowValue(row, field.field.name) ?? '')"
            >
              <SvgIcon :icon="cellIconName(field, row)" class="entity-list__icon-svg" />
            </span>
            <img
              v-else-if="cellImageSrc(field, row)"
              :src="cellImageSrc(field, row)"
              class="entity-list__image"
              :class="{ 'entity-list__image--link': isUserLinkField(field) }"
              alt=""
              draggable="false"
              @click="isUserLinkField(field) && openUserDetail(row)"
            />
            <ElLink
              v-else-if="cellLink(field, row)"
              :href="cellLink(field, row)"
              :target="cellLinkTarget(field)"
              type="primary"
              :style="{ color: cellColor(field, row) || undefined }"
              @click="handleCellLinkClick($event, field, row)"
            >
              {{ cellText(field, row) || (field.field.url ? columnLabel(field) : '-') }}
            </ElLink>
            <ElLink v-else-if="isUserLinkField(field)" type="primary" @click.prevent="openUserDetail(row)">
              {{ formatCell(field.field, row) }}
            </ElLink>
            <span v-else :class="cellClasses(field)" :style="{ color: cellColor(field, row) || undefined }">
              {{ formatCell(field.field, row) }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn
          :label="$t('common.operate')"
          :width="readOnly ? 80 : hasDeleteField || treeDisplay ? 240 : 190"
          align="center"
          header-align="center"
          fixed="right"
        >
          <template #default="{ row }">
            <ElButton v-if="isUserType" link type="primary" @click="openUserDetail(row)">
              {{ $t('page.list.detail') }}
            </ElButton>
            <ElButton link type="primary" @click="openView(row)">{{ $t('common.view') }}</ElButton>
            <ElButton v-if="canEdit && !readOnly && isDeletedRow(row)" link type="warning" @click="handleRestore(row)">
              {{ $t('page.list.restore') }}
            </ElButton>
            <ElButton v-if="canEdit && !readOnly" link type="primary" @click="openEdit(row)">
              {{ $t('common.edit') }}
            </ElButton>
            <ElButton v-if="canDelete && !readOnly" link type="danger" @click="handleDelete(row)">
              {{ $t('common.delete') }}
            </ElButton>
            <template v-if="treeDisplay">
              <ElButton link type="primary" @click="moveTreeRow(row, -1)">{{ $t('page.list.treeUp') }}</ElButton>
              <ElButton link type="primary" @click="moveTreeRow(row, 1)">{{ $t('page.list.treeDown') }}</ElButton>
            </template>
          </template>
        </ElTableColumn>
        <template #empty>
          <ElEmpty :description="$t('common.noData')" :image-size="90" />
        </template>
      </ElTable>

      <div v-if="!backendTree && showFooter" class="entity-list__footer">
        <span v-if="!showStatRow" class="stat-text truncate">{{ statText }}</span>
        <span v-else-if="!statFromServer" class="stat-text">{{ $t('page.list.statPageScope') }}</span>
        <span v-else />
        <ElPagination
          background
          :current-page="pagination.pageIndex"
          :page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.totalCount"
          layout="total, sizes, prev, pager, next"
          @current-change="handlePageChange"
          @size-change="handlePageSizeChange"
        />
      </div>
    </div>

    <EntityFormDialog
      v-model="formVisible"
      :mode="formMode"
      :fields="formFields"
      :option-fields="optionFields"
      :record="formRecord"
      :loading="formLoading"
      :entity-name="entity?.displayName"
      :pk-field="pkField"
      :api-type="type"
      :tree-data="treeDisplay ? tableData : undefined"
      :preset="formPreset"
      :field-errors="formFieldErrors"
      @submit="handleFormSubmit"
    />

    <EntityChartDialog
      v-model="chartVisible"
      v-model:charts="chartList"
      :title="$t('page.list.chartTitle', { name: title || entity?.displayName || type })"
    />

    <ElDialog v-model="importResult.visible" :title="$t('page.list.importTitle')" width="640px">
      <div class="import-result">
        <p class="import-result__file">{{ importResult.fileName }}</p>
        <ElAlert
          :type="importResult.success ? (importResult.failedCount ? 'warning' : 'success') : 'error'"
          :closable="false"
          show-icon
          :title="
            importResult.message ||
            (importResult.success ? $t('page.list.importSuccess') : $t('page.list.importFailed'))
          "
        />
        <div v-if="importResult.success" class="import-result__summary">
          <div v-for="item in importSummary" :key="item.key" class="import-result__stat">
            <span class="import-result__stat-label">{{ item.label }}</span>
            <span class="import-result__stat-value" :class="item.tone">{{ item.value }}</span>
          </div>
        </div>
        <template v-if="importResult.errors.length">
          <div class="import-result__errors-head">
            <span class="import-result__errors-title">
              {{ $t('page.list.importErrorsTitle', { count: importResult.errors.length }) }}
            </span>
            <ElButton size="small" @click="downloadImportErrors">{{ $t('page.list.importDownloadFailed') }}</ElButton>
          </div>
          <ElTable :data="importResult.errors" size="small" border max-height="220" row-key="key">
            <ElTableColumn prop="rowLabel" :label="$t('page.list.importRow')" width="80" align="center" />
            <ElTableColumn prop="sheet" :label="$t('page.list.importSheet')" width="160" show-overflow-tooltip />
            <ElTableColumn prop="message" :label="$t('page.list.importReason')" show-overflow-tooltip />
          </ElTable>
        </template>
        <p v-else-if="importResult.success" class="import-result__hint">{{ $t('page.list.importNoErrors') }}</p>
        <p class="import-result__hint">{{ $t('page.list.importHint') }}</p>
      </div>
      <template #footer>
        <ElButton type="primary" @click="importResult.visible = false">{{ $t('common.close') }}</ElButton>
      </template>
    </ElDialog>
  </ElCard>
</template>

<style scoped>
/*
 * 列宽区间自适应（SPA-21s）：后端声明 minWidth/maxWidth 的列，列宽由
 * `columnWidth()` 按表头 + 当前页内容估算后作为具体 `width` 下发（落在区间内），
 * 这里只负责「超过上限后省略」的兜底，不改整表 table-layout。
 * 不再用 `--col-min/--col-max`：ElTableColumn 没有 style prop，透传的样式到不了 th/td。
 */
.entity-list__table :deep(th.entity-list__col-range .cell),
.entity-list__table :deep(td.entity-list__col-range .cell) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 审计日志（SPA-66r）：结论列改为带状态符号的柔和胶囊 */
.entity-list__outcome-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 11px 2px 8px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  white-space: nowrap;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
}
.entity-list__outcome-badge--success {
  color: #047857;
  border-color: #a7f3d0;
  background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
}
.entity-list__outcome-badge--fail {
  color: #b91c1c;
  border-color: #fecaca;
  background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
}

/* 审计日志的详细信息列：按列宽单行显示，空间不足才省略，悬浮看全文 */
.entity-list__table--audit :deep(td.entity-list__col-detail .cell) {
  white-space: nowrap;
  word-break: normal;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 页面撑满内容区：搜索区、表头固定顶部，分页固定底部，数据行区域内部滚动 */
.entity-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

/* 列表标题：在原 16px 左内间距基础上再增加 8px */
.entity-list :deep(.el-card__header) {
  padding-left: 24px;
}

/* 列表页头：左侧菜单名，右侧菜单描述；窄屏时工具栏换行、描述省略 */
.entity-list__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.entity-list__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex: 1 1 320px;
  min-width: 0;
}

.entity-list__title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.entity-list__title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 16px;
  font-weight: 700;
}

.entity-list__remark {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 60%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.4;
  text-align: right;
}

.entity-list__toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  margin-left: auto;
  gap: 8px;
}

.entity-list :deep(.entity-list__body) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

/* 整页共用一个白色圆角面板，带轻微投影 */
.entity-list__panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
  padding: 16px;
  border-radius: 8px;
  background: var(--el-bg-color-overlay);
  box-shadow: 0 2px 8px rgb(0 0 0 / 6%);
}

/* 搜索区不参与压缩，始终固定在面板顶部 */
.entity-list__panel > :deep(.dynamic-search) {
  flex-shrink: 0;
}

/* 搜索区与内容区共用面板左右内边距，保证左右对齐 */
.entity-list__table {
  flex: 1;
  min-height: 0;
  width: 100%;
}

.entity-list__panel > :deep(.el-result) {
  flex: 1;
}

/* 批量条：选中后悬浮在搜索区与表格之间 */
.entity-list__batch-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
  padding: 8px 12px;
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 6px;
  background: var(--el-color-primary-light-9);
}

/* 无 /meta 的降级页 */
.entity-list__fallback {
  text-align: left;
}

.entity-list__endpoints {
  margin: 0 0 12px;
  padding-left: 18px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.8;
}

.entity-list__endpoints code {
  font-family: ui-monospace, monospace;
}

/* 导入结果 */
.import-result__file {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  word-break: break-all;
}

.import-result__summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.import-result__stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}

.import-result__stat-label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.import-result__stat-value {
  color: var(--el-text-color-primary);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.2;
}

.import-result__stat-value.is-success {
  color: var(--el-color-success);
}

.import-result__stat-value.is-invalid {
  color: var(--el-color-warning);
}

.import-result__stat-value.is-failed {
  color: var(--el-color-danger);
}

.import-result__errors-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 12px 0 8px;
}

.import-result__errors-title {
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 600;
}

.import-result__hint {
  margin: 12px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

/* 手机深度适配（B-10）：工具栏换行、批量条竖排、搜索区单列 */
@media (max-width: 768px) {
  .entity-list :deep(.el-card__header) {
    padding: 10px 12px;
  }

  .entity-list__header {
    align-items: flex-start;
  }

  .entity-list__heading {
    flex-basis: 100%;
  }

  .entity-list__remark {
    max-width: 50%;
  }

  .entity-list__toolbar {
    width: 100%;
    justify-content: flex-start;
  }

  .entity-list :deep(.el-card__header .el-button) {
    margin-left: 0;
  }

  .entity-list,
  .entity-list__panel {
    min-width: 0;
    overflow-x: clip;
  }

  .entity-list__panel {
    padding: 12px;
  }

  .entity-list__batch-bar {
    align-items: stretch;
    flex-direction: column;
  }

  .entity-list__batch-bar :deep(.el-button) {
    margin-left: 0;
  }

  .entity-list__footer {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
}

.entity-list__footer {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* 居左单元格保持左右 5px 内间距 */
.entity-list__table :deep(td.el-table__cell.is-left .cell) {
  padding-left: 5px;
  padding-right: 5px;
}

.stat-text {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.column-setting-row {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 4px;
}

.entity-list__image--link {
  cursor: pointer;
}

/* 图标列：居中显示 20px 图标 */
.entity-list__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-regular);
  line-height: 1;
  vertical-align: middle;
}

.entity-list__icon :deep(svg) {
  width: 20px;
  height: 20px;
}

/* 图片列：32px 正方形圆角头像 */
.entity-list__image {
  display: inline-block;
  width: 32px;
  height: 32px;
  border-radius: 4px;
  object-fit: cover;
  vertical-align: middle;
  background: var(--el-fill-color-light);
}
</style>
