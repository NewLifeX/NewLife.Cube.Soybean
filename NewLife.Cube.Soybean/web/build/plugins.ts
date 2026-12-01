import process from 'node:process';
import path from 'node:path';
import type { PluginOption } from 'vite';
import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import progress from 'vite-plugin-progress';
import unocss from '@unocss/vite';
import presetIcons from '@unocss/preset-icons';
import { FileSystemIconLoader } from '@iconify/utils/lib/loader/node-loaders';
import { createSvgIconsPlugin } from 'vite-plugin-svg-icons';
import Icons from 'unplugin-icons/vite';
import IconsResolver from 'unplugin-icons/resolver';
import Components from 'unplugin-vue-components/vite';
import AutoImport from 'unplugin-auto-import/vite';
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers';

export function setupVitePlugins(viteEnv: Env.ImportMeta, buildTime: string) {
  const { VITE_ICON_PREFIX, VITE_ICON_LOCAL_PREFIX } = viteEnv;
  const localIconPath = path.join(process.cwd(), 'src/assets/svg-icon');
  const collectionName = VITE_ICON_LOCAL_PREFIX.replace(`${VITE_ICON_PREFIX}-`, '');

  const customCollections = {
    [collectionName]: FileSystemIconLoader(localIconPath, svg =>
      svg.replace(/^<svg\s/, '<svg width="1em" height="1em" ')
    )
  };

  const plugins: PluginOption[] = [
    vue(),
    vueJsx(),
    progress(),
    unocss({
      presets: [
        presetIcons({
          prefix: `${VITE_ICON_PREFIX}-`,
          scale: 1,
          extraProperties: { display: 'inline-block' },
          collections: customCollections,
          warn: true
        })
      ]
    }),
    Icons({
      compiler: 'vue3',
      customCollections,
      scale: 1,
      defaultClass: 'inline-block'
    }),
    AutoImport({
      dts: 'src/typings/auto-imports.d.ts',
      imports: ['vue', 'vue-router', 'pinia'],
      resolvers: [ElementPlusResolver({ importStyle: false })]
    }),
    Components({
      dts: 'src/typings/components.d.ts',
      types: [{ from: 'vue-router', names: ['RouterLink', 'RouterView'] }],
      resolvers: [
        ElementPlusResolver({ importStyle: false }),
        IconsResolver({ customCollections: [collectionName], componentPrefix: VITE_ICON_PREFIX })
      ]
    }),
    createSvgIconsPlugin({
      iconDirs: [localIconPath],
      symbolId: `${VITE_ICON_LOCAL_PREFIX}-[dir]-[name]`,
      inject: 'body-last',
      customDomId: '__SVG_ICON_LOCAL__'
    }),
    {
      name: 'html-plugin',
      apply: 'build',
      transformIndexHtml(html) {
        return html.replace('<head>', `<head>\n    <meta name="buildTime" content="${buildTime}">`);
      }
    }
  ];

  return plugins;
}
