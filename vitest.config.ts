import { defineConfig } from "vitest/config";

// Two seams only (see CLAUDE.md): unit tests on the pure logic in `core`, and
// everything else through the API seam in-process. `apps/web` has no suite.
export default defineConfig({
  test: {
    projects: ["packages/core", "apps/api"],
  },
});
