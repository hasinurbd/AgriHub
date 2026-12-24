import { defineConfig } from '@playwright/test';

/* Browser tests against the production build. E2E_PORT lets two runs share a machine. */
const port = Number(process.env.E2E_PORT || 4173);
const executablePath = process.env.PW_CHROMIUM || undefined;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 30_000,
  use: { baseURL: `http://localhost:${port}`, launchOptions: { executablePath }, screenshot: 'only-on-failure', actionTimeout: 8_000 },
  webServer: { command: `npx vite preview --port ${port} --strictPort`, port, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'admin-phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, testMatch: /admin/, grep: /is clean/ },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, testMatch: /pages|story/ }
  ]
});
