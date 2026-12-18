import { defineConfig } from 'playwright/test';

export default defineConfig({ testDir: './browser', timeout: 60000, use: { browserName: 'chromium', headless: true, launchOptions: process.env.CI ? {} : { executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' } } });
