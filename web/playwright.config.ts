import { defineConfig } from "@playwright/test";

const API = "http://localhost:8000";
const LOCAL = "http://localhost:3000";
// Set BASE_URL to test a deployed site; nothing is started on this machine then.
const WEB = process.env.BASE_URL || LOCAL;

// Starts the service and a production build of the web app, unless they are already running.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  use: { baseURL: WEB, viewport: { width: 1440, height: 900 }, trace: "retain-on-failure" },
  webServer: process.env.BASE_URL ? undefined : [
    {
      command: "uv run uvicorn app.main:app --port 8000",
      cwd: "../backend",
      env: { WEB_ORIGIN: WEB },
      url: `${API}/api/health`,
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: "npm run build && npm run start -- -p 3000",
      env: { NEXT_PUBLIC_API_URL: API },
      url: WEB,
      reuseExistingServer: true,
      timeout: 300_000,
    },
  ],
});
