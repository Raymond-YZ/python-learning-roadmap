'use strict';
const { defineConfig } = require('@playwright/test');

// Not the app's own port, so tests never meet a running copy or its saved progress.
const PORT = 8799;

module.exports = defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://127.0.0.1:' + PORT },
  webServer: {
    command: 'python3 -m http.server ' + PORT + ' --bind 127.0.0.1',
    url: 'http://127.0.0.1:' + PORT + '/',
    reuseExistingServer: false,
  },
});
