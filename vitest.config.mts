import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Mirror tsconfig's "@/*" path so component tests can import app code.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    setupFiles: ["./tests/setup-protour.ts"],
    // Reuse workers across files (~1 s off a ~4.5 s run); auto-unstub so no file's env/global stubs leak into the next.
    isolate: false,
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
