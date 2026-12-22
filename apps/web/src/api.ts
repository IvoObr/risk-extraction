import type { Disclosure, Extraction } from "@workbench/core";
import { ApiErrorSchema, DisclosureSchema, ExtractionSchema } from "@workbench/core";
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

const DisclosureListSchema = z.object({ disclosures: z.array(DisclosureSchema) });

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
      ? new ApiRequestError(parsed.data.error.message, parsed.data.error.details ?? [])
      : new ApiRequestError(`The service answered ${String(response.status)}`);
  }

  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    throw new ApiRequestError(
      "The service answered with something this screen cannot read",
      parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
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
  request(`/disclosures/${disclosureId}/extractions`, ExtractionSchema, postJson({}));

/**
 * Analysing text an underwriter edited means first recording it as a
 * Disclosure of its own: the Extraction has to be attributable to the exact
 * text it was drawn from, and the seeded fixture is not that text any more.
 */
export const analyse = async (input: {
  readonly disclosureId: string | undefined;
  readonly text: string;
}): Promise<Extraction> => {
  const disclosureId = input.disclosureId ?? (await createDisclosure(input.text)).id;

  return runExtraction(disclosureId);
};
