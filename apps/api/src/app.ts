import { Hono } from "hono";

/**
 * Builds the API service as a fetch handler, so tests can inject requests
 * in-process without binding a port. `src/main.ts` is the only place that
 * attaches it to a real socket.
 */
export const createApp = () => {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  return app;
};

export type App = ReturnType<typeof createApp>;
