import type { ExtractionProvider, ExtractionRequest } from "@workbench/core";
import {
  ApiErrorSchema,
  CorrectionSchema,
  DisclosureSchema,
  ExtractionSchema,
  FindingSchema,
  RiskPolicySchema,
  createFixtureExtractionProvider,
  restsOnSuppliedMeasure,
} from "@workbench/core";
import { describe, expect, it } from "vitest";

import { createApp } from "./app.js";

// The API seam: requests are injected in-process, no port is bound and nothing
// reaches the network. Responses are parsed against the shared schemas, so a
// response the client could not read fails here.
const app = () =>
  createApp({
    // Seeded, with the latency turned off: the dev configuration's injected
    // delay is what the loading state is for, not what the suite waits on.
    provider: createFixtureExtractionProvider({
      seed: 1,
      latencyMs: { min: 0, max: 0 },
    }),
  });

const CLEAN_FIXTURE = "disc-clean-debt-schedule";
const UNVERIFIED_FIXTURE = "disc-quote-absent-from-source";
const MALFORMED_FIXTURE = "disc-malformed-envelope";
const NO_EBITDA_FIXTURE = "disc-ebitda-never-stated";

const postJson = (path: string, body: unknown) =>
  app().request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("GET /disclosures", () => {
  it("lists the seeded corpus", async () => {
    const response = await app().request("/disclosures");
    const body = await response.json();

    expect(response.status).toBe(200);

    const disclosures = DisclosureSchema.array().parse(
      (body as { disclosures: unknown }).disclosures,
    );

    expect(disclosures.map((disclosure) => disclosure.id)).toContain(
      CLEAN_FIXTURE,
    );
  });
});

describe("POST /disclosures", () => {
  it("creates a Disclosure from pasted text and serves it back by id", async () => {
    const created = await postJson("/disclosures", {
      title: "Pasted footnote",
      text: "In FY2024 the Company had total debt of $500.0 million.",
    });

    expect(created.status).toBe(201);

    const disclosure = DisclosureSchema.parse(await created.json());

    expect(disclosure.arrivedAs).toBe("pasted");

    const fetched = await app().request(`/disclosures/${disclosure.id}`);

    expect(fetched.status).toBe(200);
    await expect(fetched.json()).resolves.toEqual(disclosure);
  });

  it("rejects a body failing schema validation with 400, naming what failed", async () => {
    const response = await postJson("/disclosures", { text: "" });

    expect(response.status).toBe(400);

    const body = ApiErrorSchema.parse(await response.json());

    expect(body.error.code).toBe("invalid_request");
    expect(body.error.details?.join(" ")).toMatch(/text/u);
  });

  it("rejects a body that is not an object, and one carrying unknown fields", async () => {
    await expect(
      postJson("/disclosures", "just a string"),
    ).resolves.toHaveProperty("status", 400);
    await expect(
      postJson("/disclosures", { text: "ok", mood: "hopeful" }),
    ).resolves.toHaveProperty("status", 400);
  });

  it("rejects a body that is not JSON at all with 400, not 500", async () => {
    const response = await app().request("/disclosures", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{ not json",
    });

    expect(response.status).toBe(400);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "invalid_request",
    );
  });
});

describe("GET /disclosures/:id", () => {
  it("answers 404 for a Disclosure that does not exist", async () => {
    const response = await app().request("/disclosures/disc-nope");

    expect(response.status).toBe(404);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "not_found",
    );
  });
});

describe("POST /disclosures/:id/extractions", () => {
  it("extracts the Measures the clean footnote states, each citing its source", async () => {
    const response = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );

    expect(response.status).toBe(201);

    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.disclosureId).toBe(CLEAN_FIXTURE);
    expect(extraction.measures.map((measure) => measure.kind)).toEqual([
      "total-debt",
      "ebitda",
      "interest-expense",
    ]);
    expect(extraction.measures.map((measure) => measure.value.amount)).toEqual([
      420, 96.4, 31.5,
    ]);

    for (const measure of extraction.measures) {
      expect(measure.provenance.drawnFrom).toBe("disclosure");

      if (measure.provenance.drawnFrom === "disclosure") {
        expect(measure.provenance.evidence.quote.length).toBeGreaterThan(0);
      }
    }
  });

  it("mints an id for every Measure, distinct within the Extraction", async () => {
    const response = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await response.json());
    const ids = extraction.measures.map((measure) => measure.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id.startsWith(extraction.id)).toBe(true);
    }
  });

  it("extracts from pasted text, citing the span it was drawn from", async () => {
    const text =
      "For FY2023 adjusted EBITDA was $80.0 million on total debt of $360.0 million.";
    const created = await postJson("/disclosures", { text });
    const disclosure = DisclosureSchema.parse(await created.json());

    const response = await postJson(
      `/disclosures/${disclosure.id}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.measures.map((measure) => measure.kind).sort()).toEqual([
      "ebitda",
      "total-debt",
    ]);

    for (const measure of extraction.measures) {
      expect(measure.period).toBe("FY2023");

      if (measure.provenance.drawnFrom === "disclosure") {
        const { quote, startOffset, endOffset } = measure.provenance.evidence;

        expect(text.slice(startOffset, endOffset)).toBe(quote);
      }
    }
  });

  it("does not normalise a figure stated in billions: it is quarantined, never converted", async () => {
    // Unit normalisation is cut from scope (spec, "Cut from scope"), and the
    // fixture corpus section is explicit that numbers appear in one canonical
    // form. The failure this pins is a silent one: $1.2 billion arriving in the
    // view as 1,200 would be a figure no passage states.
    const text = "For FY2023 total debt of $1.2 billion was outstanding.";
    const created = await postJson("/disclosures", { text });
    const disclosure = DisclosureSchema.parse(await created.json());

    const response = await postJson(
      `/disclosures/${disclosure.id}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.measures).toEqual([]);
    expect(extraction.quarantined).toHaveLength(1);
    expect(extraction.quarantined[0]?.itemKind).toBe("measure");
    expect(
      extraction.measures.map((measure) => measure.value.amount),
    ).not.toContain(1_200);
  });

  it("marks Evidence the Disclosure supports as verified", async () => {
    const response = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await response.json());

    for (const measure of extraction.measures) {
      if (measure.provenance.drawnFrom === "disclosure") {
        expect(measure.provenance.evidence.verification).toEqual({
          verified: true,
        });
      }
    }
  });

  it("keeps a Measure whose Evidence cannot be confirmed, marked unverified", async () => {
    const response = await postJson(
      `/disclosures/${UNVERIFIED_FIXTURE}/extractions`,
      {},
    );

    expect(response.status).toBe(201);

    const extraction = ExtractionSchema.parse(await response.json());

    // The item is kept, not dropped: all three Measures the envelope states are
    // here, and only the citations that fail are marked unverified.
    expect(extraction.measures.map((measure) => measure.kind)).toEqual([
      "total-debt",
      "ebitda",
      "interest-expense",
    ]);

    const verification = extraction.measures.map((measure) =>
      measure.provenance.drawnFrom === "disclosure"
        ? measure.provenance.evidence.verification
        : undefined,
    );

    expect(verification).toEqual([
      { verified: true },
      { verified: false, reason: "quote-not-at-offsets" },
      { verified: false, reason: "offsets-outside-disclosure" },
    ]);
  });

  it("extracts the Covenants the clean footnote states, each citing its source", async () => {
    const disclosure = DisclosureSchema.parse(
      await (await app().request(`/disclosures/${CLEAN_FIXTURE}`)).json(),
    );
    const response = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await response.json());

    expect(
      extraction.covenants.map((covenant) => [
        covenant.subject,
        covenant.comparator,
        covenant.threshold,
        covenant.testedEvery,
      ]),
    ).toEqual([
      ["net-leverage-ratio", "at-most", 4.5, "quarterly"],
      ["interest-coverage-ratio", "at-least", 2.5, "quarterly"],
    ]);

    // Each Covenant is traceable to the passage it was drawn from, the way a
    // Measure is: the quote is what the Disclosure says at those offsets.
    for (const covenant of extraction.covenants) {
      const { quote, startOffset, endOffset } = covenant.evidence;

      expect(disclosure.text.slice(startOffset, endOffset)).toBe(quote);
    }
  });

  it("mints an id for every Covenant, distinct from the Measures' within the Extraction", async () => {
    const response = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await response.json());
    const ids = [
      ...extraction.measures.map((measure) => measure.id),
      ...extraction.covenants.map((covenant) => covenant.id),
    ];

    expect(extraction.covenants.length).toBe(2);
    expect(new Set(ids).size).toBe(ids.length);
    for (const covenant of extraction.covenants) {
      expect(covenant.id.startsWith(`${extraction.id}-c`)).toBe(true);
    }
  });

  it("answers an Extraction with no Covenants when the provider states none", async () => {
    const created = await postJson("/disclosures", {
      text: "For FY2023 adjusted EBITDA was $80.0 million.",
    });
    const disclosure = DisclosureSchema.parse(await created.json());

    const response = await postJson(
      `/disclosures/${disclosure.id}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.covenants).toEqual([]);
  });

  it("answers 404 for a Disclosure that does not exist", async () => {
    const response = await postJson("/disclosures/disc-nope/extractions", {});

    expect(response.status).toBe(404);
  });
});

describe("GET /extractions/:id", () => {
  it("serves back the Extraction that was produced", async () => {
    const created = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await created.json());

    const response = await app().request(`/extractions/${extraction.id}`);

    expect(response.status).toBe(200);
    expect(ExtractionSchema.parse(await response.json())).toEqual(extraction);
  });

  it("answers 404 for an Extraction that does not exist", async () => {
    const response = await app().request("/extractions/ext-999999");

    expect(response.status).toBe(404);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "not_found",
    );
  });
});

describe("the service itself", () => {
  it("reports itself healthy", async () => {
    const response = await app().request("/health");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });

  it("answers an unknown path with the shared error body", async () => {
    const response = await app().request("/nothing-here");

    expect(response.status).toBe(404);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "not_found",
    );
  });
});

describe("GET /policies", () => {
  it("lists the Risk Policy that ships", async () => {
    const response = await app().request("/policies");

    expect(response.status).toBe(200);

    const policies = RiskPolicySchema.array().parse(
      ((await response.json()) as { policies: unknown }).policies,
    );

    expect(policies.map((policy) => policy.name)).toEqual([
      "veritas-standard-v1",
    ]);
    expect(
      policies[0]?.thresholds.map((threshold) => threshold.ruleId),
    ).toEqual(["leverage", "interest-coverage"]);
  });
});

describe("GET /extractions/:id/findings", () => {
  const findingsFor = async (extractionId: string) => {
    const response = await app().request(
      `/extractions/${extractionId}/findings?policy=veritas-standard-v1`,
    );

    return {
      status: response.status,
      body: (await response.json()) as { findings?: unknown },
    };
  };

  it("evaluates the clean fixture against the named policy", async () => {
    const created = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await created.json());

    const { status, body } = await findingsFor(extraction.id);

    expect(status).toBe(200);

    const findings = FindingSchema.array().parse(body.findings);

    // 420.0 / 96.4 = 4.36x against a 4.50x maximum; 96.4 / 31.5 = 3.06x
    // against a 2.50x minimum. Both inside the policy.
    expect(
      findings.map((finding) => [
        finding.ruleId,
        finding.verdict,
        finding.period,
      ]),
    ).toEqual([
      ["leverage", "compliant", "FY2024"],
      ["interest-coverage", "compliant", "FY2024"],
    ]);

    for (const finding of findings) {
      expect(finding.policy).toEqual({
        name: "veritas-standard-v1",
        version: "1.0.0",
      });
      expect(finding.threshold.ruleId).toBe(finding.ruleId);
    }
  });

  it("is a read: asking twice gives the same answer and stores nothing", async () => {
    const created = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await created.json());

    const first = await findingsFor(extraction.id);
    const second = await findingsFor(extraction.id);

    expect(second).toEqual(first);

    // The Extraction the Findings were read from is unchanged by having been
    // evaluated: Extractions are immutable (ADR 0001) and evaluation is a GET.
    const after = await app().request(`/extractions/${extraction.id}`);

    expect(ExtractionSchema.parse(await after.json())).toEqual(extraction);
  });

  it("answers 404 for an Extraction that does not exist", async () => {
    const { status, body } = await findingsFor("ext-999999");

    expect(status).toBe(404);
    expect(ApiErrorSchema.parse(body).error.code).toBe("not_found");
  });

  it("answers 404 for a Risk Policy it does not ship", async () => {
    const created = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await created.json());

    const response = await app().request(
      `/extractions/${extraction.id}/findings?policy=house-conservative`,
    );

    expect(response.status).toBe(404);

    const error = ApiErrorSchema.parse(await response.json()).error;

    expect(error.code).toBe("not_found");
    expect(error.message).toContain("house-conservative");
  });

  it("answers 400 when no policy is named, rather than choosing one", async () => {
    const created = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );
    const extraction = ExtractionSchema.parse(await created.json());

    const response = await app().request(
      `/extractions/${extraction.id}/findings`,
    );

    expect(response.status).toBe(400);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "invalid_request",
    );
  });
});

// ---------------------------------------------------------------------------
// Ticket 08: the failure paths. Exercised here rather than in a suite of their
// own against the pipeline (spec, "Cut from scope") — the mock's failure
// injection is configurable from outside, so the endpoints that drive the
// pipeline are the highest seam that can answer these questions.
// ---------------------------------------------------------------------------

describe("a provider that fails every attempt", () => {
  it("answers 502 carrying the shared error body", async () => {
    const failing = createApp({
      provider: createFixtureExtractionProvider({
        seed: 1,
        latencyMs: { min: 0, max: 0 },
        failures: { unavailableFor: ["*"] },
      }),
      retry: { attempts: 3, delayMs: 0 },
    });

    const response = await failing.request(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      },
    );

    expect(response.status).toBe(502);

    const body = ApiErrorSchema.parse(await response.json());

    expect(body.error.code).toBe("provider_failed");
    expect(body.error.message).toContain("unavailable");
  });
});

/**
 * Counts what the boundary asked the provider for. Wrapping the mock rather
 * than replacing it keeps the failure injection the mock's own.
 */
const countingProvider = (inner: ExtractionProvider) => {
  const attempts: number[] = [];

  return {
    attempts,
    provider: {
      name: inner.name,
      extract: async (request: ExtractionRequest) => {
        attempts.push(request.attempt);

        return inner.extract(request);
      },
    } satisfies ExtractionProvider,
  };
};

describe("the retry policy", () => {
  it("makes three attempts at one fixed delay, with no backoff and no jitter", async () => {
    const counted = countingProvider(
      createFixtureExtractionProvider({
        seed: 1,
        latencyMs: { min: 0, max: 0 },
        failures: { unavailableFor: ["*"] },
      }),
    );
    // The delays are recorded rather than slept: the assertion is that they are
    // two identical waits, which is what "fixed delay, no backoff, no jitter"
    // means, and a timed assertion could not tell those apart.
    const delays: number[] = [];

    const response = await createApp({
      provider: counted.provider,
      retry: {
        attempts: 3,
        delayMs: 200,
        wait: async (ms) => {
          delays.push(ms);
        },
      },
    }).request(`/disclosures/${CLEAN_FIXTURE}/extractions`, { method: "POST" });

    expect(response.status).toBe(502);
    expect(counted.attempts).toEqual([1, 2, 3]);
    expect(delays).toEqual([200, 200]);
  });
});

describe("a structurally invalid envelope", () => {
  it("is retried to the attempt limit and then fails with 502, naming what was wrong", async () => {
    const counted = countingProvider(
      createFixtureExtractionProvider({
        seed: 1,
        latencyMs: { min: 0, max: 0 },
      }),
    );

    const response = await createApp({
      provider: counted.provider,
      retry: { attempts: 3, delayMs: 0 },
    }).request(`/disclosures/${MALFORMED_FIXTURE}/extractions`, {
      method: "POST",
    });

    expect(response.status).toBe(502);
    expect(counted.attempts).toEqual([1, 2, 3]);

    const body = ApiErrorSchema.parse(await response.json());

    expect(body.error.code).toBe("provider_failed");
    expect(body.error.message).toContain("invalid envelope");
    expect(body.error.details?.join("; ")).toContain("measures");
  });
});

describe("failure injection", () => {
  it("summons a malformed envelope for a Disclosure that otherwise extracts cleanly", async () => {
    // What a walkthrough does: point the mock at the fixture that works and
    // make it fail, with no code change and nothing left to chance.
    const response = await createApp({
      provider: createFixtureExtractionProvider({
        seed: 1,
        latencyMs: { min: 0, max: 0 },
        failures: { malformedEnvelopeFor: ["*"] },
      }),
      retry: { attempts: 3, delayMs: 0 },
    }).request(`/disclosures/${CLEAN_FIXTURE}/extractions`, { method: "POST" });

    expect(response.status).toBe(502);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "provider_failed",
    );
  });

  it("leaves a Disclosure the configuration does not name extracting normally", async () => {
    const response = await createApp({
      provider: createFixtureExtractionProvider({
        seed: 1,
        latencyMs: { min: 0, max: 0 },
        failures: { unavailableFor: ["disc-some-other-disclosure"] },
      }),
      retry: { attempts: 3, delayMs: 0 },
    }).request(`/disclosures/${CLEAN_FIXTURE}/extractions`, { method: "POST" });

    expect(response.status).toBe(201);
  });
});

/**
 * A provider answering with a structurally valid envelope whose second item is
 * not a Measure: the figure is a string and the Evidence is missing. No fixture
 * carries this — the corpus is four Disclosures and the mock's paste scan
 * states nothing it cannot cite — so the case is injected as a provider, which
 * is what the interface is for.
 */
const oneBadItemProvider: ExtractionProvider = {
  name: "one-bad-item",
  extract: () =>
    Promise.resolve({
      schemaVersion: 1,
      measures: [
        {
          kind: "total-debt",
          period: "FY2024",
          value: { amount: 420, unit: "usd-millions" },
          evidence: {
            quote: "total debt of $420.0 million",
            startOffset: 70,
            endOffset: 98,
          },
        },
        { kind: "ebitda", period: "FY2024", value: { amount: "96.4 million" } },
        {
          kind: "interest-expense",
          period: "FY2024",
          value: { amount: 31.5, unit: "usd-millions" },
          evidence: {
            quote: "interest expense for the same period was $31.5 million",
            startOffset: 289,
            endOffset: 342,
          },
        },
      ],
    }),
};

describe("an envelope carrying one invalid item", () => {
  it("is a success: the rest is intact and the bad item is quarantined with its reason", async () => {
    const counted = countingProvider(oneBadItemProvider);

    const response = await createApp({
      provider: counted.provider,
      retry: { attempts: 3, delayMs: 0 },
    }).request(`/disclosures/${CLEAN_FIXTURE}/extractions`, { method: "POST" });

    // An Extraction the pipeline produced is a success, not an error, however
    // much of it was quarantined.
    expect(response.status).toBe(201);

    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.measures.map((measure) => measure.kind)).toEqual([
      "total-debt",
      "interest-expense",
    ]);

    expect(extraction.quarantined).toHaveLength(1);
    expect(extraction.quarantined[0]?.itemKind).toBe("measure");
    expect(extraction.quarantined[0]?.reason).toContain("value");

    // An item rejection is not transient and must never cost an attempt.
    expect(counted.attempts).toEqual([1]);
  });

  it("keeps the surviving ids keyed on the envelope position, so they do not shift", async () => {
    const response = await createApp({
      provider: oneBadItemProvider,
      retry: { attempts: 3, delayMs: 0 },
    }).request(`/disclosures/${CLEAN_FIXTURE}/extractions`, { method: "POST" });

    const extraction = ExtractionSchema.parse(await response.json());

    // Positions 1 and 3 survive; the quarantined item holds the id position 2
    // would have had, so a Correction cannot be aimed at it by accident.
    expect(extraction.measures.map((measure) => measure.id)).toEqual([
      `${extraction.id}-m1`,
      `${extraction.id}-m3`,
    ]);
    expect(extraction.quarantined[0]?.id).toBe(`${extraction.id}-m2`);
  });

  it("serves the quarantined items back with the stored Extraction", async () => {
    const app = createApp({
      provider: oneBadItemProvider,
      retry: { attempts: 3, delayMs: 0 },
    });
    const created = ExtractionSchema.parse(
      await (
        await app.request(`/disclosures/${CLEAN_FIXTURE}/extractions`, {
          method: "POST",
        })
      ).json(),
    );

    const fetched = await app.request(`/extractions/${created.id}`);

    expect(ExtractionSchema.parse(await fetched.json()).quarantined).toEqual(
      created.quarantined,
    );
  });
});

describe("the mock's seed", () => {
  /**
   * Runs one extraction over the malformed fixture and reports the latencies
   * the mock injected. The delays are recorded rather than slept, so the run
   * uses the dev latency range without the suite waiting on it.
   *
   * The malformed fixture is used because it exhausts the retries, which is the
   * longest run the mock has: three attempts, three latency draws.
   */
  const latenciesUnder = async (seed: number): Promise<number[]> => {
    const latencies: number[] = [];
    const app = createApp({
      provider: createFixtureExtractionProvider({
        seed,
        latencyMs: { min: 450, max: 1_200 },
        wait: async (ms) => {
          latencies.push(ms);
        },
      }),
      retry: { attempts: 3, delayMs: 0 },
    });

    const response = await app.request(
      `/disclosures/${MALFORMED_FIXTURE}/extractions`,
      {
        method: "POST",
      },
    );

    expect(response.status).toBe(502);

    return latencies;
  };

  it("reproduces the same run: the same seed injects the same latencies in the same order", async () => {
    const first = await latenciesUnder(4);

    expect(first).toHaveLength(3);
    expect(await latenciesUnder(4)).toEqual(first);
  });

  it("gives a different run under a different seed", async () => {
    expect(await latenciesUnder(4)).not.toEqual(await latenciesUnder(5));
  });
});

describe("an envelope carrying one invalid Covenant", () => {
  it("quarantines it in the same list as a rejected Measure, keyed on its own index", async () => {
    const counted = countingProvider({
      name: "one-bad-covenant",
      extract: () =>
        Promise.resolve({
          schemaVersion: 1,
          measures: [],
          covenants: [
            {
              subject: "net-leverage-ratio",
              comparator: "at-most",
              threshold: "4.50x",
              testedEvery: "quarterly",
              evidence: {
                quote: "a net leverage ratio of not more than 4.50x",
                startOffset: 0,
                endOffset: 42,
              },
            },
          ],
        }),
    });

    const response = await createApp({
      provider: counted.provider,
      retry: { attempts: 3, delayMs: 0 },
    }).request(`/disclosures/${CLEAN_FIXTURE}/extractions`, { method: "POST" });

    expect(response.status).toBe(201);

    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.covenants).toEqual([]);
    expect(extraction.quarantined).toEqual([
      {
        id: `${extraction.id}-c1`,
        itemKind: "covenant",
        reason: "threshold: Invalid input: expected number, received string",
      },
    ]);
    expect(counted.attempts).toEqual([1]);
  });
});

/**
 * The journey ticket 06 exists for, through the API seam: a disclosure that
 * cannot support a verdict, the prompt that names what is missing, the
 * Correction that answers it, and the verdict that results — with the base
 * Extraction still retrievable as the provider produced it.
 */
describe("an indeterminate Finding resolved by supplying a Measure", () => {
  const extractNoEbitda = async () => {
    const created = await postJson(
      `/disclosures/${NO_EBITDA_FIXTURE}/extractions`,
      {},
    );

    return ExtractionSchema.parse(await created.json());
  };

  const findingsFor = async (extractionId: string) =>
    FindingSchema.array().parse(
      (
        (await (
          await app().request(
            `/extractions/${extractionId}/findings?policy=veritas-standard-v1`,
          )
        ).json()) as { findings: unknown }
      ).findings,
    );

  const supplyEbitda = (extractionId: string, amount: number) =>
    postJson(`/extractions/${extractionId}/corrections`, {
      kind: "supply",
      target: { kind: "ebitda", period: "FY2024" },
      value: { amount, unit: "usd-millions" },
      suppliedBy: "j.okafor",
    });

  it("evaluates to indeterminate, naming the Measure the disclosure never states", async () => {
    const extraction = await extractNoEbitda();
    const findings = await findingsFor(extraction.id);

    expect(findings.map((finding) => finding.verdict)).toEqual([
      "indeterminate",
      "indeterminate",
    ]);

    const leverage = findings.find((finding) => finding.ruleId === "leverage");

    expect(leverage).toMatchObject({
      verdict: "indeterminate",
      cause: {
        kind: "measures-absent",
        missing: [{ kind: "ebitda", period: "FY2024" }],
      },
    });
  });

  it("records a supply Correction and answers it as recorded", async () => {
    const extraction = await extractNoEbitda();
    const response = await supplyEbitda(extraction.id, 95);

    expect(response.status).toBe(201);

    const correction = CorrectionSchema.parse(await response.json());

    expect(correction).toMatchObject({
      kind: "supply",
      extractionId: extraction.id,
      target: { kind: "ebitda", period: "FY2024" },
      suppliedBy: "j.okafor",
    });
  });

  it("serves the supplied Measure in the view, with underwriter Provenance", async () => {
    const extraction = await extractNoEbitda();

    await supplyEbitda(extraction.id, 95);

    const view = ExtractionSchema.parse(
      await (await app().request(`/extractions/${extraction.id}`)).json(),
    );
    const ebitda = view.measures.find((measure) => measure.kind === "ebitda");

    expect(ebitda).toMatchObject({
      value: { amount: 95, unit: "usd-millions" },
      provenance: { drawnFrom: "underwriter", suppliedBy: "j.okafor" },
    });
  });

  it("keeps the model's original output retrievable under ?raw=true", async () => {
    const extraction = await extractNoEbitda();

    await supplyEbitda(extraction.id, 95);

    const raw = ExtractionSchema.parse(
      await (
        await app().request(`/extractions/${extraction.id}?raw=true`)
      ).json(),
    );

    // ADR 0001: the Extraction is not edited in place, so the pairing of what
    // the model claimed with what the underwriter decided survives.
    expect(raw).toEqual(extraction);
    expect(raw.measures.map((measure) => measure.kind)).toEqual([
      "total-debt",
      "interest-expense",
    ]);
  });

  it("re-evaluates to a real verdict that rests on the supplied Measure", async () => {
    const extraction = await extractNoEbitda();

    await supplyEbitda(extraction.id, 95);

    const findings = await findingsFor(extraction.id);
    const leverage = findings.find((finding) => finding.ruleId === "leverage");

    if (leverage === undefined) {
      throw new Error("No leverage Finding");
    }

    // 380.0 / 95.0 = 4.00x against a 4.50x maximum.
    expect(leverage).toMatchObject({ verdict: "compliant", ratio: 4 });
    expect(restsOnSuppliedMeasure(leverage)).toBe(true);
  });

  it("appends to the log rather than writing over it, the latest supply in force", async () => {
    const extraction = await extractNoEbitda();

    await supplyEbitda(extraction.id, 95);
    await supplyEbitda(extraction.id, 76);

    const findings = await findingsFor(extraction.id);

    // 380.0 / 76.0 = 5.00x: the second judgement is the one in force, and it
    // takes the borrower past the ceiling the first left them inside.
    expect(
      findings.find((finding) => finding.ruleId === "leverage"),
    ).toMatchObject({
      verdict: "in-breach",
      ratio: 5,
    });
  });

  it("answers 400 for a Correction body that fails validation", async () => {
    const extraction = await extractNoEbitda();
    const response = await postJson(
      `/extractions/${extraction.id}/corrections`,
      {
        kind: "supply",
        target: { kind: "ebitda", period: "FY2024" },
        value: { amount: 95, unit: "usd-billions" },
        suppliedBy: "j.okafor",
      },
    );

    expect(response.status).toBe(400);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "invalid_request",
    );
  });

  it("answers 404 for a Correction against an Extraction that does not exist", async () => {
    const response = await postJson("/extractions/ext-999999/corrections", {
      kind: "supply",
      target: { kind: "ebitda", period: "FY2024" },
      value: { amount: 95, unit: "usd-millions" },
      suppliedBy: "j.okafor",
    });

    expect(response.status).toBe(404);
  });
});

/**
 * The journey ticket 07 exists for, through the API seam: a figure the model
 * read and an underwriter disagrees with, overridden by id — with what the
 * model produced still retrievable as it produced it.
 */
describe("an extracted Measure corrected by an underwriter", () => {
  const extractClean = async () => {
    const created = await postJson(
      `/disclosures/${CLEAN_FIXTURE}/extractions`,
      {},
    );

    return ExtractionSchema.parse(await created.json());
  };

  const replace = (extractionId: string, targetId: string, amount: number) =>
    postJson(`/extractions/${extractionId}/corrections`, {
      kind: "replace",
      targetId,
      value: { amount, unit: "usd-millions" },
      correctedBy: "j.okafor",
    });

  const viewOf = async (extractionId: string) =>
    ExtractionSchema.parse(
      await (await app().request(`/extractions/${extractionId}`)).json(),
    );

  it("records the replace Correction and answers it as recorded", async () => {
    const extraction = await extractClean();
    const debt = extraction.measures[0];
    const response = await replace(extraction.id, debt?.id ?? "", 455);

    expect(response.status).toBe(201);
    expect(CorrectionSchema.parse(await response.json())).toMatchObject({
      kind: "replace",
      extractionId: extraction.id,
      targetId: debt?.id,
      value: { amount: 455, unit: "usd-millions" },
      correctedBy: "j.okafor",
    });
  });

  it("serves the corrected figure in the view, on an item that keeps its Evidence", async () => {
    const extraction = await extractClean();
    const debt = extraction.measures[0];

    await replace(extraction.id, debt?.id ?? "", 455);

    const corrected = (await viewOf(extraction.id)).measures.find(
      (measure) => measure.id === debt?.id,
    );

    expect(corrected?.value).toEqual({ amount: 455, unit: "usd-millions" });
    // ADR 0005: still drawn from the disclosure, carrying the passage the model
    // read it from. The underwriter disputed the figure, not the citation.
    expect(corrected?.provenance).toEqual(debt?.provenance);
  });

  it("keeps the model's original figure retrievable under ?raw=true", async () => {
    const extraction = await extractClean();
    const debt = extraction.measures[0];

    await replace(extraction.id, debt?.id ?? "", 455);

    const raw = ExtractionSchema.parse(
      await (
        await app().request(`/extractions/${extraction.id}?raw=true`)
      ).json(),
    );

    expect(raw).toEqual(extraction);
    expect(raw.measures[0]?.value).toEqual(debt?.value);
  });

  it("re-evaluates the rules against the corrected figure", async () => {
    const extraction = await extractClean();
    const debt = extraction.measures[0];

    // The clean fixture states 420.0 / 96.4, a compliant 4.36x. 460.0 over the
    // same EBITDA is 4.77x, past veritas-standard-v1's 4.50x ceiling.
    await replace(extraction.id, debt?.id ?? "", 460);

    const findings = FindingSchema.array().parse(
      (
        (await (
          await app().request(
            `/extractions/${extraction.id}/findings?policy=veritas-standard-v1`,
          )
        ).json()) as { findings: unknown }
      ).findings,
    );

    expect(
      findings.find((finding) => finding.ruleId === "leverage"),
    ).toMatchObject({
      verdict: "in-breach",
    });
  });

  it("appends rather than overwriting, the latest replace in force", async () => {
    const extraction = await extractClean();
    const debt = extraction.measures[0];

    await replace(extraction.id, debt?.id ?? "", 455);
    await replace(extraction.id, debt?.id ?? "", 441);

    expect((await viewOf(extraction.id)).measures[0]?.value).toEqual({
      amount: 441,
      unit: "usd-millions",
    });
  });

  it("answers 422 for a replace naming an item the Extraction does not hold", async () => {
    const extraction = await extractClean();
    const response = await replace(extraction.id, `${extraction.id}-m99`, 455);

    expect(response.status).toBe(422);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(
      "unprocessable_item",
    );
  });

  it("appends nothing when it rejects a replace, leaving the view as it was", async () => {
    const extraction = await extractClean();

    await replace(extraction.id, `${extraction.id}-m99`, 455);

    expect(await viewOf(extraction.id)).toEqual(extraction);
  });
});
