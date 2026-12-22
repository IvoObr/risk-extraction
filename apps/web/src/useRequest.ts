import { useCallback, useRef, useState } from "react";

import { ApiRequestError } from "./api.js";

/**
 * Request state as a discriminated union, hand-rolled rather than taken from a
 * data-fetching library: the loading and error states are part of what this
 * screen is for, so they are written out rather than configured.
 */
export type RequestState<TData> =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "success"; readonly data: TData }
  | { readonly status: "error"; readonly message: string; readonly details: readonly string[] };

const asError = (error: unknown): { message: string; details: readonly string[] } =>
  error instanceof ApiRequestError
    ? { message: error.message, details: error.details }
    : { message: error instanceof Error ? error.message : "The request failed", details: [] };

export const useRequest = <TArgs extends readonly unknown[], TData>(
  run: (...args: TArgs) => Promise<TData>,
) => {
  const [state, setState] = useState<RequestState<TData>>({ status: "idle" });
  // Only the most recent call may settle the state: the mock provider's
  // injected latency makes it easy to start a second run over a slow first.
  const latest = useRef(0);

  const start = useCallback(
    async (...args: TArgs): Promise<void> => {
      const ticket = latest.current + 1;
      latest.current = ticket;
      setState({ status: "loading" });

      try {
        const data = await run(...args);

        if (latest.current === ticket) {
          setState({ status: "success", data });
        }
      } catch (error: unknown) {
        if (latest.current === ticket) {
          setState({ status: "error", ...asError(error) });
        }
      }
    },
    [run],
  );

  return { state, start };
};
