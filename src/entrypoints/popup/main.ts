import { createApp } from 'vue';
import '@/assets/style.css';
import { t } from '@/platform/i18n';
import App from './App.vue';

document.documentElement.lang = t('language');
createApp(App).mount('#app');
