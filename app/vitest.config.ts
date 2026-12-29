import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Several suites spawn child processes (wrangler dry-run, stdio MCP bridge)
    // or launch headless Chrome; the default 5s/10s limits are flaky when the
    // whole suite runs in parallel.
    testTimeout: 30000,
    hookTimeout: 60000,
    teardownTimeout: 30000,
  },
});
