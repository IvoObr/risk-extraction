import type { ExtractionProvider } from "@workbench/core";
import {
  CreateDisclosureSchema,
  apiError,
  createDisclosure,
  createFixtureExtractionProvider,
  runExtraction,
  validationDetails,
} from "@workbench/core";
import { Hono } from "hono";

import {
  findDisclosure,
  findExtraction,
  listDisclosures,
  saveDisclosure,
  saveExtraction,
} from "./store.js";

export interface AppOptions {
  /**
   * The extraction boundary. Defaults to the fixture-backed mock with its
   * dev latency; tests inject one with no latency, and ticket 08 injects one
   * configured to fail.
   */
  readonly provider?: ExtractionProvider;
}

/**
 * Builds the API service as a fetch handler, so tests can inject requests
 * in-process without binding a port. `src/main.ts` is the only place that
 * attaches it to a real socket.
 *
 * Failures answer with the shared error body from `core`, so the client parses
 * them as strictly as it parses successes. Endpoints arrive with the ticket
 * that needs them: Findings and policies with ticket 05, Corrections and
 * `?raw=true` with 06 and 07.
 */
export const createApp = ({ provider = createFixtureExtractionProvider() }: AppOptions = {}) => {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.get("/disclosures", (c) => c.json({ disclosures: listDisclosures() }));

  app.post("/disclosures", async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const parsed = CreateDisclosureSchema.safeParse(body);

    if (!parsed.success) {
      return c.json(
        apiError("invalid_request", "Disclosure body failed validation", [
          ...validationDetails(parsed.error),
        ]),
        400,
      );
    }

    return c.json(saveDisclosure(createDisclosure(parsed.data, new Date())), 201);
  });

  app.get("/disclosures/:id", (c) => {
    const id = c.req.param("id");
    const disclosure = findDisclosure(id);

    return disclosure === undefined
      ? c.json(apiError("not_found", `No Disclosure with id '${id}'`), 404)
      : c.json(disclosure);
  });

  // Extraction is a POST: it is slow, non-deterministic and creates state.
  app.post("/disclosures/:id/extractions", async (c) => {
    const id = c.req.param("id");
    const disclosure = findDisclosure(id);

    if (disclosure === undefined) {
      return c.json(apiError("not_found", `No Disclosure with id '${id}'`), 404);
    }

    // Ticket 08 wraps this in the retry policy and answers 502 when the
    // provider fails out; until then a provider failure is an internal error.
    const extraction = await runExtraction({ disclosure, provider });

    return c.json(saveExtraction(extraction), 201);
  });

  app.get("/extractions/:id", (c) => {
    const id = c.req.param("id");
    const extraction = findExtraction(id);

    return extraction === undefined
      ? c.json(apiError("not_found", `No Extraction with id '${id}'`), 404)
      : c.json(extraction);
  });

  app.notFound((c) => c.json(apiError("not_found", `No route for ${c.req.path}`), 404));

  app.onError((error, c) => {
    console.error(error);

    return c.json(apiError("internal_error", "The request could not be completed"), 500);
  });

  return app;
};

export type App = ReturnType<typeof createApp>;
