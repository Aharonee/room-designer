import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/closet-planner/',
    trace: 'off',
    viewport: { width: 1440, height: 880 },
    // Software WebGL so the 3D views render on machines without a GPU.
    launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 880 } } },
  ],
  webServer: {
    // Served from a sub-path, like GitHub Pages serves a project site.
    command: 'npm run build && npx vite preview --port 4173 --strictPort --base /closet-planner/',
    url: 'http://localhost:4173/closet-planner/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
