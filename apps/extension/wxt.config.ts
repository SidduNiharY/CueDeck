import { defineConfig } from 'wxt';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packagesDir = path.resolve(__dirname, '../../packages');

export default defineConfig({
  extensionApi: 'chrome',
  imports: false,
  modules: ['@wxt-dev/module-react'],
  alias: {
    '@cuedeck/types': path.resolve(packagesDir, 'types/dist/index.js'),
    '@cuedeck/api-client': path.resolve(packagesDir, 'api-client/dist/index.js'),
    '@cuedeck/sync': path.resolve(packagesDir, 'sync/dist/index.js'),
    '@cuedeck/ui-tokens': path.resolve(packagesDir, 'ui-tokens/dist/index.js'),
  },
  manifest: {
    name: 'CueDeck — Save & Highlight',
    short_name: 'CueDeck',
    description:
      '1-click media inbox & DOM snapshot capture for YouTube, LinkedIn, X, and Engineering Blogs.',
    version: '0.1.0',
    permissions: [
      'activeTab',
      'contextMenus',
      'storage',
      'scripting',
      'tabs',
      'alarms',
    ],
    host_permissions: [
      'http://localhost/*',
      'http://127.0.0.1/*',
      'https://*.youtube.com/*',
      'https://youtu.be/*',
      'https://*.linkedin.com/*',
      'https://x.com/*',
      'https://twitter.com/*',
      'https://*.twitter.com/*',
      'https://*/*',
      'http://*/*',
    ],
    commands: {
      'quick-save-page': {
        suggested_key: {
          default: 'Alt+Shift+S',
          mac: 'Alt+Shift+S',
        },
        description: 'Save current tab (with DOM snapshot) to CueDeck',
      },
    },
    action: {
      default_title: 'Save to CueDeck (Alt+Shift+S)',
      default_icon: {
        16: 'icon/16.png',
        32: 'icon/32.png',
        48: 'icon/48.png',
        128: 'icon/128.png',
      },
    },
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
  },
  vite: () => ({
    resolve: {
      alias: {
        '@cuedeck/types': path.resolve(packagesDir, 'types/dist/index.js'),
        '@cuedeck/api-client': path.resolve(packagesDir, 'api-client/dist/index.js'),
        '@cuedeck/sync': path.resolve(packagesDir, 'sync/dist/index.js'),
        '@cuedeck/ui-tokens': path.resolve(packagesDir, 'ui-tokens/dist/index.js'),
        '@': path.resolve(__dirname, 'src'),
      },
    },
  }),
});
