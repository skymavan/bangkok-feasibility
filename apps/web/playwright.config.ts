import { defineConfig } from "@playwright/test";

// End-to-end tests drive the real app against the real API.
// Start the API first:  cd services/api && uv run uvicorn api.main:app --port 8000
// BASE_URL=https://… runs the same tests against a deployed site instead.
const liveUrl = process.env.BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: liveUrl ?? "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      // Software WebGL so the map and the 3D scene render in headless Chromium.
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
      ],
    },
  },
  webServer: liveUrl
    ? undefined
    : {
        command: "pnpm dev",
        url: "http://localhost:3000",
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
