<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { cubeApi } from '@/api/cube';
import { passwordsMatch } from '@/shared/password-policy';
import { $t } from '@/locales';

defineOptions({ name: 'ResetPwd' });

const emit = defineEmits<{
  backLogin: [];
}>();

type Channel = 'mail' | 'sms';

const channel = ref<Channel>('mail');
const step = ref<'input' | 'reset'>('input');
const account = ref('');
const code = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const sending = ref(false);
const submitting = ref(false);
const countdown = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern = /^1\d{10}$/;

const accountPlaceholder = computed(() =>
  channel.value === 'mail' ? $t('page.auth.mailPlaceholder') : $t('page.auth.mobilePlaceholder')
);

// 按账号格式自动选择渠道：邮箱 → 邮件，手机号 → 短信
watch(account, value => {
  const text = String(value ?? '').trim();
  if (!text) return;
  if (emailPattern.test(text)) channel.value = 'mail';
  else if (mobilePattern.test(text)) channel.value = 'sms';
});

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

function channelOf(value: Channel) {
  return value === 'mail' ? 'Mail' : 'Sms';
}

async function sendCode() {
  const text = account.value.trim();
  if (!(channel.value === 'mail' ? emailPattern : mobilePattern).test(text)) {
    window.$message?.warning(accountPlaceholder.value);
    return;
  }

  sending.value = true;
  try {
    await cubeApi.user.sendCode({
      channel: channelOf(channel.value),
      username: text,
      action: 'reset'
    });
    window.$message?.success($t('page.auth.sendSuccess'));
    step.value = 'reset';
    startCountdown();
  } catch {
    // 请求层已提示
  } finally {
    sending.value = false;
  }
}

async function handleReset() {
  if (!code.value.trim()) {
    window.$message?.warning($t('page.auth.codePlaceholder'));
    return;
  }
  if (!newPassword.value || newPassword.value.length < 6) {
    window.$message?.warning($t('page.auth.passwordRule'));
    return;
  }
  if (!passwordsMatch(newPassword.value, confirmPassword.value)) {
    window.$message?.warning($t('page.auth.confirmPasswordPlaceholder'));
    return;
  }

  submitting.value = true;
  try {
    await cubeApi.user.resetPassword({
      username: account.value.trim(),
      code: code.value.trim(),
      newPassword: newPassword.value,
      confirmPassword: confirmPassword.value
    });
    window.$message?.success($t('page.auth.resetSuccess'));
    emit('backLogin');
  } catch {
    // 请求层已提示
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div class="reset-panel">
    <p class="pb-12px text-13px text-[var(--el-text-color-secondary)]">{{ $t('page.auth.forgotSubtitle') }}</p>

    <ElForm size="large" label-position="top">
      <ElFormItem :label="$t('page.auth.channel')">
        <ElRadioGroup v-model="channel" class="w-full">
          <ElRadioButton value="mail" class="flex-1">{{ $t('page.auth.mailChannel') }}</ElRadioButton>
          <ElRadioButton value="sms" class="flex-1">{{ $t('page.auth.smsChannel') }}</ElRadioButton>
        </ElRadioGroup>
      </ElFormItem>

      <ElFormItem :label="$t('page.auth.account')" required>
        <ElInput v-model="account" :placeholder="accountPlaceholder" :disabled="step === 'reset'" />
      </ElFormItem>

      <template v-if="step === 'reset'">
        <ElAlert type="info" :closable="false" show-icon class="mb-12px">
          {{ $t('page.auth.sendSuccess') }}
        </ElAlert>
        <ElFormItem :label="$t('page.auth.codePlaceholder')" required>
          <div class="w-full flex gap-8px">
            <ElInput v-model="code" maxlength="6" :placeholder="$t('page.auth.codePlaceholder')" />
            <ElButton :loading="sending" :disabled="countdown > 0" @click="sendCode">
              {{ countdown > 0 ? $t('page.auth.seconds', { time: countdown }) : $t('page.auth.resend') }}
            </ElButton>
          </div>
        </ElFormItem>
        <ElFormItem :label="$t('page.auth.newPassword')" required>
          <ElInput
            v-model="newPassword"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="$t('page.auth.newPasswordPlaceholder')"
          />
        </ElFormItem>
        <ElFormItem :label="$t('page.auth.confirmNewPassword')" required>
          <ElInput
            v-model="confirmPassword"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="$t('page.auth.confirmNewPasswordPlaceholder')"
          />
        </ElFormItem>
        <ElButton type="primary" size="large" round class="w-full" :loading="submitting" @click="handleReset">
          {{ $t('page.auth.resetPassword') }}
        </ElButton>
      </template>

      <ElButton v-else type="primary" size="large" round class="w-full" :loading="sending" @click="sendCode">
        {{ $t('page.auth.sendCode') }}
      </ElButton>
    </ElForm>
  </div>
</template>
