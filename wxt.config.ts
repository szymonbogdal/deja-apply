import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  imports: false,
  manifest: {
    name: 'DejaApply',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['storage', 'scripting', 'activeTab'],
    optional_host_permissions: ['*://*/*'],
    commands: {
      'next-offer': {
        suggested_key: { default: 'Alt+Shift+J' },
        description: '__MSG_nextOfferCommand__',
      },
      'previous-offer': {
        suggested_key: { default: 'Alt+Shift+K' },
        description: '__MSG_previousOfferCommand__',
      },
    },
  },
});
