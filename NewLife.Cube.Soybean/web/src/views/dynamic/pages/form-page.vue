<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { usePageLogic } from '@newlifex/cube/pinia';
import { cubeApi } from '@/api/cube';
import { useAuthStore } from '@/store/modules/auth';
import { buildQueryPrefill, collectFieldMapKeys } from '@/shared/form-prefill';
import { $t } from '@/locales';
import EntityFormDialog from '../components/entity-form-dialog.vue';

defineOptions({ name: 'EntityFormPage' });

interface Props {
  /** 实体接口前缀（已去掉 Add/Edit/Detail 后缀） */
  type: string;
  /** 表单模式 */
  mode: 'add' | 'edit' | 'view';
}

const props = defineProps<Props>();

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const page = usePageLogic(
  cubeApi,
  props.type,
  20,
  undefined,
  authStore.cubeInfo.permission,
  Boolean(authStore.cubeInfo.isSystemAdmin)
);

const visible = ref(true);
const record = ref<Record<string, unknown> | null>(null);
const loading = ref(false);

/**
 * 新增表单的查询参数预填（SPA-63r）：如从租户列表成员页「新增」带 `?tenantId=2` 进入，
 * 租户选择框直接落到该租户，不必手填编号。
 */
const prefill = computed(() => {
  if (props.mode !== 'add') return null;
  const fields = page.addFields.value;
  const mapKeys = collectFieldMapKeys(fields.map(item => item.field as unknown as Record<string, unknown>));
  const values = buildQueryPrefill(
    route.query as Record<string, unknown>,
    fields.map(item => item.field.name),
    mapKeys
  );
  return Object.keys(values).length ? values : null;
});

const id = computed(() => String(route.query.id ?? route.params.id ?? ''));

const fields = computed(() => {
  if (props.mode === 'add') return page.addFields.value;
  if (props.mode === 'view' && page.detailFields.value.length) return page.detailFields.value;
  return page.editFields.value;
});

const optionFields = computed(() => [...page.listFields.value, ...page.searchFields.value]);

function goBack() {
  const listPath = props.type;
  router.push(listPath);
}

async function load() {
  loading.value = true;
  try {
    await page.loadFields();
    if (props.mode !== 'add' && id.value) {
      record.value = await page.getDetail(id.value);
    }
  } catch {
    window.$message?.error($t('page.list.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function handleSubmit(data: Record<string, unknown>) {
  if (props.mode === 'view') {
    goBack();
    return;
  }
  try {
    if (props.mode === 'add') {
      await page.add(data);
      window.$message?.success($t('common.addSuccess'));
    } else {
      await page.update(data);
      window.$message?.success($t('common.modifySuccess'));
    }
    goBack();
  } catch (error) {
    window.$message?.error(error instanceof Error ? error.message : String(error));
  }
}

onMounted(load);
</script>

<template>
  <div v-loading="loading" class="entity-form-page">
    <ElCard shadow="never">
      <template #header>{{ type }}</template>
      <ElEmpty :description="$t('page.form.basicInfo')" />
    </ElCard>

    <EntityFormDialog
      v-model="visible"
      :mode="mode"
      :fields="fields"
      :option-fields="optionFields"
      :record="record"
      :prefill="prefill"
      :loading="page.formLoading.value"
      :entity-name="page.entity.value?.displayName"
      :pk-field="page.pkField.value"
      :api-type="type"
      :wide="true"
      @update:model-value="!$event && goBack()"
      @submit="handleSubmit"
    />
  </div>
</template>

<style scoped>
.entity-form-page {
  min-height: 100%;
  padding: 16px;
}
</style>
