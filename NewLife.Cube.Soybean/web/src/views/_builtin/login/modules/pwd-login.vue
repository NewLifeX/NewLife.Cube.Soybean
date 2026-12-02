<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import type { LoginConfig, OAuthProvider } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useAuthStore } from '@/store/modules/auth';
import { useForm, useFormRules } from '@/hooks/common/form';
import { getFieldValue } from '@/shared/field-lookup';
import { $t } from '@/locales';

/** 归一化验证码：服务端可能调整字段大小写 */
function toCaptcha(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const captchaId = getFieldValue(raw, 'captchaId');
  const image = getFieldValue(raw, 'image');
  return captchaId || image ? { captchaId: String(captchaId ?? ''), image: String(image ?? '') } : null;
}

defineOptions({ name: 'PwdLogin' });

interface Props {
  /** 登录能力配置（父组件按租户加载） */
  config: LoginConfig;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  register: [];
  forgot: [];
}>();

const route = useRoute();
const authStore = useAuthStore();
const { formRef, validate } = useForm();

interface FormModel {
  userName: string;
  password: string;
  captchaCode: string;
}

const model = ref<FormModel>({
  userName: '',
  password: '',
  captchaCode: ''
});

const rememberMe = ref(true);

const captcha = ref<{ captchaId: string; image: string } | null>(null);
const mfaToken = ref('');
const mfaCode = ref('');
const mfaSubmitting = ref(false);

const needCaptcha = computed(() => Boolean(props.config?.login?.captcha));

/** 后端是否开放密码登录（缺省视为开放） */
const showPasswordForm = computed(() => props.config?.login?.password !== false);

/** 已启用的第三方登录 */
const oauthProviders = computed<OAuthProvider[]>(() => props.config?.oauth ?? []);

/** 从登录响应消息中提取 MFA 令牌（消息形如 mfa_required:xxx） */
function extractMfaToken(message?: string) {
  const text = message ?? '';
  const idx = text.indexOf('mfa_required:');
  return idx >= 0 ? text.slice(idx + 'mfa_required:'.length).trim() : '';
}

async function refreshCaptcha() {
  model.value.captchaCode = '';
  try {
    const res = await cubeApi.user.getCaptcha();
    captcha.value = toCaptcha(getFieldValue(res, 'data'));
  } catch {
    captcha.value = null;
  }
}

function resolveLogo(logo?: string) {
  if (!logo) return '';
  if (/^https?:\/\//i.test(logo)) return logo;
  if (logo.startsWith('//')) return `${window.location.protocol}${logo}`;
  return logo;
}

function handleOAuth(name: string) {
  const redirect = (route.query.redirect as string) || '/';
  const redirectUri = `${window.location.origin}${redirect}`;
  window.location.href = `/Sso/Login/${name}?source=front-end&redirect_uri=${encodeURIComponent(redirectUri)}`;
}

const rules = computed<Record<keyof FormModel, App.Global.FormRule[]>>(() => {
  const { formRules, createRequiredRule } = useFormRules();

  // 密码策略由魔方后端（CubeSetting）决定，前端只做非空校验，避免误拦合法密码
  return {
    userName: formRules.userName,
    password: [createRequiredRule($t('form.pwd.required'))],
    captchaCode: []
  };
});

async function handleSubmit() {
  await validate();

  if (needCaptcha.value && !model.value.captchaCode) {
    window.$message?.warning($t('page.auth.captchaPlaceholder'));
    return;
  }

  const res = await authStore.login(model.value.userName, model.value.password, {
    captchaId: captcha.value?.captchaId,
    captchaCode: model.value.captchaCode,
    remember: rememberMe.value,
    redirect: false
  });

  const token = extractMfaToken(String(getFieldValue(res, 'message') ?? ''));
  if (!getFieldValue(getFieldValue(res, 'data'), 'accessToken') && token) {
    mfaToken.value = token;
    mfaCode.value = '';
    return;
  }

  if (needCaptcha.value) await refreshCaptcha();
}

async function handleMfaVerify() {
  if (!mfaCode.value) {
    window.$message?.warning($t('page.auth.mfaCodePlaceholder'));
    return;
  }

  mfaSubmitting.value = true;
  try {
    const res = await cubeApi.user.mfaVerify({ mfaToken: mfaToken.value, code: mfaCode.value });
    const token = getFieldValue(res, 'data');
    const accessToken = getFieldValue(token, 'accessToken');
    const refreshToken = getFieldValue(token, 'refreshToken');
    if (!accessToken) {
      window.$message?.error(String(getFieldValue(res, 'message') ?? '') || $t('page.login.common.loginSuccess'));
      return;
    }
    const ok = await authStore.completeLogin(
      {
        accessToken: String(accessToken),
        refreshToken: refreshToken === undefined || refreshToken === null ? undefined : String(refreshToken)
      },
      true
    );
    if (ok) {
      mfaToken.value = '';
      window.$notification?.success({
        title: $t('page.login.common.loginSuccess'),
        message: $t('page.login.common.welcomeBack', { userName: authStore.userInfo.userName }),
        duration: 4500
      });
    }
  } finally {
    mfaSubmitting.value = false;
  }
}

onMounted(() => {
  if (needCaptcha.value) refreshCaptcha();

  // 仅开放单一第三方登录时直接跳转
  if (!showPasswordForm.value && oauthProviders.value.length === 1) {
    handleOAuth(oauthProviders.value[0].name);
  }
});
</script>

<template>
  <div v-if="mfaToken" class="mfa-panel">
    <ElAlert type="warning" :closable="false" show-icon :title="$t('page.auth.mfaTitle')" class="mb-16px">
      {{ $t('page.auth.mfaCodePlaceholder') }}
    </ElAlert>
    <ElInput
      v-model="mfaCode"
      maxlength="6"
      :placeholder="$t('page.auth.mfaCodePlaceholder')"
      size="large"
      @keyup.enter="handleMfaVerify"
    />
    <div class="mt-16px flex gap-8px">
      <ElButton type="primary" size="large" class="flex-1" :loading="mfaSubmitting" @click="handleMfaVerify">
        {{ $t('common.confirm') }}
      </ElButton>
      <ElButton size="large" @click="mfaToken = ''">{{ $t('common.backToHome') }}</ElButton>
    </div>
  </div>

  <template v-else>
    <ElForm
      v-if="showPasswordForm"
      ref="formRef"
      :model="model"
      :rules="rules"
      size="large"
      :show-label="false"
      @keyup.enter="handleSubmit"
    >
      <ElFormItem prop="userName">
        <ElInput v-model="model.userName" :placeholder="$t('page.login.common.userNamePlaceholder')" />
      </ElFormItem>
      <ElFormItem prop="password">
        <ElInput
          v-model="model.password"
          type="password"
          show-password
          :placeholder="$t('page.login.common.passwordPlaceholder')"
        />
      </ElFormItem>
      <ElFormItem v-if="needCaptcha" prop="captchaCode">
        <div class="w-full flex gap-8px">
          <ElInput v-model="model.captchaCode" :placeholder="$t('page.auth.captchaPlaceholder')" />
          <div
            class="h-38px min-w-100px flex-center cursor-pointer overflow-hidden border border-#d9d9d9 rd-4px border-solid px-4px"
            :title="$t('page.auth.refreshCaptcha')"
            @click="refreshCaptcha"
            v-html="captcha?.image"
          />
        </div>
      </ElFormItem>
      <ElSpace direction="vertical" :size="16" class="w-full" fill>
        <div class="flex-y-center justify-between">
          <ElCheckbox v-model="rememberMe">{{ $t('page.login.pwdLogin.rememberMe') }}</ElCheckbox>
          <ElButton link @click="emit('forgot')">
            {{ $t('page.login.pwdLogin.forgetPassword') }}
          </ElButton>
        </div>
        <ElButton
          type="primary"
          size="large"
          round
          class="w-full"
          :loading="authStore.loginLoading"
          @click="handleSubmit"
        >
          {{ $t('page.auth.login') }}
        </ElButton>
        <div class="text-center">
          <ElButton link @click="emit('register')">{{ $t('page.login.pwdLogin.register') }}</ElButton>
        </div>
      </ElSpace>
    </ElForm>

    <div v-if="oauthProviders.length" class="mt-24px">
      <ElDivider class="text-12px text-[var(--el-text-color-secondary)] !my-0">
        {{ $t('page.login.pwdLogin.otherLoginMode') }}
      </ElDivider>
      <div class="mt-16px flex flex-wrap justify-center gap-16px">
        <ElTooltip
          v-for="item in oauthProviders"
          :key="item.name"
          :content="item.nickName || item.name"
          placement="top"
        >
          <ElButton class="size-44px !p-0" :aria-label="item.nickName || item.name" @click="handleOAuth(item.name)">
            <img v-if="item.logo" :src="resolveLogo(item.logo)" class="size-24px object-contain" alt="" />
            <span v-else class="text-16px">{{ (item.nickName || item.name).slice(0, 1) }}</span>
          </ElButton>
        </ElTooltip>
      </div>
    </div>
  </template>
</template>
