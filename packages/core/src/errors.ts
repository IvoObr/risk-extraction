import { z } from "zod";

/**
 * Error codes the API can answer with. Keeping them an enum rather than a free
 * string means a new status has to name itself here.
 *
 * `invalid_request` and `unprocessable_item` are deliberately separate:
 * a body that fails schema validation is a 400 and tells the caller what to fix
 * in the body, whereas a body that is perfectly well formed but names an item
 * this Extraction does not hold is a 422 and tells the caller the target is
 * wrong. A client that cannot tell those apart cannot say which of the two
 * happened to the underwriter who hit it.
 */
export const API_ERROR_CODES = [
  "invalid_request",
  "unprocessable_item",
  "not_found",
  "provider_failed",
  "internal_error",
] as const;

export const ApiErrorCodeSchema = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

/**
 * The one shape every API failure takes, so the web client parses failures as
 * strictly as it parses successes.
 */
export const ApiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: ApiErrorCodeSchema,
    message: z.string().min(1),
    details: z.array(z.string()).optional(),
  }),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;

/**
 * Builds an error body. `details` is omitted rather than set to undefined:
 * `exactOptionalPropertyTypes` is on, and an absent key is what the schema
 * means by "no details".
 */
export const apiError = (
  code: ApiErrorCode,
  message: string,
  details?: readonly string[],
): ApiError => ({
  error:
    details === undefined
      ? { code, message }
      : { code, message, details: [...details] },
});

/** Renders a validation failure as the `details` list of an error body. */
export const validationDetails = (error: z.ZodError): readonly string[] =>
  error.issues.map((issue) => {
    const path = issue.path.join(".");
    return path === "" ? issue.message : `${path}: ${issue.message}`;
  });
