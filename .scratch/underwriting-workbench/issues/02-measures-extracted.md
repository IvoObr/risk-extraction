# 02: Pick a Disclosure, see Measures extracted

**What to build:** An underwriter opens the workbench, picks one of the seeded Disclosures or pastes their own footnote, and runs an analysis. The screen shows the Measures that were found — kind, value, period — each with the quote it was drawn from, with a loading state while the extraction runs and the error shown if it fails.

**Blocked by:** 01

**Status:** done

- [x] A seeded Disclosure can be chosen from a list, or arbitrary text pasted and submitted
- [x] Running an analysis returns an Extraction and renders its Measures
- [x] Each extracted Measure displays the quote it was drawn from
- [x] A Measure is unrepresentable without either Evidence or the underwriter who supplied it
- [x] Every Measure carries a stable id minted when the Extraction was created
- [x] The mock provider's injected latency is visible as a loading state, not a frozen screen
- [x] Responses are parsed against the shared schemas on both sides of the wire
- [x] A malformed request body is rejected with 400, not 500

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `1e737d7`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
