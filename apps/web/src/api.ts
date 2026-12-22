import type {
  Correction,
  Disclosure,
  Extraction,
  Finding,
  MeasureRef,
  MeasureValue,
} from "@workbench/core";
import {
  ApiErrorSchema,
  CorrectionSchema,
  DisclosureSchema,
  ExtractionSchema,
  FindingSchema,
} from "@workbench/core";
import { z } from "zod";

/**
 * The API client. Successes and failures are both parsed against the schemas
 * the service shares, so a response the screen could not have rendered fails
 * here with something to say rather than halfway through a render.
 *
 * Requests go to `/api/*`, which the dev server proxies to the service with the
 * prefix stripped.
 */
const BASE = "/api";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly details: readonly string[] = [],
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

const DisclosureListSchema = z.object({
  disclosures: z.array(DisclosureSchema),
});
const FindingListSchema = z.object({ findings: z.array(FindingSchema) });

const request = async <TParsed>(
  path: string,
  schema: z.ZodType<TParsed>,
  init?: RequestInit,
): Promise<TParsed> => {
  const response = await fetch(`${BASE}${path}`, init);
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const parsed = ApiErrorSchema.safeParse(body);

    throw parsed.success
      ? new ApiRequestError(
          parsed.data.error.message,
          parsed.data.error.details ?? [],
        )
      : new ApiRequestError(`The service answered ${String(response.status)}`);
  }

  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    throw new ApiRequestError(
      "The service answered with something this screen cannot read",
      parsed.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
    );
  }

  return parsed.data;
};

const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const fetchDisclosures = async (): Promise<readonly Disclosure[]> =>
  (await request("/disclosures", DisclosureListSchema)).disclosures;

export const createDisclosure = (text: string): Promise<Disclosure> =>
  request("/disclosures", DisclosureSchema, postJson({ text }));

export const runExtraction = (disclosureId: string): Promise<Extraction> =>
  request(
    `/disclosures/${disclosureId}/extractions`,
    ExtractionSchema,
    postJson({}),
  );

/**
 * The Extraction as it stands: the immutable base with its Correction log
 * reduced over it. Re-read after a Correction is recorded, so the Measures on
 * screen are the ones the rules were evaluated against. The model's original
 * output is a different read, `?raw=true`, which this screen does not make —
 * the audit trail it serves is not something the review pane displays.
 */
export const fetchExtraction = (extractionId: string): Promise<Extraction> =>
  request(`/extractions/${extractionId}`, ExtractionSchema);

/**
 * Records a `supply`: the underwriter asserting a figure the disclosure never
 * stated, against the kind and period an indeterminate Finding named.
 */
export const supplyMeasure = (
  extractionId: string,
  input: {
    readonly target: MeasureRef;
    readonly value: MeasureValue;
    readonly suppliedBy: string;
  },
): Promise<Correction> =>
  request(
    `/extractions/${extractionId}/corrections`,
    CorrectionSchema,
    postJson({ kind: "supply", ...input }),
  );

/**
 * Records a `replace`: the underwriter overriding a figure the disclosure does
 * state and the model read, naming the item by the id it was minted with. The
 * service answers 422 if that id names nothing, which reaches the screen as an
 * `ApiRequestError` against the control the underwriter used.
 */
export const replaceMeasure = (
  extractionId: string,
  input: {
    readonly targetId: string;
    readonly value: MeasureValue;
    readonly correctedBy: string;
  },
): Promise<Correction> =>
  request(
    `/extractions/${extractionId}/corrections`,
    CorrectionSchema,
    postJson({ kind: "replace", ...input }),
  );

/**
 * Findings are a read of an Extraction under a named Risk Policy, so the policy
 * is part of the request rather than something the service picks: the screen
 * shows which thresholds produced each verdict because it asked for them.
 */
export const fetchFindings = async (
  extractionId: string,
  policy: string,
): Promise<readonly Finding[]> =>
  (
    await request(
      `/extractions/${extractionId}/findings?policy=${encodeURIComponent(policy)}`,
      FindingListSchema,
    )
  ).findings;

/**
 * Analysing text an underwriter edited means first recording it as a
 * Disclosure of its own: the Extraction has to be attributable to the exact
 * text it was drawn from, and the seeded fixture is not that text any more.
 */
export const analyse = async (input: {
  readonly disclosureId: string | undefined;
  readonly text: string;
}): Promise<Extraction> => {
  const disclosureId =
    input.disclosureId ?? (await createDisclosure(input.text)).id;

  return runExtraction(disclosureId);
};
