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

// 已开启「登录页显示租户」且解析到租户时提示，避免用户进到默认租户而毫不知情
const tenantTip = computed(() => {
  const cfg = config.value;
  if (!cfg?.loginShowTenant || !cfg.tenantName) return '';
  return $t('page.login.signingIn', { name: cfg.tenantName });
});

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
  <div class="login-page" :style="backgroundStyle">
    <div class="login-shell" :class="{ 'is-simple': !!siteStore.loginBackground }">
      <aside v-if="!siteStore.loginBackground" class="login-hero">
        <WaveBg :theme-color="bgThemeColor" />
        <div class="hero-content">
          <div class="hero-brand">
            <img v-if="showLogo" :src="siteStore.logo" class="hero-logo" alt="" @error="logoBroken = true" />
            <SystemLogo v-else class="hero-logo" />
            <div class="hero-brand-text">
              <strong>{{ $t('page.login.brand') }}</strong>
              <span>{{ $t('page.login.brandSub') }}</span>
            </div>
          </div>
          <h1 class="hero-title">{{ $t('page.login.heroTitle') }}</h1>
          <p class="hero-desc">{{ $t('page.login.heroDesc') }}</p>
          <ul class="hero-points">
            <li><i>✓</i>{{ $t('page.login.heroPoint1') }}</li>
            <li><i>✓</i>{{ $t('page.login.heroPoint2') }}</li>
            <li><i>✓</i>{{ $t('page.login.heroPoint3') }}</li>
            <li><i>✓</i>{{ $t('page.login.heroPoint4') }}</li>
          </ul>
          <div class="hero-foot">
            <span>© 2002-{{ new Date().getFullYear() }} 新生命团队</span>
          </div>
        </div>
      </aside>

      <section class="login-panel">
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
          <h3 class="text-balance text-22px text-primary font-500 lt-sm:text-20px">{{ $t('page.login.brand') }}</h3>
          <div class="flex-y-center gap-6px">
            <ThemeSchemaSwitch
              :theme-schema="themeStore.themeScheme"
              :show-tooltip="false"
              class="text-20px lt-sm:text-18px"
              @switch="themeStore.toggleThemeScheme"
            />
            <LangSwitch
              v-if="themeStore.header.multilingual.visible && !appStore.localeLocked"
              :lang="appStore.locale"
              :lang-options="appStore.localeOptions"
              :show-tooltip="false"
              @change-lang="appStore.changeLocale"
            />
          </div>
        </header>
        <main class="pt-16px">
          <h3 class="text-20px text-primary font-medium">
            {{
              activeModule === 'register'
                ? $t('page.auth.registerTitle')
                : activeModule === 'reset-pwd'
                  ? $t('page.auth.forgotTitle')
                  : activeModule === 'pwd-login'
                    ? $t('page.login.welcome')
                    : $t('page.login.pwdLogin.title')
            }}
          </h3>
          <p v-if="activeModule === 'pwd-login'" class="pt-6px text-13px text-#8a8f99">
            {{ $t('page.login.welcomeSub') }}
          </p>
          <p v-if="siteStore.loginTip" class="pt-8px text-14px text-#888">{{ siteStore.loginTip }}</p>
          <!-- 多租户：明确告知正在登录哪个租户（后端已用 EnableTenant && LoginShowTenant 合成该开关） -->
          <p v-if="tenantTip" class="pt-8px text-13px text-primary" data-testid="login-tenant-tip">{{ tenantTip }}</p>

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
      </section>
    </div>
    <footer
      v-if="siteStore.copyright"
      class="login-copyright absolute bottom-16px z-4 text-12px text-#888"
      v-html="siteStore.copyright"
    />
  </div>
</template>

<style scoped>
.login-page {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  min-height: 100vh;
  padding: 40px 24px;
  overflow: hidden;
  background-color: #f5f6f7;
  background-image:
    radial-gradient(circle at 1px 1px, rgba(100, 108, 255, 0.12) 1px, transparent 0);
  background-size: 24px 24px;
}

.login-shell {
  position: relative;
  z-index: 4;
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(460px, 0.9fr);
  width: 100%;
  max-width: 1180px;
  min-height: 600px;
  background: var(--el-bg-color, #fff);
  border: 1px solid var(--el-border-color-lighter, #e4e7ed);
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 16px 48px rgba(31, 35, 41, 0.08);
}

.login-hero {
  position: relative;
  overflow: hidden;
  padding: 44px 48px;
  color: #fff;
  background: linear-gradient(155deg, var(--el-color-primary, #646cff) 0%, var(--el-color-primary-dark-2, #5058e6) 100%);
}

.hero-content {
  position: relative;
  z-index: 3;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.hero-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.hero-logo {
  width: 40px;
  height: 40px;
  object-fit: contain;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.16);
  padding: 4px;
}

.hero-brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.hero-brand-text strong {
  font-size: 16px;
  font-weight: 600;
}

.hero-brand-text span {
  font-size: 11px;
  letter-spacing: 0.06em;
  color: rgba(255, 255, 255, 0.66);
}

.hero-title {
  margin: 40px 0 12px;
  font-size: 34px;
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.hero-desc {
  margin: 0;
  max-width: 30em;
  font-size: 13.5px;
  line-height: 1.8;
  color: rgba(255, 255, 255, 0.78);
}

.hero-points {
  list-style: none;
  margin: 28px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.hero-points li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 13px;
  line-height: 1.65;
  color: rgba(255, 255, 255, 0.88);
}

.hero-points i {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-style: normal;
  color: #fff;
  background: rgba(255, 255, 255, 0.18);
}

.hero-foot {
  margin-top: auto;
  padding-top: 40px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.62);
}

.login-panel {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 36px 32px;
  background: var(--el-bg-color, #fff);
}

.login-shell.is-simple {
  grid-template-columns: minmax(0, 1fr);
  max-width: 520px;
  min-height: 0;
}

.login-card {
  width: auto;
  box-shadow: none;
  border: none;
}

.login-card :deep(.el-card__body) {
  padding: 8px 4px;
}

.login-tabs :deep(.el-tabs__header) {
  margin-bottom: 8px;
}

.login-tabs :deep(.el-tabs__nav-wrap::after) {
  height: 1px;
}

.login-copyright {
  text-align: center;
}

:global(html.dark) .login-page {
  background-color: #0f1115;
  background-image: radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.08) 1px, transparent 0);
}

@media (max-width: 991px) {
  .login-page {
    padding: 0;
    background-image: none;
  }  .login-shell {
    grid-template-columns: minmax(0, 1fr);
    min-height: 100vh;
    border: none;
    border-radius: 0;
    box-shadow: none;
  }

  .login-hero {
    display: none;
  }

  .login-panel {
    padding: 24px 16px;
  }
}
</style>
