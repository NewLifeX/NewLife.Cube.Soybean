<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { UserInfo } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useAuthStore } from '@/store/modules/auth';
import { getFieldValue } from '@/shared/field-lookup';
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

onMounted(load);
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
</style>
