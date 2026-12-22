import { WORKBENCH_CORE } from "@workbench/core";
import { describe, expect, it } from "vitest";

import { createApp } from "./app.js";

// The API seam: requests are injected in-process, no port is bound and nothing
// reaches the network.
describe("the API service", () => {
  it("reports itself healthy and names the domain core it is built over", async () => {
    const response = await createApp().request("/health");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: "ok",
      core: WORKBENCH_CORE.package,
    });
  });

  it("answers an unknown path with 404", async () => {
    const response = await createApp().request("/nothing-here");

    expect(response.status).toBe(404);
  });
});
