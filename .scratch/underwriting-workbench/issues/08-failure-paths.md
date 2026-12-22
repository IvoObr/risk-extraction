# 08: Failure paths surfaced

**What to build:** When extraction fails the underwriter is told, and when it half-fails they still get what worked. A provider returning unusable output is retried and then reported as a failure on screen; an Extraction with one unusable item still succeeds and renders the rest.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A structurally invalid envelope is retried to the attempt limit, then fails with a typed error
- [ ] Retries are three attempts at a fixed delay; backoff, jitter, deadline and early-stop are deliberately absent (spec, Cut from scope)
- [ ] A provider that fails every attempt surfaces as 502 carrying the shared error envelope
- [ ] The screen shows that failure with a retry affordance, not a blank pane
- [ ] A valid envelope containing one invalid item yields an Extraction with the rest intact and that item quarantined with its reason
- [ ] An Extraction containing quarantined items is a success, not an error
- [ ] Item-level rejections never trigger a retry
- [ ] A failure can be summoned on demand by configuration, for a walkthrough
- [ ] The mock's latency and failures are deterministic from a seed: the same seed reproduces the same run
