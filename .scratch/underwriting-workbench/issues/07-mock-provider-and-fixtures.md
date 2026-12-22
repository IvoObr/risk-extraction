# Mock provider and fixtures

Status: ready-for-agent
Blocked by: 02, 06

## Goal

The `ExtractionProvider` interface, the fixture-backed mock, and the six-Disclosure corpus from the spec.

## Acceptance criteria

- Latency and failure are injected deterministically from a seed plus config; the same seed reproduces the same run.
- Each of the six fixtures exercises its intended path, including the absent-quote and malformed-envelope cases.
- A failure can be forced at runtime by configuration, for demonstration.
- The mock requires no network and no API key.
