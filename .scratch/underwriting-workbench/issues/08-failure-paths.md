# 08: Failure paths surfaced

**What to build:** When extraction fails the underwriter is told, and when it half-fails they still get what worked. A provider returning unusable output is retried and then reported as a failure on screen; an Extraction with one unusable item still succeeds and renders the rest.

**Blocked by:** 02

**Status:** done

- [x] A structurally invalid envelope is retried to the attempt limit, then fails with a typed error
- [x] Retries are three attempts at a fixed delay; backoff, jitter, deadline and early-stop are deliberately absent (spec, Cut from scope)
- [x] A provider that fails every attempt surfaces as 502 carrying the shared error envelope
- [x] The screen shows that failure with a retry affordance, not a blank pane
- [x] A valid envelope containing one invalid item yields an Extraction with the rest intact and that item quarantined with its reason
- [x] An Extraction containing quarantined items is a success, not an error
- [x] Item-level rejections never trigger a retry
- [x] A failure can be summoned on demand by configuration, for a walkthrough
- [x] The mock's latency and failures are deterministic from a seed: the same seed reproduces the same run

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `1edb9cd`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
