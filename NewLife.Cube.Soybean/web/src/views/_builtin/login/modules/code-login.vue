<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { LoginConfig } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useAuthStore } from '@/store/modules/auth';
import { getFieldValue } from '@/shared/field-lookup';
import { $t } from '@/locales';

/** 归一化验证码：服务端可能调整字段大小写 */
function toCaptcha(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const captchaId = getFieldValue(raw, 'captchaId');
  const image = getFieldValue(raw, 'image');
  return captchaId || image ? { captchaId: String(captchaId ?? ''), image: String(image ?? '') } : null;
}

defineOptions({ name: 'CodeLogin' });

interface Props {
  /** 登录能力配置（父组件按租户加载） */
  config: LoginConfig;
}

const props = defineProps<Props>();

const authStore = useAuthStore();

/** 登录渠道：mobile=短信，mail=邮箱 */
const channel = ref<'mobile' | 'mail'>(props.config?.login?.sms ? 'mobile' : 'mail');

const model = ref({ account: '', code: '', captchaCode: '' });
const captcha = ref<{ captchaId: string; image: string } | null>(null);
const sending = ref(false);
const countdown = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;

const canSms = computed(() => props.config?.login?.sms === true);
const canMail = computed(() => props.config?.login?.mail === true);
const needCaptcha = computed(() => Boolean(props.config?.login?.captcha));
/** 发码可能需要独立开关（防短信轰炸），与登录验证码分开判断 */
const needSendCaptcha = computed(() => Boolean(props.config?.login?.captcha || props.config?.login?.sendCode));
const showCaptcha = computed(() => needCaptcha.value || needSendCaptcha.value);

const accountLabel = computed(() =>
  channel.value === 'mobile' ? $t('page.auth.mobilePlaceholder') : $t('page.auth.mailPlaceholder')
);

const accountPattern = computed(() => (channel.value === 'mobile' ? /^1\d{10}$/ : /^[^\s@]+@[^\s@]+\.[^\s@]+$/));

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

async function sendCode() {
  if (!accountPattern.value.test(model.value.account.trim())) {
    window.$message?.warning(accountLabel.value);
    return;
  }
  if (needSendCaptcha.value && !model.value.captchaCode) {
    window.$message?.warning($t('page.auth.captchaPlaceholder'));
    return;
  }

  sending.value = true;
  try {
    await cubeApi.user.sendCode({
      channel: channel.value === 'mobile' ? 'Sms' : 'Mail',
      username: model.value.account.trim(),
      action: 'login',
      captchaId: captcha.value?.captchaId,
      captchaCode: model.value.captchaCode
    });
    window.$message?.success($t('page.auth.sendSuccess'));
    startCountdown();
    if (needSendCaptcha.value) await refreshCaptcha();
  } catch {
    // 请求层已提示
  } finally {
    sending.value = false;
  }
}

async function handleSubmit() {
  if (!model.value.account.trim()) {
    window.$message?.warning(accountLabel.value);
    return;
  }
  if (!model.value.code.trim()) {
    window.$message?.warning($t('page.auth.codePlaceholder'));
    return;
  }
  if (needCaptcha.value && !model.value.captchaCode) {
    window.$message?.warning($t('page.auth.captchaPlaceholder'));
    return;
  }

  await authStore.loginByCode(model.value.account.trim(), model.value.code.trim(), channel.value, {
    captchaId: captcha.value?.captchaId,
    captchaCode: model.value.captchaCode,
    redirect: true
  });
  if (needCaptcha.value) await refreshCaptcha();
}

function switchChannel(value?: string | number | boolean) {
  channel.value = value === 'mail' ? 'mail' : 'mobile';
  model.value.code = '';
}

onMounted(() => {
  if (showCaptcha.value) refreshCaptcha();
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <ElForm size="large" :show-label="false" @keyup.enter="handleSubmit">
    <ElFormItem v-if="canSms && canMail">
      <ElRadioGroup :model-value="channel" class="w-full" @change="switchChannel">
        <ElRadioButton value="mobile" class="flex-1">{{ $t('page.auth.sms') }}</ElRadioButton>
        <ElRadioButton value="mail" class="flex-1">{{ $t('page.auth.mail') }}</ElRadioButton>
      </ElRadioGroup>
    </ElFormItem>

    <ElFormItem>
      <ElInput v-model="model.account" :placeholder="accountLabel" autocomplete="username" />
    </ElFormItem>

    <ElFormItem>
      <div class="w-full flex gap-8px">
        <ElInput v-model="model.code" maxlength="6" :placeholder="$t('page.auth.codePlaceholder')" class="flex-1" />
        <ElButton :loading="sending" :disabled="countdown > 0" @click="sendCode">
          {{ countdown > 0 ? $t('page.auth.seconds', { time: countdown }) : $t('page.auth.sendCode') }}
        </ElButton>
      </div>
    </ElFormItem>

    <ElFormItem v-if="showCaptcha">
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

    <ElButton
      type="primary"
      size="large"
      round
      class="mt-8px w-full"
      :loading="authStore.loginLoading"
      @click="handleSubmit"
    >
      {{ $t('page.auth.login') }}
    </ElButton>
  </ElForm>
</template>
