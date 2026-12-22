# Mock provider and fixtures

Status: ready-for-agent
Blocked by: 02, 06
Estimate: 0.5h

## Goal

The `ExtractionProvider` interface, the fixture-backed mock, and the four-Disclosure corpus from the spec. Numbers appear in one canonical form; no unit normalisation. The mock is the only implementation.

## Acceptance criteria

- Latency and failure are injected deterministically from a seed plus config; the same seed reproduces the same run.
- Each of the four fixtures exercises its intended path, including the absent-quote and malformed-envelope cases.
- The clean fixture yields Covenants as well as Measures.
- A failure can be forced at runtime by configuration, for demonstration.
- The mock requires no network and no API key.
