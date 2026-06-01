import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
  manifest_version: 3,
  name: 'Linkverse',
  version: '0.1.0',
  description: 'Save the current page to your Linkverse library in one click.',
  permissions: ['activeTab', 'contextMenus', 'storage', 'scripting', 'declarativeNetRequest'],
  optional_host_permissions: ['<all_urls>'],
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  action: {
    default_popup: 'src/popup/index.html',
    default_title: 'Save to Linkverse',
  },
  icons: {
    '16': 'icons/icon16.png',
    '32': 'icons/icon32.png',
    '48': 'icons/icon48.png',
    '128': 'icons/icon128.png',
  },
  commands: {
    '_execute_action': {
      suggested_key: {
        default: 'Ctrl+Shift+S',
        mac: 'Command+Shift+S',
      },
      description: 'Save current tab to Linkverse',
    },
  },
})
