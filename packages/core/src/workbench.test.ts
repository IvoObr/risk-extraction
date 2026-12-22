import { describe, expect, it } from "vitest";

import { WORKBENCH_CORE } from "./workbench.js";

describe("the domain core", () => {
  it("identifies itself to the workspaces that depend on it", () => {
    expect(WORKBENCH_CORE).toEqual({
      package: "@workbench/core",
      describes: "underwriting workbench",
    });
  });
});
