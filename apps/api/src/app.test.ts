import {
  ApiErrorSchema,
  DisclosureSchema,
  ExtractionSchema,
  FindingSchema,
  RiskPolicySchema,
  createFixtureExtractionProvider,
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
    provider: createFixtureExtractionProvider({ seed: 1, latencyMs: { min: 0, max: 0 } }),
  });

const CLEAN_FIXTURE = "disc-clean-debt-schedule";
const UNVERIFIED_FIXTURE = "disc-quote-absent-from-source";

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

    expect(disclosures.map((disclosure) => disclosure.id)).toContain(CLEAN_FIXTURE);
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

    expect(disclosure.origin).toBe("pasted");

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
    await expect(postJson("/disclosures", "just a string")).resolves.toHaveProperty("status", 400);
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
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe("invalid_request");
  });
});

describe("GET /disclosures/:id", () => {
  it("answers 404 for a Disclosure that does not exist", async () => {
    const response = await app().request("/disclosures/disc-nope");

    expect(response.status).toBe(404);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe("not_found");
  });
});

describe("POST /disclosures/:id/extractions", () => {
  it("extracts the Measures the clean footnote states, each citing its source", async () => {
    const response = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});

    expect(response.status).toBe(201);

    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.disclosureId).toBe(CLEAN_FIXTURE);
    expect(extraction.measures.map((measure) => measure.kind)).toEqual([
      "total-debt",
      "ebitda",
      "interest-expense",
    ]);
    expect(extraction.measures.map((measure) => measure.value.amount)).toEqual([420, 96.4, 31.5]);

    for (const measure of extraction.measures) {
      expect(measure.provenance.source).toBe("disclosure");

      if (measure.provenance.source === "disclosure") {
        expect(measure.provenance.evidence.quote.length).toBeGreaterThan(0);
      }
    }
  });

  it("mints an id for every Measure, distinct within the Extraction", async () => {
    const response = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
    const extraction = ExtractionSchema.parse(await response.json());
    const ids = extraction.measures.map((measure) => measure.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id.startsWith(extraction.id)).toBe(true);
    }
  });

  it("extracts from pasted text, citing the span it was drawn from", async () => {
    const text = "For FY2023 adjusted EBITDA was $80.0 million on total debt of $360.0 million.";
    const created = await postJson("/disclosures", { text });
    const disclosure = DisclosureSchema.parse(await created.json());

    const response = await postJson(`/disclosures/${disclosure.id}/extractions`, {});
    const extraction = ExtractionSchema.parse(await response.json());

    expect(extraction.measures.map((measure) => measure.kind).sort()).toEqual([
      "ebitda",
      "total-debt",
    ]);

    for (const measure of extraction.measures) {
      expect(measure.period).toBe("FY2023");

      if (measure.provenance.source === "disclosure") {
        const { quote, startOffset, endOffset } = measure.provenance.evidence;

        expect(text.slice(startOffset, endOffset)).toBe(quote);
      }
    }
  });

  it("marks Evidence the Disclosure supports as verified", async () => {
    const response = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
    const extraction = ExtractionSchema.parse(await response.json());

    for (const measure of extraction.measures) {
      if (measure.provenance.source === "disclosure") {
        expect(measure.provenance.evidence.verification).toEqual({ verified: true });
      }
    }
  });

  it("keeps a Measure whose Evidence cannot be confirmed, marked unverified", async () => {
    const response = await postJson(`/disclosures/${UNVERIFIED_FIXTURE}/extractions`, {});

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
      measure.provenance.source === "disclosure"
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
    const response = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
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
    const response = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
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

    const response = await postJson(`/disclosures/${disclosure.id}/extractions`, {});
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
    const created = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
    const extraction = ExtractionSchema.parse(await created.json());

    const response = await app().request(`/extractions/${extraction.id}`);

    expect(response.status).toBe(200);
    expect(ExtractionSchema.parse(await response.json())).toEqual(extraction);
  });

  it("answers 404 for an Extraction that does not exist", async () => {
    const response = await app().request("/extractions/ext-999999");

    expect(response.status).toBe(404);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe("not_found");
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
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe("not_found");
  });
});

describe("GET /policies", () => {
  it("lists the Risk Policy that ships", async () => {
    const response = await app().request("/policies");

    expect(response.status).toBe(200);

    const policies = RiskPolicySchema.array().parse(
      (await response.json() as { policies: unknown }).policies,
    );

    expect(policies.map((policy) => policy.name)).toEqual(["veritas-standard-v1"]);
    expect(policies[0]?.thresholds.map((threshold) => threshold.ruleId)).toEqual([
      "leverage",
      "interest-coverage",
    ]);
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
    const created = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
    const extraction = ExtractionSchema.parse(await created.json());

    const { status, body } = await findingsFor(extraction.id);

    expect(status).toBe(200);

    const findings = FindingSchema.array().parse(body.findings);

    // 420.0 / 96.4 = 4.36x against a 4.50x maximum; 96.4 / 31.5 = 3.06x
    // against a 2.50x minimum. Both inside the policy.
    expect(
      findings.map((finding) => [finding.ruleId, finding.verdict, finding.period]),
    ).toEqual([
      ["leverage", "compliant", "FY2024"],
      ["interest-coverage", "compliant", "FY2024"],
    ]);

    for (const finding of findings) {
      expect(finding.policy).toEqual({ name: "veritas-standard-v1", version: "1.0.0" });
      expect(finding.threshold.ruleId).toBe(finding.ruleId);
    }
  });

  it("is a read: asking twice gives the same answer and stores nothing", async () => {
    const created = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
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
    const created = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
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
    const created = await postJson(`/disclosures/${CLEAN_FIXTURE}/extractions`, {});
    const extraction = ExtractionSchema.parse(await created.json());

    const response = await app().request(`/extractions/${extraction.id}/findings`);

    expect(response.status).toBe(400);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe("invalid_request");
  });
});
