# 02: Pick a Disclosure, see Measures extracted

**What to build:** An underwriter opens the workbench, picks one of the seeded Disclosures or pastes their own footnote, and runs an analysis. The screen shows the Measures that were found — kind, value, period — each with the quote it was drawn from, with a loading state while the extraction runs and the error shown if it fails.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A seeded Disclosure can be chosen from a list, or arbitrary text pasted and submitted
- [ ] Running an analysis returns an Extraction and renders its Measures
- [ ] Each extracted Measure displays the quote it was drawn from
- [ ] A Measure is unrepresentable without either Evidence or the underwriter who supplied it
- [ ] Every Measure carries a stable id minted when the Extraction was created
- [ ] The mock provider's injected latency is visible as a loading state, not a frozen screen
- [ ] Responses are parsed against the shared schemas on both sides of the wire
- [ ] A malformed request body is rejected with 400, not 500
