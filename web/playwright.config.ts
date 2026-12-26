import { defineConfig } from "@playwright/test";

const API = "http://localhost:8000";
const WEB = "http://localhost:3000";

// Starts the service and a production build of the web app, unless they are already running.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  use: { baseURL: WEB, viewport: { width: 1440, height: 900 }, trace: "retain-on-failure" },
  webServer: [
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
