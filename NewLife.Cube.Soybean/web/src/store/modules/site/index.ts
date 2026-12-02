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

  return {
    ...(raw as SiteConfig),
    name: String(getFieldValue(raw, 'name') ?? ''),
    logo: String(getFieldValue(raw, 'logo') ?? ''),
    loginBackground: String(getFieldValue(raw, 'loginBackground') ?? ''),
    loginTip: String(getFieldValue(raw, 'loginTip') ?? ''),
    copyright: String(getFieldValue(raw, 'copyright') ?? '')
  };
}

/** 站点品牌配置（/Cube/Site，匿名可访问） */
export const useSiteStore = defineStore(SetupStoreId.Site, () => {
  const site = ref<SiteConfig>({});

  let loading: Promise<void> | null = null;

  const siteName = computed(() => site.value.name || $t('system.title'));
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

  /** 加载站点配置（仅首次请求，失败静默回退默认品牌） */
  async function load() {
    if (loading) return loading;

    loading = cubeApi.site
      .getSite()
      .then(res => {
        site.value = normalizeSite(getFieldValue(res, 'data') ?? res.data);
        applyBranding();
      })
      .catch(() => {
        loading = null;
      });

    return loading;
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
    const res = await cubeApi.site.getSite().catch(() => null);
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
    load,
    refresh
  };
});
