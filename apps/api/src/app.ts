import type { ApiError, ExtractionProvider, RetryPolicy } from "@workbench/core";
import {
  CreateDisclosureSchema,
  DEFAULT_RETRY_POLICY,
  InvalidEnvelopeError,
  ProviderUnavailableError,
  apiError,
  createDisclosure,
  createFixtureExtractionProvider,
  evaluate,
  findRiskPolicy,
  riskPolicies,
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
  /**
   * The retry policy the extraction boundary runs under. Defaults to three
   * attempts at a fixed delay; tests inject a policy that records the delay
   * instead of sleeping it.
   */
  readonly retry?: RetryPolicy;
}

/**
 * A provider that failed out is the service's upstream failing, not the
 * request being wrong: 502, carrying the shared error body. An invalid
 * envelope names what was wrong with it in `details`, because that is the
 * signal an operator needs about extraction quality.
 *
 * Anything else is left to `onError` — a bug here should read as a 500, not be
 * blamed on the provider.
 */
const providerFailure = (error: unknown): ApiError | undefined => {
  if (error instanceof InvalidEnvelopeError) {
    return apiError("provider_failed", error.message, error.details);
  }

  if (error instanceof ProviderUnavailableError) {
    return apiError("provider_failed", error.message);
  }

  return undefined;
};

/**
 * Builds the API service as a fetch handler, so tests can inject requests
 * in-process without binding a port. `src/main.ts` is the only place that
 * attaches it to a real socket.
 *
 * Failures answer with the shared error body from `core`, so the client parses
 * them as strictly as it parses successes. Endpoints arrive with the ticket
 * that needs them: Corrections and `?raw=true` with ticket 06.
 */
export const createApp = ({
  provider = createFixtureExtractionProvider(),
  retry = DEFAULT_RETRY_POLICY,
}: AppOptions = {}) => {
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

    // An Extraction the pipeline actually produced is a success even when it
    // carries quarantined items (spec, "API"); only a provider that failed
    // every attempt is a 502.
    try {
      const extraction = await runExtraction({ disclosure, provider, retry });

      return c.json(saveExtraction(extraction), 201);
    } catch (error: unknown) {
      const failure = providerFailure(error);

      if (failure === undefined) {
        throw error;
      }

      return c.json(failure, 502);
    }
  });

  app.get("/extractions/:id", (c) => {
    const id = c.req.param("id");
    const extraction = findExtraction(id);

    return extraction === undefined
      ? c.json(apiError("not_found", `No Extraction with id '${id}'`), 404)
      : c.json(extraction);
  });

  app.get("/policies", (c) => c.json({ policies: riskPolicies }));

  // Evaluation is a GET: a pure function of an Extraction's Measures and a
  // policy (spec, "API"). It writes nothing, so asking twice gives the same
  // answer. The policy is named explicitly rather than defaulted — a verdict
  // that does not say which thresholds produced it is worth nothing to an
  // underwriter, and that starts with the caller saying which it asked for.
  app.get("/extractions/:id/findings", (c) => {
    const id = c.req.param("id");
    const extraction = findExtraction(id);

    if (extraction === undefined) {
      return c.json(apiError("not_found", `No Extraction with id '${id}'`), 404);
    }

    const name = c.req.query("policy");

    if (name === undefined || name === "") {
      return c.json(
        apiError("invalid_request", "A Risk Policy must be named", [
          "policy: required query parameter",
        ]),
        400,
      );
    }

    const policy = findRiskPolicy(name);

    if (policy === undefined) {
      return c.json(apiError("not_found", `No Risk Policy named '${name}'`), 404);
    }

    // Ticket 06 evaluates the view the Correction log reduces to in place of
    // `extraction.measures`; the call itself does not change.
    return c.json({ findings: evaluate(policy, extraction.measures) });
  });

  app.notFound((c) => c.json(apiError("not_found", `No route for ${c.req.path}`), 404));

  app.onError((error, c) => {
    console.error(error);

    return c.json(apiError("internal_error", "The request could not be completed"), 500);
  });

  return app;
};

export type App = ReturnType<typeof createApp>;
