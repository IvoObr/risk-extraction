import { z } from "zod";

/**
 * Error codes the API can answer with. Codes are added by the ticket that adds
 * the status: `unprocessable_item` with the 422 of ticket 07, `provider_failed`
 * with the 502 of ticket 08. Keeping them an enum rather than a free string
 * means a new status has to name itself here.
 */
export const API_ERROR_CODES = [
  "invalid_request",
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
  error: details === undefined ? { code, message } : { code, message, details: [...details] },
});

/** Renders a validation failure as the `details` list of an error body. */
export const validationDetails = (error: z.ZodError): readonly string[] =>
  error.issues.map((issue) => {
    const path = issue.path.join(".");
    return path === "" ? issue.message : `${path}: ${issue.message}`;
  });
