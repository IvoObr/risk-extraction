import type {
  ApiError,
  Correction,
  Extraction,
  ExtractionProvider,
  RetryPolicy,
} from "@workbench/core";
import {
  CorrectionRequestSchema,
  CreateDisclosureSchema,
  DEFAULT_RETRY_POLICY,
  InvalidEnvelopeError,
  ProviderUnavailableError,
  apiError,
  createDisclosure,
  createFixtureExtractionProvider,
  evaluate,
  findRiskPolicy,
  mintId,
  reduceCorrections,
  riskPolicies,
  runExtraction,
  validationDetails,
} from "@workbench/core";
import type { Context } from "hono";
import { Hono } from "hono";

import {
  appendCorrection,
  findDisclosure,
  findExtraction,
  listCorrections,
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
 * The view of an Extraction an underwriter reads and the rules are evaluated
 * against: the immutable base with its Correction log reduced over the top
 * (ADR 0001). Derived on every read rather than stored, so the base and the log
 * are the only state and the two can never disagree.
 */
const viewOf = (extraction: Extraction): Extraction =>
  reduceCorrections(extraction, listCorrections(extraction.id));

/**
 * Three routes hang off an Extraction id, and all three answer the same way
 * when it names nothing. One place to say so, so the code and the status cannot
 * drift apart between them.
 */
const noSuchExtraction = (c: Context, id: string) =>
  c.json(apiError("not_found", `No Extraction with id '${id}'`), 404);

/**
 * Builds the API service as a fetch handler, so tests can inject requests
 * in-process without binding a port. `src/main.ts` is the only place that
 * attaches it to a real socket.
 *
 * Failures answer with the shared error body from `core`, so the client parses
 * them as strictly as it parses successes.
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

    return c.json(
      saveDisclosure(createDisclosure(parsed.data, new Date())),
      201,
    );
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
      return c.json(
        apiError("not_found", `No Disclosure with id '${id}'`),
        404,
      );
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

  // The reduced view by default, the model's original output under
  // `?raw=true`. Both are served from the same stored Extraction: the base is
  // never written over, so what the provider produced stays retrievable however
  // many Corrections have been recorded against it (ADR 0001).
  app.get("/extractions/:id", (c) => {
    const id = c.req.param("id");
    const extraction = findExtraction(id);

    if (extraction === undefined) {
      return noSuchExtraction(c, id);
    }

    return c.json(
      c.req.query("raw") === "true" ? extraction : viewOf(extraction),
    );
  });

  /**
   * Records one underwriter judgement against an Extraction. A POST because it
   * creates state, and 201 with the Correction as recorded — its id and the
   * time it was recorded are the service's to mint, not the caller's.
   *
   * The log is only ever appended to: a Correction that turns out to be wrong
   * is answered by recording another, never by editing or dropping this one.
   */
  app.post("/extractions/:id/corrections", async (c) => {
    const id = c.req.param("id");
    const extraction = findExtraction(id);

    if (extraction === undefined) {
      return noSuchExtraction(c, id);
    }

    const body: unknown = await c.req.json().catch(() => undefined);
    const parsed = CorrectionRequestSchema.safeParse(body);

    if (!parsed.success) {
      return c.json(
        apiError("invalid_request", "Correction body failed validation", [
          ...validationDetails(parsed.error),
        ]),
        400,
      );
    }

    // A `supply` names a kind and a period rather than an item, so there is no
    // item for it to miss: the Measure it describes is one the Extraction does
    // not have, which is the whole point of it. A `replace` targets an id
    // minted at extraction time, so it can name an item that does not exist —
    // and that is checked here, before anything is appended, because the log is
    // append-only and a Correction recorded against nothing could never be
    // taken back out of it.
    //
    // The target is checked against the view rather than the base: a Measure an
    // earlier `supply` created is on screen with an id of its own, and
    // correcting one is the same judgement as correcting an extracted figure.
    const request = parsed.data;

    if (
      request.kind === "replace" &&
      !viewOf(extraction).measures.some((measure) => measure.id === request.targetId)
    ) {
      // 422 rather than 400: the body is well formed and says exactly what it
      // means, and rather than 404, because the Extraction in the path is real.
      // What cannot be processed is the judgement it carries.
      return c.json(
        apiError(
          "unprocessable_item",
          `Extraction '${id}' holds no item with id '${request.targetId}'`,
        ),
        422,
      );
    }

    const correction: Correction = {
      id: mintId("corr"),
      extractionId: id,
      recordedAt: new Date().toISOString(),
      ...request,
    };

    return c.json(appendCorrection(correction), 201);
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
      return noSuchExtraction(c, id);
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
      return c.json(
        apiError("not_found", `No Risk Policy named '${name}'`),
        404,
      );
    }

    // The reduced view, not the base: a Measure an underwriter supplied is part
    // of what the rules are evaluated against, which is how a Correction
    // resolves an indeterminate Finding (ADR 0003).
    return c.json({ findings: evaluate(policy, viewOf(extraction).measures) });
  });

  app.notFound((c) =>
    c.json(apiError("not_found", `No route for ${c.req.path}`), 404),
  );

  app.onError((error, c) => {
    console.error(error);

    return c.json(
      apiError("internal_error", "The request could not be completed"),
      500,
    );
  });

  return app;
};

export type App = ReturnType<typeof createApp>;
