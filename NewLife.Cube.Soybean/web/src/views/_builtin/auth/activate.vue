<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { useSiteStore } from '@/store/modules/site';
import { $t } from '@/locales';

defineOptions({ name: 'ActivatePage' });

const route = useRoute();
const router = useRouter();
const siteStore = useSiteStore();

const done = ref(false);
const linkError = ref('');
const submitting = ref(false);
const sending = ref(false);
const countdown = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;

const channel = ref<'mail' | 'sms'>('mail');
const account = ref('');
const code = ref('');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern = /^1\d{10}$/;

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

async function sendCode() {
  const text = account.value.trim();
  if (!(channel.value === 'mail' ? emailPattern : mobilePattern).test(text)) {
    window.$message?.warning(
      channel.value === 'mail' ? $t('page.auth.mailPlaceholder') : $t('page.auth.mobilePlaceholder')
    );
    return;
  }

  sending.value = true;
  try {
    await cubeApi.user.sendCode({
      channel: channel.value === 'mail' ? 'Mail' : 'Sms',
      username: text,
      action: 'activate'
    });
    window.$message?.success($t('page.auth.sendSuccess'));
    startCountdown();
  } catch {
    // 请求层已提示
  } finally {
    sending.value = false;
  }
}

async function activate() {
  const text = account.value.trim();
  if (!(channel.value === 'mail' ? emailPattern : mobilePattern).test(text)) {
    window.$message?.warning(
      channel.value === 'mail' ? $t('page.auth.mailPlaceholder') : $t('page.auth.mobilePlaceholder')
    );
    return;
  }
  if (!code.value.trim()) {
    window.$message?.warning($t('page.auth.codePlaceholder'));
    return;
  }

  submitting.value = true;
  try {
    const res = await cubeApi.user.activateByCode({
      channel: channel.value === 'mail' ? 'Mail' : 'Sms',
      account: text,
      code: code.value.trim()
    });
    if (Boolean(getFieldValue(getFieldValue(res, 'data'), 'activated'))) {
      done.value = true;
      window.$message?.success($t('page.auth.activateSuccess'));
    } else {
      window.$message?.warning(String(getFieldValue(res, 'message') ?? '') || $t('page.auth.activateFailed'));
    }
  } catch {
    // 请求层已提示
  } finally {
    submitting.value = false;
  }
}

onMounted(async () => {
  siteStore.load();

  const token = String(route.query.token || '');
  const target = String(route.query.account || '');
  if (!token || !target) return;

  account.value = target;
  try {
    const res = await cubeApi.user.activateByLink(token, target);
    if (Boolean(getFieldValue(getFieldValue(res, 'data'), 'activated'))) done.value = true;
    else linkError.value = $t('page.auth.activateFailed');
  } catch {
    linkError.value = $t('page.auth.activateFailed');
  }
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div class="activate-page flex-center">
    <ElCard class="activate-card">
      <template #header>
        <div class="text-center">
          <h3 class="text-20px text-primary font-500">{{ siteStore.siteName }}</h3>
          <p class="pt-4px text-13px text-[var(--el-text-color-secondary)]">{{ $t('page.auth.activateSubtitle') }}</p>
        </div>
      </template>

      <ElResult v-if="done" icon="success" :title="$t('page.auth.activateSuccess')" :sub-title="$t('page.auth.activateDone')">
        <template #extra>
          <ElButton type="primary" @click="router.push('/login')">{{ $t('page.auth.toLogin') }}</ElButton>
        </template>
      </ElResult>

      <template v-else>
        <ElAlert v-if="linkError" type="warning" :closable="false" show-icon class="mb-12px" :title="linkError">
          {{ $t('page.auth.activateHint') }}
        </ElAlert>

        <ElForm size="large" label-position="top">
          <ElFormItem :label="$t('page.auth.activateChannel')">
            <ElRadioGroup v-model="channel" class="w-full">
              <ElRadioButton value="mail" class="flex-1">{{ $t('page.auth.mailChannel') }}</ElRadioButton>
              <ElRadioButton value="sms" class="flex-1">{{ $t('page.auth.smsChannel') }}</ElRadioButton>
            </ElRadioGroup>
          </ElFormItem>
          <ElFormItem :label="$t('page.auth.account')" required>
            <ElInput
              v-model="account"
              :placeholder="channel === 'mail' ? $t('page.auth.mailPlaceholder') : $t('page.auth.mobilePlaceholder')"
            />
          </ElFormItem>
          <ElFormItem :label="$t('page.auth.codePlaceholder')" required>
            <div class="w-full flex gap-8px">
              <ElInput v-model="code" maxlength="6" :placeholder="$t('page.auth.codePlaceholder')" />
              <ElButton :loading="sending" :disabled="countdown > 0" @click="sendCode">
                {{ countdown > 0 ? $t('page.auth.seconds', { time: countdown }) : $t('page.auth.sendCode') }}
              </ElButton>
            </div>
          </ElFormItem>
          <ElButton type="primary" size="large" round class="w-full" :loading="submitting" @click="activate">
            {{ $t('page.auth.activate') }}
          </ElButton>
          <div class="pt-12px text-center">
            <ElButton link type="primary" @click="router.push('/login')">{{ $t('page.auth.backLogin') }}</ElButton>
          </div>
        </ElForm>
      </template>
    </ElCard>
  </div>
</template>

<style scoped>
.activate-page {
  min-height: 100vh;
  background: var(--el-bg-color-page);
}

.activate-card {
  width: 460px;
  max-width: calc(100vw - 32px);
}
</style>
