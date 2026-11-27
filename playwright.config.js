import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir:'./tests',
  use:{browserName:'chromium',baseURL:'http://127.0.0.1:4188'},
  webServer:{command:'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4188 --strictPort',url:'http://127.0.0.1:4188',reuseExistingServer:!process.env.CI},
});
