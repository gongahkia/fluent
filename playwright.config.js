import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1, // one persistent browser profile per test file
  reporter: [["list"]],
})
