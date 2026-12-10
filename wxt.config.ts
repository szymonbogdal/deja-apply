import { defineConfig } from 'wxt';

const E2E_HOSTS = ['*://nofluffjobs.com/*', '*://*.nofluffjobs.com/*'];

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  imports: false,
  manifest: ({ mode }) => ({
    name: 'DejaApply',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['storage', 'scripting', 'activeTab'],
    optional_host_permissions: ['*://*/*'],
    ...(mode === 'e2e' && { host_permissions: E2E_HOSTS }),
    commands: {
      'next-offer': {
        suggested_key: { default: 'Alt+Shift+J' },
        description: '__MSG_nextOfferCommand__',
      },
      'previous-offer': {
        suggested_key: { default: 'Alt+Shift+K' },
        description: '__MSG_previousOfferCommand__',
      },
      'not-interested-offer': {
        suggested_key: { default: 'Alt+Shift+X' },
        description: '__MSG_notInterestedOfferCommand__',
      },
    },
  }),
});
