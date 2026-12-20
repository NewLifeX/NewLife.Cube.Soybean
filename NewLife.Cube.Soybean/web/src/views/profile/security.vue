<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { PASSWORD_STRENGTH_MAX, computeSecurityScore, scorePasswordStrength } from '@/shared/security';
import { useAuthStore } from '@/store/modules/auth';
import { $t } from '@/locales';

defineOptions({ name: 'ProfileSecurityPage' });

const router = useRouter();
const authStore = useAuthStore();

const panel = ref<'mail' | 'sms' | null>(null);
const contact = reactive({ account: '', code: '' });
const sending = ref(false);
const verifying = ref(false);

const pwd = reactive({ oldPassword: '', newPassword: '', newPassword2: '' });
const pwdSaving = ref(false);
/** 密码强度仅作即时的展示提示，不改变既有提交校验 */
const pwdStrength = computed(() => scorePasswordStrength(pwd.newPassword));
/** 是否需要旧密码（SSO 登录可免旧密码） */
const requireOldPass = ref(true);

const mfaEnabled = ref(false);
const mfaAvailable = ref(false);
const mfaSetup = ref<{ qrCodeUri: string; secret: string } | null>(null);
const mfaCode = ref('');
const mfaBusy = ref(false);
const backupCodes = ref<string[] | null>(null);
const disableVisible = ref(false);
const disableCode = ref('');

const closeVisible = ref(false);
const closeBusy = ref(false);

/** 安全评分只取自真实账号状态与 MFA 状态，不虚构设备或历史事件 */
const securityScore = computed(() =>
  computeSecurityScore({
    enable: authStore.cubeInfo.enable,
    mailVerified: authStore.cubeInfo.mailVerified,
    mobileVerified: authStore.cubeInfo.mobileVerified,
    mfaEnabled: mfaEnabled.value,
    mfaAvailable: mfaAvailable.value
  })
);

const mail = () => String(authStore.cubeInfo.mail ?? '');
const mobile = () => String(authStore.cubeInfo.mobile ?? '');

async function loadMfaStatus() {
  try {
    const data = getFieldValue(await cubeApi.user.mfaStatus(), 'data');
    mfaEnabled.value = Boolean(getFieldValue(data, 'enabled'));
    mfaAvailable.value = Boolean(getFieldValue(data, 'available'));
  } catch {
    mfaAvailable.value = false;
  }
}

async function loadPasswordPolicy() {
  try {
    const data = getFieldValue(await cubeApi.user.changePasswordPolicy(), 'data');
    const value = getFieldValue(data, 'requireOldPass');
    if (typeof value === 'boolean') requireOldPass.value = value;
  } catch {
    // 策略接口不可用时保守要求旧密码，后端仍会做最终校验
    requireOldPass.value = true;
  }
}

function openPanel(value: 'mail' | 'sms') {
  panel.value = panel.value === value ? null : value;
  contact.account = value === 'mail' ? mail() : mobile();
  contact.code = '';
}

async function sendVerifyCode() {
  const target = contact.account.trim();
  if (!target) {
    window.$message?.warning(panel.value === 'mail' ? $t('page.auth.mailPlaceholder') : $t('page.auth.mobilePlaceholder'));
    return;
  }
  sending.value = true;
  try {
    await cubeApi.user.sendCode({
      channel: panel.value === 'mail' ? 'Mail' : 'Sms',
      username: target,
      action: 'bind'
    });
    window.$message?.success($t('page.auth.sendSuccess'));
  } catch {
    // 请求层已提示
  } finally {
    sending.value = false;
  }
}

async function verifyContact() {
  const target = contact.account.trim();
  if (!target || !contact.code.trim()) {
    window.$message?.warning($t('page.auth.codePlaceholder'));
    return;
  }
  verifying.value = true;
  try {
    await cubeApi.user.verifyContact({
      channel: panel.value === 'mail' ? 'Mail' : 'Sms',
      account: target,
      code: contact.code.trim()
    });
    window.$message?.success($t('page.auth.verifySuccess'));
    panel.value = null;
    await authStore.getUserInfo();
  } catch {
    // 请求层已提示
  } finally {
    verifying.value = false;
  }
}

async function changePassword() {
  if (requireOldPass.value && !pwd.oldPassword) {
    window.$message?.warning($t('page.auth.oldPasswordPlaceholder'));
    return;
  }
  if (!pwd.newPassword || pwd.newPassword.length < 8) {
    window.$message?.warning($t('page.auth.passwordRule'));
    return;
  }
  if (pwd.newPassword !== pwd.newPassword2) {
    window.$message?.warning($t('page.auth.confirmNewPasswordPlaceholder'));
    return;
  }

  pwdSaving.value = true;
  try {
    await cubeApi.user.changePassword({
      oldPassword: requireOldPass.value ? pwd.oldPassword : undefined,
      newPassword: pwd.newPassword,
      newPassword2: pwd.newPassword2
    });
    window.$message?.success($t('page.auth.passwordChanged'));
    pwd.oldPassword = '';
    pwd.newPassword = '';
    pwd.newPassword2 = '';
  } catch {
    // 请求层已提示
  } finally {
    pwdSaving.value = false;
  }
}

async function setupMfa() {
  mfaBusy.value = true;
  try {
    const data = getFieldValue(await cubeApi.user.mfaSetup(), 'data');
    const qrCodeUri = getFieldValue(data, 'qrCodeUri');
    const secret = getFieldValue(data, 'secret');
    mfaSetup.value = data ? { qrCodeUri: String(qrCodeUri ?? ''), secret: String(secret ?? '') } : null;
  } catch {
    // 请求层已提示
  } finally {
    mfaBusy.value = false;
  }
}

async function activateMfa() {
  if (!mfaCode.value) return;
  mfaBusy.value = true;
  try {
    const res = await cubeApi.user.mfaActivate(mfaCode.value);
    const codes = getFieldValue(getFieldValue(res, 'data'), 'backupCodes');
    backupCodes.value = Array.isArray(codes) ? codes.map(String) : [];
    mfaEnabled.value = true;
    mfaSetup.value = null;
    mfaCode.value = '';
    window.$message?.success($t('page.auth.mfaEnabledDone'));
  } catch {
    // 请求层已提示
  } finally {
    mfaBusy.value = false;
  }
}

async function disableMfa() {
  if (!disableCode.value) return;
  mfaBusy.value = true;
  try {
    await cubeApi.user.mfaDisable(disableCode.value);
    mfaEnabled.value = false;
    disableVisible.value = false;
    disableCode.value = '';
    window.$message?.success($t('page.auth.mfaDisabledDone'));
  } catch {
    // 请求层已提示
  } finally {
    mfaBusy.value = false;
  }
}

async function closeAccount() {
  closeBusy.value = true;
  try {
    await cubeApi.user.closeAccount();
    closeVisible.value = false;
    window.$message?.success($t('page.auth.closeAccountDone'));
    await authStore.resetStore();
    await router.push('/login');
  } catch {
    window.$message?.error($t('page.auth.closeAccountFailed'));
  } finally {
    closeBusy.value = false;
  }
}

onMounted(() => {
  loadMfaStatus();
  loadPasswordPolicy();
});
</script>

<template>
  <div class="security-page">
    <ElCard shadow="never">
      <template #header>{{ $t('page.auth.securityScore') }}</template>
      <div class="security-score">
        <div class="security-score__value">{{ securityScore }}<span>/ 100</span></div>
        <div class="security-score__main">
          <ElProgress :percentage="securityScore" :stroke-width="10" :show-text="false" />
          <div class="pt-6px text-12px text-[var(--el-text-color-secondary)]">
            {{ $t('page.auth.securityScoreHint') }}
          </div>
        </div>
      </div>
    </ElCard>

    <ElCard shadow="never">
      <template #header>{{ $t('page.auth.contactVerify') }}</template>
      <ElDescriptions :column="1" border>
        <ElDescriptionsItem :label="$t('page.auth.email')">
          <div class="flex-y-center gap-8px">
            <span>{{ mail() || $t('page.auth.unbound') }}</span>
            <ElTag v-if="mail()" :type="authStore.cubeInfo.mailVerified ? 'success' : 'warning'" size="small">
              {{ authStore.cubeInfo.mailVerified ? $t('page.auth.mailVerified') : $t('page.auth.unverified') }}
            </ElTag>
            <ElButton v-if="mail()" size="small" @click="openPanel('mail')">
              {{ authStore.cubeInfo.mailVerified ? $t('page.auth.change') : $t('page.auth.verify') }}
            </ElButton>
          </div>
        </ElDescriptionsItem>
        <ElDescriptionsItem :label="$t('page.auth.mobile')">
          <div class="flex-y-center gap-8px">
            <span>{{ mobile() || $t('page.auth.unbound') }}</span>
            <ElTag v-if="mobile()" :type="authStore.cubeInfo.mobileVerified ? 'success' : 'warning'" size="small">
              {{ authStore.cubeInfo.mobileVerified ? $t('page.auth.mobileVerified') : $t('page.auth.unverified') }}
            </ElTag>
            <ElButton v-if="mobile()" size="small" @click="openPanel('sms')">
              {{ authStore.cubeInfo.mobileVerified ? $t('page.auth.change') : $t('page.auth.verify') }}
            </ElButton>
          </div>
        </ElDescriptionsItem>
      </ElDescriptions>

      <ElForm v-if="panel" label-position="top" class="mt-16px max-w-520px">
        <ElFormItem :label="panel === 'mail' ? $t('page.auth.newMail') : $t('page.auth.newMobile')" required>
          <ElInput v-model="contact.account" :placeholder="panel === 'mail' ? $t('page.auth.mailPlaceholder') : $t('page.auth.mobilePlaceholder')" />
        </ElFormItem>
        <ElFormItem :label="$t('page.auth.codePlaceholder')" required>
          <div class="w-full flex gap-8px">
            <ElInput v-model="contact.code" maxlength="6" />
            <ElButton :loading="sending" @click="sendVerifyCode">{{ $t('page.auth.sendVerifyCode') }}</ElButton>
          </div>
        </ElFormItem>
        <ElButton type="primary" :loading="verifying" @click="verifyContact">{{ $t('page.auth.verify') }}</ElButton>
      </ElForm>
    </ElCard>

    <ElCard shadow="never">
      <template #header>{{ $t('page.auth.changePassword') }}</template>
      <ElForm label-position="top" class="max-w-520px">
        <ElFormItem v-if="requireOldPass" :label="$t('page.auth.oldPassword')" required>
          <ElInput v-model="pwd.oldPassword" type="password" show-password autocomplete="current-password" :placeholder="$t('page.auth.oldPasswordPlaceholder')" />
        </ElFormItem>
        <ElAlert
          v-else
          type="info"
          :closable="false"
          show-icon
          :title="$t('page.auth.oldPasswordNotRequired')"
          class="mb-12px"
        />
        <ElFormItem :label="$t('page.auth.newPassword')" required>
          <ElInput v-model="pwd.newPassword" type="password" show-password autocomplete="new-password" :placeholder="$t('page.auth.newPasswordPlaceholder')" />
          <div class="pt-4px text-12px text-[var(--el-text-color-secondary)]">{{ $t('page.auth.passwordRule') }}</div>
          <div
            class="pwd-strength"
            role="meter"
            :aria-label="$t('page.auth.newPassword')"
            aria-valuemin="0"
            :aria-valuemax="PASSWORD_STRENGTH_MAX"
            :aria-valuenow="pwdStrength"
          >
            <span
              v-for="bar in PASSWORD_STRENGTH_MAX"
              :key="bar"
              class="pwd-strength__bar"
              :class="{ 'is-on': bar <= pwdStrength }"
              aria-hidden="true"
            />
            <span class="pwd-strength__value">{{ pwdStrength }} / {{ PASSWORD_STRENGTH_MAX }}</span>
          </div>
        </ElFormItem>
        <ElFormItem :label="$t('page.auth.confirmNewPassword')" required>
          <ElInput v-model="pwd.newPassword2" type="password" show-password autocomplete="new-password" :placeholder="$t('page.auth.confirmNewPasswordPlaceholder')" />
        </ElFormItem>
        <ElButton type="primary" :loading="pwdSaving" @click="changePassword">{{ $t('page.auth.changePassword') }}</ElButton>
      </ElForm>
    </ElCard>

    <ElCard shadow="never">
      <template #header>{{ $t('page.auth.mfaTitle') }}</template>
      <ElAlert v-if="!mfaAvailable" type="info" :closable="false" show-icon :title="$t('page.auth.mfaUnavailable')" />
      <template v-else>
        <ElAlert
          v-if="mfaEnabled"
          type="success"
          :closable="false"
          show-icon
          :title="$t('page.auth.mfaEnabled')"
          :description="$t('page.auth.mfaEnabledHint')"
        />
        <ElAlert
          v-else
          type="warning"
          :closable="false"
          show-icon
          :title="$t('page.auth.mfaDisabled')"
          :description="$t('page.auth.mfaDisabledHint')"
        />

        <div class="mt-12px flex gap-8px">
          <ElButton v-if="!mfaEnabled" type="primary" :loading="mfaBusy" @click="setupMfa">
            {{ $t('page.auth.enableMfa') }}
          </ElButton>
          <ElButton v-else type="danger" plain @click="disableVisible = true">{{ $t('page.auth.disableMfa') }}</ElButton>
        </div>

        <div v-if="mfaSetup" class="mfa-setup mt-16px">
          <h4 class="mb-8px font-600">{{ $t('page.auth.setupMfa') }}</h4>
          <img :src="mfaSetup.qrCodeUri" :alt="$t('page.auth.mfaTitle')" class="mfa-qr" />
          <ElAlert type="info" :closable="false" show-icon :title="$t('page.auth.scanHint')" :description="mfaSetup.secret" />
          <div class="mt-12px flex gap-8px">
            <ElInput v-model="mfaCode" maxlength="6" :placeholder="$t('page.auth.mfaCodePlaceholder')" />
            <ElButton type="primary" :loading="mfaBusy" @click="activateMfa">{{ $t('page.auth.activateMfa') }}</ElButton>
          </div>
        </div>

        <ElAlert
          v-if="backupCodes"
          type="warning"
          :closable="false"
          show-icon
          :title="$t('page.auth.backupCodes')"
          class="mt-16px"
        >
          <p>{{ $t('page.auth.backupHint') }}</p>
          <pre class="backup-codes">{{ backupCodes.join('\n') }}</pre>
          <ElButton size="small" @click="backupCodes = null">{{ $t('page.auth.savedBackup') }}</ElButton>
        </ElAlert>
      </template>
    </ElCard>

    <ElCard shadow="never">
      <template #header>{{ $t('page.auth.closeAccount') }}</template>
      <ElAlert type="warning" :closable="false" show-icon :title="$t('page.auth.closeAccountWarning')" :description="$t('page.auth.closeAccountDesc')" />
      <ElButton class="mt-16px" type="danger" @click="closeVisible = true">{{ $t('page.auth.closeAccount') }}</ElButton>
    </ElCard>

    <ElDialog v-model="disableVisible" :title="$t('page.auth.disableMfa')" width="420px">
      <p class="pb-8px">{{ $t('page.auth.disableMfaHint') }}</p>
      <ElInput v-model="disableCode" maxlength="6" :placeholder="$t('page.auth.mfaCodePlaceholder')" />
      <template #footer>
        <ElButton @click="disableVisible = false">{{ $t('common.cancel') }}</ElButton>
        <ElButton type="danger" :loading="mfaBusy" @click="disableMfa">{{ $t('page.auth.disableMfa') }}</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="closeVisible" :title="$t('page.auth.closeAccount')" width="440px">
      <p>{{ $t('page.auth.closeAccountConfirm') }}</p>
      <template #footer>
        <ElButton @click="closeVisible = false">{{ $t('common.cancel') }}</ElButton>
        <ElButton type="danger" :loading="closeBusy" @click="closeAccount">{{ $t('page.auth.closeAccount') }}</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.security-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.security-page :deep(.el-card) {
  border-radius: 8px;
}

.security-score {
  display: flex;
  align-items: center;
  gap: 20px;
}

.security-score__value {
  flex: none;
  min-width: 86px;
  color: var(--el-color-primary);
  font-size: 32px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.security-score__value span {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  font-weight: 400;
}

.security-score__main {
  flex: 1;
  min-width: 0;
}

.mfa-qr {
  display: block;
  width: 160px;
  height: 160px;
  margin: 8px auto;
}

.backup-codes {
  margin: 8px 0;
  padding: 8px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  font-family: ui-monospace, monospace;
}

.pwd-strength {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding-top: 6px;
}

.pwd-strength__bar {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: var(--el-fill-color-light);
  transition: background-color var(--el-transition-duration-fast);
}

.pwd-strength__bar.is-on {
  background: var(--el-color-primary);
}

.pwd-strength__value {
  flex: none;
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
</style>
