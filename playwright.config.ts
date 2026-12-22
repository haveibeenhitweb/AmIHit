import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e', testMatch: '*.spec.ts', fullyParallel: true, timeout: 30_000, reporter: 'list',
  use: { baseURL: 'http://localhost:4179', channel: 'chrome', launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])] } },
  webServer: { command: 'npx vite preview --outDir out/e2e --port 4179 --strictPort', port: 4179 },
  projects: [{ name: 'desktop', use: { viewport: { width: 1280, height: 800 } } }, { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome', viewport: { width: 360, height: 740 } } }],
});
