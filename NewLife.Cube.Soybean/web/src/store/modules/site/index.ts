import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { SiteConfig } from '@newlifex/cube';
import { cubeApi } from '@/api/cube';
import { getFieldValue } from '@/shared/field-lookup';
import { SetupStoreId } from '@/enum';
import { $t } from '@/locales';

/** 归一化站点配置：服务端可能调整字段大小写，页面只消费 canonical 键 */
function normalizeSite(raw: unknown): SiteConfig {
  if (!raw || typeof raw !== 'object') return {};

  const languageRaw = getFieldValue(raw, 'language');
  const featuresRaw = getFieldValue(raw, 'features');
  const language =
    languageRaw && typeof languageRaw === 'object'
      ? {
          current: String(getFieldValue(languageRaw, 'current') ?? ''),
          default: String(getFieldValue(languageRaw, 'default') ?? ''),
          locked: getFieldValue(languageRaw, 'locked') === true,
          options: (() => {
            const list = getFieldValue(languageRaw, 'options');
            return Array.isArray(list)
              ? list.map(item => ({
                  name: String(getFieldValue(item, 'name') ?? ''),
                  nativeName: String(getFieldValue(item, 'nativeName') ?? ''),
                  englishName: String(getFieldValue(item, 'englishName') ?? '')
                }))
              : [];
          })()
        }
      : undefined;

  return {
    ...(raw as SiteConfig),
    name: String(getFieldValue(raw, 'name') ?? ''),
    logo: String(getFieldValue(raw, 'logo') ?? ''),
    loginBackground: String(getFieldValue(raw, 'loginBackground') ?? ''),
    loginTip: String(getFieldValue(raw, 'loginTip') ?? ''),
    copyright: String(getFieldValue(raw, 'copyright') ?? ''),
    language,
    features:
      featuresRaw && typeof featuresRaw === 'object'
        ? {
            ai: {
              enabled: getFieldValue(getFieldValue(featuresRaw, 'ai'), 'enabled') === true,
              primaryColor: String(getFieldValue(getFieldValue(featuresRaw, 'ai'), 'primaryColor') ?? ''),
              secondaryColor: String(getFieldValue(getFieldValue(featuresRaw, 'ai'), 'secondaryColor') ?? ''),
              mermaidUrl: String(getFieldValue(getFieldValue(featuresRaw, 'ai'), 'mermaidUrl') ?? '')
            },
            menuSearch: getFieldValue(featuresRaw, 'menuSearch') !== false
          }
        : undefined
  };
}

/** 站点品牌配置（/Cube/Site，匿名可访问） */
export const useSiteStore = defineStore(SetupStoreId.Site, () => {
  const site = ref<SiteConfig>({});

  let loading: Promise<void> | null = null;
  /** 当前进行中/已缓存请求对应的租户，切换租户时不能用旧结果回写 */
  let loadingTenant = '';
  let loadVersion = 0;

  const siteName = computed(() => {
    const full = site.value.name || $t('system.title');
    // 侧栏品牌只显示产品名，皮肤标识留在登录页与标题里，避免窄侧栏截断
    return full.replace(/（[^）]*）|\([^)]*\)/g, '').trim() || full;
  });
  /** 后台配置的 Logo 地址，协议相对地址补全为当前协议，其余原样使用 */
  const logo = computed(() => {
    const value = site.value.logo || '';
    if (!value) return '';
    if (/^https?:\/\//i.test(value)) return value;
    if (value.startsWith('//')) return `${window.location.protocol}${value}`;
    return value;
  });
  const loginBackground = computed(() => site.value.loginBackground || '');
  const loginTip = computed(() => site.value.loginTip || '');
  const copyright = computed(() => site.value.copyright || '');
  /** 站点语言清单与锁定状态 */
  const language = computed(() => site.value.language ?? {});
  /** 站点功能开关 */
  const features = computed(() => site.value.features ?? {});

  /**
   * 加载站点配置（同一租户只请求一次，失败静默回退默认品牌）
   *
   * @param tenant 登录页选择的租户标识（编号/编码/名称）
   * @param force 是否跳过缓存强制刷新
   */
  async function load(tenant?: string, force = false) {
    const scope = tenant || '';
    if (!force && loading && loadingTenant === scope) return loading;

    loadingTenant = scope;
    const version = ++loadVersion;
    const request = cubeApi.site
      .getSite(scope || undefined)
      .then(res => {
        if (version !== loadVersion) return;
        site.value = normalizeSite(getFieldValue(res, 'data') ?? res.data);
        applyBranding();
      })
      .catch(() => {
        if (version === loadVersion) loading = null;
      });
    loading = request;

    return request;
  }

  /** 站点品牌写入标题与 favicon，后台修改后无需刷新页面 */
  function applyBranding() {
    if (typeof document === 'undefined') return;

    if (site.value.name) document.title = site.value.name;

    const icon = logo.value;
    if (!icon) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = icon;
  }

  /** 重新拉取站点配置（后台保存品牌配置后调用，避免整页刷新） */
  async function refresh() {
    loading = null;
    const version = ++loadVersion;
    const res = await cubeApi.site.getSite().catch(() => null);
    if (version !== loadVersion) return;
    const data = getFieldValue(res, 'data') ?? res?.data;
    if (data) {
      site.value = normalizeSite(data);
      applyBranding();
    }
  }

  return {
    site,
    siteName,
    logo,
    loginBackground,
    loginTip,
    copyright,
    language,
    features,
    load,
    refresh
  };
});
