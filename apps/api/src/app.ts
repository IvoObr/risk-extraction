import { WORKBENCH_CORE } from "@workbench/core";
import { Hono } from "hono";

/**
 * Builds the API service as a fetch handler, so tests can inject requests
 * in-process without binding a port. `src/main.ts` is the only place that
 * attaches it to a real socket.
 *
 * The Disclosure, Extraction, Correction, Finding and Risk Policy endpoints
 * named in the spec arrive in later tickets; `/health` exists to prove the
 * workspace wiring.
 */
export const createApp = () => {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok", core: WORKBENCH_CORE.package }));

  return app;
};

export type App = ReturnType<typeof createApp>;
