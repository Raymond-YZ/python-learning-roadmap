'use strict';
const { defineConfig, devices } = require('@playwright/test');

// Not the app's own port, so tests never meet a running copy or its saved progress.
const PORT = 8799;

module.exports = defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://127.0.0.1:' + PORT },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    // An iPhone's size and touch, still in Chromium so one installed browser is enough.
    { name: 'phone', use: { ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: 'python3 -m http.server ' + PORT + ' --bind 127.0.0.1',
    url: 'http://127.0.0.1:' + PORT + '/',
    reuseExistingServer: false,
  },
});
