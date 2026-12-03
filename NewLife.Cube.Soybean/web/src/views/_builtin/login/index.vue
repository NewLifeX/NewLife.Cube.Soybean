<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getPaletteColorByNumber, mixColor } from '@sa/color';
import type { LoginConfig } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { useAppStore } from '@/store/modules/app';
import { useThemeStore } from '@/store/modules/theme';
import { useSiteStore } from '@/store/modules/site';
import { getFieldValue } from '@/shared/field-lookup';
import { $t } from '@/locales';
import PwdLogin from './modules/pwd-login.vue';
import CodeLogin from './modules/code-login.vue';
import RegisterPanel from './modules/register.vue';
import ResetPwd from './modules/reset-pwd.vue';

defineOptions({ name: 'LoginPage' });

interface Props {
  /** 登录模块：pwd-login / code-login / register / reset-pwd */
  module?: string;
}

const props = defineProps<Props>();

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const themeStore = useThemeStore();
const siteStore = useSiteStore();

const config = ref<LoginConfig | null>(null);
const configLoading = ref(false);

const tenant = computed(() => (route.query.tenant as string) || undefined);

/** 当前模块 */
const activeModule = computed(() => props.module || String(route.params.module || 'pwd-login'));

/** 登录方式页签只在登录模块显示 */
const showTabs = computed(() => ['pwd-login', 'code-login'].includes(activeModule.value));

/** 登录能力：密码/短信/邮箱 */
const ability = computed(() => config.value?.login ?? {});

const tabs = computed(
  () =>
    [
      ability.value.password !== false ? { name: 'pwd-login', label: $t('page.auth.passwordTab') } : null,
      ability.value.sms || ability.value.mail ? { name: 'code-login', label: $t('page.auth.codeTab') } : null
    ].filter(Boolean) as Array<{ name: string; label: string }>
);

/** 归一化登录配置：服务端可能调整字段大小写 */
function toLoginConfig(raw: unknown): LoginConfig | null {
  if (!raw || typeof raw !== 'object') return null;

  const loginRaw = getFieldValue(raw, 'login');
  const registerRaw = getFieldValue(raw, 'register');
  const oauthRaw = getFieldValue(raw, 'oauth');
  const code = getFieldValue(raw, 'code');

  return {
    ...(raw as LoginConfig),
    enableTenant: Boolean(getFieldValue(raw, 'enableTenant')),
    code: typeof code === 'string' ? code : undefined,
    login:
      loginRaw && typeof loginRaw === 'object'
        ? {
            password: getFieldValue(loginRaw, 'password') as boolean | undefined,
            sms: getFieldValue(loginRaw, 'sms') as boolean | undefined,
            mail: getFieldValue(loginRaw, 'mail') as boolean | undefined,
            captcha: getFieldValue(loginRaw, 'captcha') as boolean | undefined
          }
        : undefined,
    register:
      registerRaw && typeof registerRaw === 'object'
        ? {
            enabled: getFieldValue(registerRaw, 'enabled') as boolean | undefined,
            password: getFieldValue(registerRaw, 'password') as boolean | undefined,
            sms: getFieldValue(registerRaw, 'sms') as boolean | undefined,
            mail: getFieldValue(registerRaw, 'mail') as boolean | undefined,
            captcha: getFieldValue(registerRaw, 'captcha') as boolean | undefined,
            requireMailVerify: getFieldValue(registerRaw, 'requireMailVerify') as boolean | undefined,
            requireMobileVerify: getFieldValue(registerRaw, 'requireMobileVerify') as boolean | undefined
          }
        : undefined,
    oauth: Array.isArray(oauthRaw)
      ? oauthRaw.map(item => {
          const logo = getFieldValue(item, 'logo');
          const nickName = getFieldValue(item, 'nickName');
          return {
            name: String(getFieldValue(item, 'name') ?? ''),
            logo: typeof logo === 'string' ? logo : undefined,
            nickName: typeof nickName === 'string' ? nickName : undefined
          };
        })
      : []
  };
}

async function loadConfig() {
  configLoading.value = true;
  try {
    config.value = toLoginConfig(getFieldValue(await cubeApi.user.getLoginConfig(tenant.value), 'data'));
  } catch {
    // 登录能力接口不可用时按“全部开放”降级，实际登录仍由后端校验
    config.value = { login: { password: true, sms: false, mail: false } };
  } finally {
    configLoading.value = false;
  }
}

function handleTabChange(name: string | number) {
  if (String(name) === activeModule.value) return;
  router.replace({ path: `/login/${name}`, query: route.query });
}

function toModule(name: string) {
  router.push({ path: `/login/${name}`, query: route.query });
}

onMounted(() => {
  siteStore.load();
  loadConfig();
});

// 切换租户参数时重新加载登录能力
watch(tenant, loadConfig);

/** 后台配置的 Logo 加载失败时退回内置默认 Logo */
const logoBroken = ref(false);
const showLogo = computed(() => Boolean(siteStore.logo) && !logoBroken.value);
watch(
  () => siteStore.logo,
  () => {
    logoBroken.value = false;
  }
);

const bgThemeColor = computed(() =>
  themeStore.darkMode ? getPaletteColorByNumber(themeStore.themeColor, 600) : themeStore.themeColor
);

const bgColor = computed(() => {
  const COLOR_WHITE = '#ffffff';

  const ratio = themeStore.darkMode ? 0.5 : 0.2;

  return mixColor(COLOR_WHITE, themeStore.themeColor, ratio);
});

const backgroundStyle = computed(() => {
  if (!siteStore.loginBackground) return { backgroundColor: bgColor.value };

  return {
    backgroundColor: bgColor.value,
    backgroundImage: `url("${siteStore.loginBackground}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center'
  };
});
</script>

<template>
  <div class="relative size-full flex-center overflow-hidden" :style="backgroundStyle">
    <WaveBg v-if="!siteStore.loginBackground" :theme-color="bgThemeColor" />
    <ElCard class="login-card relative z-4 w-auto rd-12px">
      <div class="w-420px lt-sm:w-300px">
        <header class="flex-y-center justify-between">
          <img
            v-if="showLogo"
            :src="siteStore.logo"
            class="size-64px object-contain lt-sm:size-48px"
            alt="logo"
            @error="logoBroken = true"
          />
          <SystemLogo v-else class="size-64px lt-sm:size-48px" />
          <h3 class="text-balance text-26px text-primary font-500 lt-sm:text-20px">{{ siteStore.siteName }}</h3>
          <div class="i-flex-col">
            <ThemeSchemaSwitch
              :theme-schema="themeStore.themeScheme"
              :show-tooltip="false"
              class="text-20px lt-sm:text-18px"
              @switch="themeStore.toggleThemeScheme"
            />
            <LangSwitch
              v-if="themeStore.header.multilingual.visible"
              :lang="appStore.locale"
              :lang-options="appStore.localeOptions"
              :show-tooltip="false"
              @change-lang="appStore.changeLocale"
            />
          </div>
        </header>
        <main class="pt-16px">
          <h3 class="text-18px text-primary font-medium">
            {{
              activeModule === 'register'
                ? $t('page.auth.registerTitle')
                : activeModule === 'reset-pwd'
                  ? $t('page.auth.forgotTitle')
                  : $t('page.login.pwdLogin.title')
            }}
          </h3>
          <p v-if="siteStore.loginTip" class="pt-8px text-14px text-#888">{{ siteStore.loginTip }}</p>

          <ElTabs
            v-if="showTabs && tabs.length > 1"
            :model-value="activeModule"
            class="login-tabs pt-8px"
            @tab-change="handleTabChange"
          >
            <ElTabPane v-for="tab in tabs" :key="tab.name" :label="tab.label" :name="tab.name" />
          </ElTabs>

          <div v-loading="configLoading" class="pt-12px">
            <PwdLogin
              v-if="activeModule === 'pwd-login' && config"
              :config="config"
              @register="toModule('register')"
              @forgot="toModule('reset-pwd')"
            />
            <CodeLogin v-else-if="activeModule === 'code-login' && config" :config="config" />
            <RegisterPanel
              v-else-if="activeModule === 'register'"
              :config="config"
              @back-login="toModule('pwd-login')"
            />
            <ResetPwd v-else-if="activeModule === 'reset-pwd'" @back-login="toModule('pwd-login')" />
          </div>

          <div v-if="activeModule !== 'pwd-login' && activeModule !== 'code-login'" class="pt-12px text-center">
            <ElButton link type="primary" @click="toModule('pwd-login')">{{ $t('page.auth.backLogin') }}</ElButton>
          </div>
        </main>
      </div>
    </ElCard>
    <footer
      v-if="siteStore.copyright"
      class="absolute bottom-16px z-4 text-12px text-#888"
      v-html="siteStore.copyright"
    />
  </div>
</template>

<style scoped>
.login-card :deep(.el-card__body) {
  padding: 24px 28px;
}

.login-tabs :deep(.el-tabs__header) {
  margin-bottom: 8px;
}

.login-tabs :deep(.el-tabs__nav-wrap::after) {
  height: 1px;
}
</style>
