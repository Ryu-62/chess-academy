import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 2,
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH ||
        (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    },
    viewport: { width: 1280, height: 860 },
  },
  webServer: {
    command:
      'npm run build && npm exec -- vite preview --host 127.0.0.1 --port 4174 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
  },
})
