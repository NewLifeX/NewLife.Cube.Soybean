<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { BindsResult, UserBind, UserInfo } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useAuthStore } from '@/store/modules/auth';
import { getFieldValue } from '@/shared/field-lookup';
import {
  PERSONAL_DATA_URL,
  isDownloadableBlob,
  resolveDownloadFilename,
  saveBlob
} from '@/shared/profile-export';
import { resolveImageSrc } from '@/views/dynamic/shared';
import { $t } from '@/locales';

defineOptions({ name: 'ProfilePage' });

const router = useRouter();
const authStore = useAuthStore();

const loading = ref(false);
const saving = ref(false);
const uploading = ref(false);
const profile = ref<UserInfo | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const bindsLoading = ref(false);
const binds = ref<BindsResult>({});
const unbinding = ref('');
const exporting = ref(false);

const model = reactive({
  displayName: '',
  sex: '',
  birthday: '',
  mail: '',
  mobile: '',
  remark: '',
  avatar: ''
});

const avatarSrc = computed(() => {
  const text = model.avatar.trim();
  if (!text) return '';
  if (/^https?:\/\//i.test(text) || text.startsWith('/') || text.startsWith('data:')) return text;
  return resolveImageSrc(text) || `/Cube/Avatar?id=${encodeURIComponent(String(authStore.cubeInfo.id ?? ''))}`;
});

const roleText = computed(() => {
  const roles = authStore.cubeInfo.roleName;
  return typeof roles === 'string' ? roles : '';
});

/** 我的租户摘要：只在多租户开启时展示；租户列表来自 /Auth/Info */
const tenantList = computed(() => (Array.isArray(authStore.cubeInfo.tenants) ? authStore.cubeInfo.tenants : []));

const currentTenantName = computed(() => {
  const info = authStore.cubeInfo;
  if (info.tenantName) return info.tenantName;
  if (Number(info.tenantId ?? 0) === 0) return $t('page.shell.tenantSystem');
  return info.tenantCode || String(info.tenantId ?? '');
});

/** 账号信息：来自 /Auth/Info 的登录统计 */
const accountInfo = computed(() => {
  const info = authStore.cubeInfo;
  return [
    { label: $t('page.auth.accountName'), value: String(info.name ?? '') },
    { label: $t('page.auth.accountRole'), value: roleText.value },
    { label: $t('page.auth.onlineStatus'), value: info.online ? $t('page.auth.online') : $t('page.auth.offline') },
    { label: $t('page.auth.loginCount'), value: info.logins === undefined ? '' : String(info.logins) },
    { label: $t('page.auth.lastLogin'), value: formatTime(info.lastLogin) },
    { label: $t('page.auth.lastLoginIp'), value: String(info.lastLoginIP ?? '') },
    { label: $t('page.auth.registerTime'), value: formatTime(info.registerTime) }
  ].filter(item => item.value);
});

function formatTime(value: unknown) {
  if (value === null || value === undefined || value === '') return '';
  const text = String(value);
  if (/^0001-/.test(text)) return '';
  return text.replace('T', ' ').slice(0, 19);
}

/** 已绑定的第三方平台 */
const bindList = computed(() => (Array.isArray(binds.value.connects) ? binds.value.connects : []));

/** 可绑定平台：未绑定的才提供绑定按钮 */
const bindable = computed(() =>
  (Array.isArray(binds.value.oAuthItems) ? binds.value.oAuthItems : []).filter(
    item => !bindList.value.some(bind => bind.provider === item.name && bind.enable !== false)
  )
);

async function loadBinds() {
  bindsLoading.value = true;
  try {
    const res = await cubeApi.user.binds();
    binds.value = (getFieldValue(res, 'data') ?? {}) as BindsResult;
  } catch {
    binds.value = {};
  } finally {
    bindsLoading.value = false;
  }
}

/** 绑定：跳转 /Sso/Bind/{provider}，授权完成后回跳本页 */
function bindProvider(provider?: string) {
  if (!provider) return;
  const base = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  window.open(`${base}/Sso/Bind/${encodeURIComponent(provider)}`, '_blank', 'noopener');
  window.$message?.info($t('page.auth.bindHint'));
}

async function unbindProvider(bind: UserBind) {
  if (!bind.provider) return;
  try {
    await ElMessageBox.confirm($t('page.auth.unbindConfirm', { name: bind.provider }), $t('common.warning'), {
      type: 'warning'
    });
  } catch {
    return;
  }
  unbinding.value = bind.provider;
  try {
    await cubeApi.user.unbind(bind.provider);
    window.$message?.success($t('page.auth.unboundOk'));
    await loadBinds();
  } catch {
    // 请求层已提示
  } finally {
    unbinding.value = '';
  }
}

function fill(info: unknown) {
  if (!info) return;
  model.displayName = String(getFieldValue(info, 'displayName') ?? getFieldValue(info, 'name') ?? '');
  model.sex = String(getFieldValue(info, 'sex') ?? '');
  const birthday = String(getFieldValue(info, 'birthday') ?? '');
  model.birthday = /^\d{4}-/.test(birthday) ? birthday.slice(0, 10) : '';
  model.mail = String(getFieldValue(info, 'mail') ?? '');
  model.mobile = String(getFieldValue(info, 'mobile') ?? '');
  model.remark = String(getFieldValue(info, 'remark') ?? '');
  model.avatar = String(getFieldValue(info, 'avatar') ?? '');
}

async function load() {
  loading.value = true;
  try {
    const res = await cubeApi.user.profile();
    const data = getFieldValue(res, 'data');
    profile.value = (data ?? null) as UserInfo | null;
    fill(data ?? authStore.cubeInfo);
  } catch {
    fill(authStore.cubeInfo);
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (!model.displayName.trim()) {
    window.$message?.warning($t('page.auth.userNamePlaceholder'));
    return;
  }
  if (model.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(model.mail.trim())) {
    window.$message?.warning($t('page.auth.emailPlaceholder'));
    return;
  }
  if (model.mobile && !/^1\d{10}$/.test(model.mobile.trim())) {
    window.$message?.warning($t('page.auth.mobilePlaceholder'));
    return;
  }

  saving.value = true;
  try {
    const res = await cubeApi.user.updateProfile({
      displayName: model.displayName.trim(),
      sex: model.sex,
      birthday: model.birthday || null,
      mail: model.mail.trim(),
      mobile: model.mobile.trim(),
      remark: model.remark,
      avatar: model.avatar
    });
    const data = getFieldValue(res, 'data');
    if (data) {
      Object.assign(authStore.cubeInfo, data);
      fill(data);
    }
    window.$message?.success($t('page.auth.saved'));
  } catch {
    // 请求层已提示
  } finally {
    saving.value = false;
  }
}

async function handleAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!/^image\//i.test(file.type)) {
    window.$message?.warning($t('page.form.uploadTypeRejected', { accept: 'image/*' }));
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    window.$message?.warning($t('page.form.uploadTooLarge', { size: 5 }));
    return;
  }

  uploading.value = true;
  try {
    const res = await cubeApi.page.uploadFile('/Admin/User', file);
    const data = getFieldValue(res, 'data') ?? {};
    const url = String(
      getFieldValue(data, 'url') ?? getFieldValue(data, 'filePath') ?? getFieldValue(data, 'path') ?? ''
    );
    if (url) {
      model.avatar = url;
      window.$message?.success($t('page.form.uploadSuccess'));
    } else {
      window.$message?.error($t('page.form.uploadFailed'));
    }
  } catch {
    // 请求层已提示
  } finally {
    uploading.value = false;
  }
}

/** 导出本人数据：请求走 blob，令牌由 API 客户端统一携带，不写进 URL */
async function exportPersonalData() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const res = await cubeApi.client.get<Blob>(PERSONAL_DATA_URL, { responseType: 'blob' });
    const blob = isDownloadableBlob(res.data) ? res.data : new Blob([res.data as BlobPart]);
    if (!isDownloadableBlob(blob)) throw new Error('empty export');
    const disposition = res.headers?.['content-disposition'];
    saveBlob(blob, resolveDownloadFilename(typeof disposition === 'string' ? disposition : '', 'personal-data.json'));
    window.$message?.success($t('page.auth.exportDataSuccess'));
  } catch {
    window.$message?.error($t('page.auth.exportDataFailed'));
  } finally {
    exporting.value = false;
  }
}

onMounted(() => {
  void load();
  void loadBinds();
});
</script>

<template>
  <div v-loading="loading" class="profile-page">
    <ElCard shadow="never" class="profile-card">
      <div class="profile-header">
        <div class="profile-avatar" @click="fileInput?.click()">
          <img v-if="avatarSrc" :src="avatarSrc" alt="avatar" />
          <SvgIcon v-else icon="mdi:account-circle" class="text-64px" />
          <div class="profile-avatar__mask">
            <SvgIcon icon="mdi:camera" class="text-20px" />
          </div>
        </div>
        <div class="min-w-0 flex-1">
          <h3 class="truncate text-20px font-600">{{ model.displayName || authStore.userInfo.userName }}</h3>
          <p class="pt-4px text-13px text-[var(--el-text-color-secondary)]">
            {{ authStore.cubeInfo.name }}
            <span v-if="roleText"> · {{ roleText }}</span>
          </p>
        </div>
        <ElButton :loading="exporting" @click="exportPersonalData">
          <SvgIcon icon="mdi:download" class="mr-4px text-icon" />
          {{ $t('page.auth.exportData') }}
        </ElButton>
        <ElButton @click="router.push('/profile/security')">
          <SvgIcon icon="mdi:shield-account" class="mr-4px text-icon" />
          {{ $t('page.auth.openSecurity') }}
        </ElButton>
      </div>
      <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="handleAvatarChange" />
    </ElCard>

    <ElCard shadow="never" class="profile-card">
      <template #header>{{ $t('page.auth.basicInfo') }}</template>
      <ElForm label-width="110px" class="profile-form">
        <div class="grid grid-cols-1 gap-x-24px md:grid-cols-2">
          <ElFormItem :label="$t('page.auth.nickName')" required>
            <ElInput v-model="model.displayName" maxlength="50" />
          </ElFormItem>
          <ElFormItem :label="$t('page.auth.sex')">
            <ElSelect v-model="model.sex" clearable class="w-full">
              <ElOption label="男" value="男" />
              <ElOption label="女" value="女" />
            </ElSelect>
          </ElFormItem>
          <ElFormItem :label="$t('page.auth.birthday')">
            <ElDatePicker v-model="model.birthday" type="date" value-format="YYYY-MM-DD" class="w-full" />
          </ElFormItem>
          <ElFormItem :label="$t('page.auth.email')">
            <ElInput v-model="model.mail" />
          </ElFormItem>
          <ElFormItem :label="$t('page.auth.mobile')">
            <ElInput v-model="model.mobile" />
          </ElFormItem>
          <ElFormItem :label="$t('common.tip')">
            <ElInput v-model="model.remark" maxlength="200" />
          </ElFormItem>
        </div>
        <ElFormItem>
          <ElButton type="primary" :loading="saving || uploading" @click="save">{{ $t('page.auth.save') }}</ElButton>
        </ElFormItem>
      </ElForm>
    </ElCard>
    <ElCard shadow="never" class="profile-card">
      <template #header>{{ $t('page.auth.accountInfo') }}</template>
      <ElDescriptions :column="2" border>
        <ElDescriptionsItem v-for="item in accountInfo" :key="item.label" :label="item.label">
          {{ item.value }}
        </ElDescriptionsItem>
      </ElDescriptions>
    </ElCard>

    <ElCard v-if="authStore.cubeInfo.enableTenant === true" shadow="never" class="profile-card">
      <template #header>
        <div class="flex-y-center justify-between gap-8px">
          <span>{{ $t('page.userNav.accountTenants') }}</span>
          <ElButton size="small" text @click="router.push('/profile/tenants')">
            {{ $t('page.shell.viewAll') }}
          </ElButton>
        </div>
      </template>
      <div class="tenant-summary">
        <div class="text-12px text-[var(--el-text-color-secondary)]">{{ $t('page.tenants.current') }}</div>
        <div class="pt-2px text-15px font-600">{{ currentTenantName }}</div>
        <div v-if="tenantList.length" class="flex flex-wrap gap-8px pt-10px">
          <ElTag
            v-for="item in tenantList"
            :key="item.id"
            :type="item.id === authStore.cubeInfo.tenantId ? 'primary' : 'info'"
            size="small"
            effect="plain"
          >
            {{ item.name || item.code || `#${item.id}` }}
          </ElTag>
        </div>
        <div v-else class="pt-6px text-12px text-[var(--el-text-color-secondary)]">
          {{ $t('page.tenants.noTenants') }}
        </div>
      </div>
    </ElCard>

    <ElCard v-loading="bindsLoading" shadow="never" class="profile-card">
      <template #header>
        <div class="flex-y-center justify-between">
          <span>{{ $t('page.auth.thirdParty') }}</span>
          <ElButton size="small" text @click="loadBinds">{{ $t('common.refresh') }}</ElButton>
        </div>
      </template>
      <p class="pb-12px text-12px text-[var(--el-text-color-secondary)]">{{ $t('page.auth.thirdPartyHint') }}</p>

      <div v-if="bindList.length || bindable.length" class="bind-list">
        <div v-for="bind in bindList" :key="bind.provider" class="bind-row">
          <div class="flex-y-center gap-8px">
            <ElAvatar :size="28" :src="bind.avatar || undefined">
              <SvgIcon v-if="!bind.avatar" icon="mdi:link-variant" />
            </ElAvatar>
            <div>
              <div class="text-14px font-500">{{ bind.provider }}</div>
              <div class="text-12px text-[var(--el-text-color-secondary)]">
                {{ bind.nickName || bind.createTime || '' }}
              </div>
            </div>
          </div>
          <div class="flex-y-center gap-8px">
            <ElTag :type="bind.enable === false ? 'info' : 'success'" size="small" effect="plain">
              {{ bind.enable === false ? $t('page.auth.bindNone') : $t('page.auth.bindStatus') }}
            </ElTag>
            <ElButton
              v-if="bind.enable !== false"
              size="small"
              type="danger"
              plain
              :loading="unbinding === bind.provider"
              @click="unbindProvider(bind)"
            >
              {{ $t('page.auth.unbind') }}
            </ElButton>
            <ElButton v-else size="small" @click="bindProvider(bind.provider)">
              {{ $t('page.auth.bind') }}
            </ElButton>
          </div>
        </div>

        <div v-for="platform in bindable" :key="platform.name" class="bind-row">
          <div class="flex-y-center gap-8px">
            <ElAvatar :size="28" :src="platform.logo || undefined">
              <SvgIcon v-if="!platform.logo" icon="mdi:account-key-outline" />
            </ElAvatar>
            <div class="text-14px font-500">{{ platform.nickName || platform.name }}</div>
          </div>
          <ElButton size="small" @click="bindProvider(platform.name)">{{ $t('page.auth.bind') }}</ElButton>
        </div>
      </div>
      <ElEmpty v-else :description="$t('page.auth.bindEmpty')" :image-size="70" />
    </ElCard>
  </div>
</template>

<style scoped>
.profile-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.profile-card {
  border-radius: 8px;
}

.profile-header {
  display: flex;
  align-items: center;
  gap: 16px;
}

.profile-avatar {
  position: relative;
  width: 72px;
  height: 72px;
  flex: none;
  overflow: hidden;
  border-radius: 50%;
  background: var(--el-fill-color-light);
  cursor: pointer;
}

.profile-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.profile-avatar__mask {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  color: #fff;
  background: rgb(0 0 0 / 45%);
  opacity: 0;
  transition: opacity 0.2s;
}

.profile-avatar:hover .profile-avatar__mask {
  opacity: 1;
}

/* 第三方绑定 */
.bind-list {
  display: flex;
  flex-direction: column;
}

.bind-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.bind-row:last-child {
  border-bottom: none;
}
</style>
