import { describe, expect, it } from "vitest";

import { ApiErrorSchema, apiError } from "./errors.js";

// One error shape for the whole API, defined here so the client parses failures
// as strictly as successes.
describe("the shared error body", () => {
  it("carries a code and a message", () => {
    expect(apiError("not_found", "No Disclosure with id 'disc-9'")).toEqual({
      error: { code: "not_found", message: "No Disclosure with id 'disc-9'" },
    });
  });

  it("carries details only when there are details to carry", () => {
    const body = apiError("invalid_request", "Body failed validation", [
      "text: too small",
    ]);

    expect(body).toEqual({
      error: {
        code: "invalid_request",
        message: "Body failed validation",
        details: ["text: too small"],
      },
    });
    expect(ApiErrorSchema.safeParse(body).success).toBe(true);
  });

  it("rejects a body that is not an error envelope", () => {
    expect(ApiErrorSchema.safeParse({ message: "nope" }).success).toBe(false);
    expect(ApiErrorSchema.safeParse({ error: { code: "x" } }).success).toBe(false);
  });
});
