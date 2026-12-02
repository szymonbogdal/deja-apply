import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  imports: false,
  manifest: {
    name: 'DejaApply',
    description: 'Marks job offers and companies you have already applied to, on any job board.',
    permissions: ['storage', 'scripting', 'activeTab'],
    optional_host_permissions: ['*://*/*'],
    commands: {
      'next-offer': {
        suggested_key: { default: 'Alt+Shift+J' },
        description: 'Go to the next offer without a decision',
      },
      'previous-offer': {
        suggested_key: { default: 'Alt+Shift+K' },
        description: 'Go to the previous offer without a decision',
      },
    },
  },
});
