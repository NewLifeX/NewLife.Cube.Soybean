<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import type { LoginConfig, OAuthPendingInfo } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { useAuthStore } from '@/store/modules/auth';
import { passwordsMatch, validateServerPassword } from '@/shared/password-policy';
import { $t } from '@/locales';

/** 归一化验证码：服务端可能调整字段大小写 */
function toCaptcha(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const captchaId = getFieldValue(raw, 'captchaId');
  const image = getFieldValue(raw, 'image');
  return captchaId || image ? { captchaId: String(captchaId ?? ''), image: String(image ?? '') } : null;
}

defineOptions({ name: 'RegisterPanel' });

interface Props {
  /** 登录/注册能力配置（父组件按租户加载） */
  config: LoginConfig | null;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  backLogin: [];
}>();

const route = useRoute();
const authStore = useAuthStore();

type Category = 'password' | 'mobile' | 'mail';

const category = ref<Category>('password');
const model = ref({
  username: '',
  email: '',
  mobile: '',
  code: '',
  password: '',
  confirmPassword: '',
  captchaCode: ''
});

const captcha = ref<{ captchaId: string; image: string } | null>(null);
const oauth = ref<OAuthPendingInfo | null>(null);
const oauthToken = ref('');
const submitting = ref(false);
const sending = ref(false);
const countdown = ref(0);
const pendingActivation = ref<{ channels: string[]; targets: string[] } | null>(null);
const resending = ref(false);
let timer: ReturnType<typeof setInterval> | undefined;

const ability = computed(() => props.config?.register ?? {});
const canPassword = computed(() => ability.value.password !== false);
const canSms = computed(() => ability.value.sms === true);
const canMail = computed(() => ability.value.mail === true);
const needCaptcha = computed(() => Boolean(ability.value.captcha));
const requireMail = computed(() => Boolean(ability.value.requireMailVerify));
const requireMobile = computed(() => Boolean(ability.value.requireMobileVerify));

const channel = computed<'Sms' | 'Mail'>(() => (category.value === 'mail' ? 'Mail' : 'Sms'));
const accountForCode = computed(() => (category.value === 'mail' ? model.value.email : model.value.mobile));

function startCountdown() {
  countdown.value = 60;
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }, 1000);
}

async function refreshCaptcha() {
  model.value.captchaCode = '';
  try {
    captcha.value = toCaptcha(getFieldValue(await cubeApi.user.getCaptcha(), 'data'));
  } catch {
    captcha.value = null;
  }
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern = /^1\d{10}$/;

function validate(): string {
  if (!canPassword.value && category.value === 'password') category.value = canSms.value ? 'mobile' : 'mail';

  if (category.value === 'password') {
    if (!model.value.username.trim()) return $t('page.auth.userNamePlaceholder');
    if (requireMail.value && !emailPattern.test(model.value.email.trim())) return $t('page.auth.emailPlaceholder');
    if (requireMobile.value && !mobilePattern.test(model.value.mobile.trim())) return $t('page.auth.mobilePlaceholder');
  }
  if (category.value === 'mail' && !emailPattern.test(model.value.email.trim())) return $t('page.auth.emailPlaceholder');
  if (category.value === 'mobile' && !mobilePattern.test(model.value.mobile.trim())) {
    return $t('page.auth.mobilePlaceholder');
  }
  if (category.value !== 'password' && !model.value.code.trim()) return $t('page.auth.codePlaceholder');
  if (!model.value.password) return $t('page.auth.passwordPlaceholder');
  const passwordError = validateServerPassword(
    model.value.password,
    props.config?.security?.passwordComplexity,
    props.config?.security?.passwordStrength
  );
  if (passwordError) return $t('page.auth.passwordRule');
  if (!passwordsMatch(model.value.password, model.value.confirmPassword)) {
    return $t('page.auth.confirmPasswordPlaceholder');
  }
  if (needCaptcha.value && !model.value.captchaCode) return $t('page.auth.captchaPlaceholder');
  return '';
}

async function sendCode() {
  const account = accountForCode.value.trim();
  const pattern = category.value === 'mail' ? emailPattern : mobilePattern;
  if (!pattern.test(account)) {
    window.$message?.warning(category.value === 'mail' ? $t('page.auth.emailPlaceholder') : $t('page.auth.mobilePlaceholder'));
    return;
  }

  sending.value = true;
  try {
    await cubeApi.user.sendCode({
      channel: channel.value,
      username: account,
      action: 'register',
      captchaId: captcha.value?.captchaId,
      captchaCode: model.value.captchaCode
    });
    window.$message?.success($t('page.auth.sendSuccess'));
    startCountdown();
  } catch {
    // 请求层已提示
  } finally {
    sending.value = false;
  }
}

async function handleSubmit() {
  const error = validate();
  if (error) {
    window.$message?.warning(error);
    return;
  }

  submitting.value = true;
  try {
    const res = await cubeApi.user.register({
      category: category.value === 'password' ? '' : category.value,
      username: category.value === 'password' ? model.value.username.trim() : undefined,
      email: category.value !== 'mobile' ? model.value.email.trim() || undefined : undefined,
      mobile: category.value !== 'mail' ? model.value.mobile.trim() || undefined : undefined,
      password: model.value.password,
      confirmPassword: model.value.confirmPassword,
      code: category.value === 'password' ? undefined : model.value.code.trim(),
      captchaId: captcha.value?.captchaId,
      captchaCode: model.value.captchaCode,
      oauthToken: oauthToken.value || undefined
    });

    const token = getFieldValue(res, 'data');
    const readResult = (name: string) => getFieldValue(token, name) ?? getFieldValue(res, name);
    const accessToken = readResult('accessToken');
    const refreshToken = readResult('refreshToken');
    if (readResult('pendingActivation') === true) {
      const channels = readResult('channels');
      const targets = readResult('targets');
      pendingActivation.value = {
        channels: Array.isArray(channels) ? channels.map(String) : [],
        targets: Array.isArray(targets) ? targets.map(String) : []
      };
      window.$message?.success($t('page.auth.registerPending'));
      return;
    }
    if (accessToken) {
      const ok = await authStore.completeLogin(
        {
          accessToken: String(accessToken),
          refreshToken: refreshToken === undefined || refreshToken === null ? undefined : String(refreshToken)
        },
        true
      );
      if (ok) window.$message?.success($t('page.auth.registerSuccess'));
      return;
    }

    window.$message?.success($t('page.auth.registerPending'));
    emit('backLogin');
  } catch {
    if (needCaptcha.value) await refreshCaptcha();
  } finally {
    submitting.value = false;
  }
}

/** 待激活回执上的目标已脱敏；重发时要求用户补全完整邮箱或手机号 */
async function resendActivation() {
  try {
    const { value } = await ElMessageBox.prompt(
      $t('page.auth.pendingResendPrompt'),
      $t('page.auth.pendingActivationResend'),
      {
        inputPattern: /^([\w.+-]+@[\w-]+(\.[\w-]+)+|1[3-9]\d{9})$/,
        inputErrorMessage: $t('page.auth.pendingResendInvalid'),
        confirmButtonText: $t('page.auth.sendCode'),
        cancelButtonText: $t('common.cancel')
      }
    );
    const account = String(value ?? '').trim();
    if (!account) return;
    resending.value = true;
    await cubeApi.user.sendActivateCode(account.includes('@') ? 'Mail' : 'Sms', account);
    window.$message?.success($t('page.auth.pendingResendSent'));
  } catch {
    // 用户取消或请求层已提示
  } finally {
    resending.value = false;
  }
}

onMounted(async () => {
  if (needCaptcha.value) refreshCaptcha();

  const token = String(route.query.oauthToken || '');
  if (!token) return;
  oauthToken.value = token;
  try {
    const info = getFieldValue(await cubeApi.user.getOAuthPendingInfo(token), 'data');
    if (info && typeof info === 'object') {
      oauth.value = {
        provider: String(getFieldValue(info, 'provider') ?? ''),
        username: String(getFieldValue(info, 'username') ?? ''),
        email: String(getFieldValue(info, 'email') ?? ''),
        mobile: String(getFieldValue(info, 'mobile') ?? ''),
        avatar: String(getFieldValue(info, 'avatar') ?? '')
      };
      model.value.username = oauth.value.username || '';
      model.value.email = oauth.value.email || '';
      model.value.mobile = oauth.value.mobile || '';
      if (oauth.value.email) category.value = 'mail';
      else if (oauth.value.mobile) category.value = 'mobile';
    }
  } catch {
    // 预填失败不阻断手动注册
  }
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div class="register-panel">
    <div v-if="pendingActivation" class="pending-activation" data-testid="pending-activation">
      <ElAlert
        type="success"
        :closable="false"
        show-icon
        :title="$t('page.auth.registerPending')"
        :description="$t('page.auth.pendingActivationDesc', { targets: pendingActivation.targets.join('、') || '-' })"
      />
      <div class="mt-16px flex flex-wrap gap-8px">
        <ElButton type="primary" :loading="resending" @click="resendActivation">
          {{ $t('page.auth.pendingActivationResend') }}
        </ElButton>
        <ElButton @click="emit('backLogin')">{{ $t('page.auth.backLogin') }}</ElButton>
      </div>
    </div>
    <template v-else>
    <ElRadioGroup v-if="canPassword || canSms || canMail" v-model="category" class="mb-16px w-full">
      <ElRadioButton v-if="canPassword" value="password" class="flex-1">
        {{ $t('page.auth.passwordRegister') }}
      </ElRadioButton>
      <ElRadioButton v-if="canSms" value="mobile" class="flex-1">{{ $t('page.auth.smsRegister') }}</ElRadioButton>
      <ElRadioButton v-if="canMail" value="mail" class="flex-1">{{ $t('page.auth.mailRegister') }}</ElRadioButton>
    </ElRadioGroup>

    <ElForm size="large" label-position="top" @keyup.enter="handleSubmit">
      <template v-if="category === 'password'">
        <ElFormItem :label="$t('page.auth.userName')" required>
          <ElInput v-model="model.username" :placeholder="$t('page.auth.userNamePlaceholder')" autocomplete="username" />
        </ElFormItem>
        <ElFormItem v-if="canMail || requireMail" :label="$t('page.auth.email')" :required="requireMail">
          <ElInput v-model="model.email" :placeholder="$t('page.auth.emailPlaceholder')" />
        </ElFormItem>
        <ElFormItem v-if="canSms || requireMobile" :label="$t('page.auth.mobile')" :required="requireMobile">
          <ElInput v-model="model.mobile" :placeholder="$t('page.auth.mobilePlaceholder')" />
        </ElFormItem>
      </template>

      <ElFormItem v-else-if="category === 'mobile'" :label="$t('page.auth.mobile')" required>
        <ElInput v-model="model.mobile" :placeholder="$t('page.auth.mobilePlaceholder')" />
      </ElFormItem>
      <ElFormItem v-else :label="$t('page.auth.email')" required>
        <ElInput v-model="model.email" :placeholder="$t('page.auth.emailPlaceholder')" />
      </ElFormItem>

      <ElFormItem v-if="category !== 'password'" :label="$t('page.auth.codePlaceholder')" required>
        <div class="w-full flex gap-8px">
          <ElInput v-model="model.code" maxlength="6" :placeholder="$t('page.auth.codePlaceholder')" />
          <ElButton :loading="sending" :disabled="countdown > 0" @click="sendCode">
            {{ countdown > 0 ? $t('page.auth.seconds', { time: countdown }) : $t('page.auth.sendCode') }}
          </ElButton>
        </div>
      </ElFormItem>

      <ElFormItem :label="$t('page.auth.password')" required>
        <ElInput
          v-model="model.password"
          type="password"
          show-password
          autocomplete="new-password"
          :placeholder="$t('page.auth.passwordPlaceholder')"
        />
      </ElFormItem>
      <ElFormItem :label="$t('page.auth.confirmPassword')" required>
        <ElInput
          v-model="model.confirmPassword"
          type="password"
          show-password
          autocomplete="new-password"
          :placeholder="$t('page.auth.confirmPasswordPlaceholder')"
        />
      </ElFormItem>

      <ElFormItem v-if="needCaptcha" :label="$t('page.auth.captcha')" required>
        <div class="w-full flex gap-8px">
          <ElInput v-model="model.captchaCode" :placeholder="$t('page.auth.captchaPlaceholder')" />
          <div
            class="h-38px min-w-100px cursor-pointer flex-center overflow-hidden rd-4px border border-solid border-#d9d9d9 px-4px"
            :title="$t('page.auth.refreshCaptcha')"
            v-html="captcha?.image"
            @click="refreshCaptcha"
          />
        </div>
      </ElFormItem>

      <ElButton type="primary" size="large" round class="w-full" :loading="submitting" @click="handleSubmit">
        {{ $t('page.auth.register') }}
      </ElButton>
      <div class="pt-12px text-center">
        <ElButton link type="primary" @click="emit('backLogin')">{{ $t('page.auth.backLogin') }}</ElButton>
      </div>
    </ElForm>
    </template>
  </div>
</template>
