import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const edgePath = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export default defineConfig({
  testDir: './tests', testMatch: 'browser.spec.mjs', workers: 1, timeout: 90000,
  fullyParallel: false, reporter: 'list', outputDir: 'test-results',
  use: { baseURL: 'http://127.0.0.1:4173', browserName: 'chromium', headless: true, viewport: { width: 1440, height: 1000 }, launchOptions: { executablePath: process.env.PLAYWRIGHT_BROWSER_PATH || (existsSync(edgePath) ? edgePath : undefined) }, trace: 'retain-on-failure' },
});
