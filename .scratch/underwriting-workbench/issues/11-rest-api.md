# Rest api

Status: ready-for-agent
Blocked by: 04, 05, 08, 10
Estimate: 1.15h

## Goal

The endpoints and status taxonomy from the spec, with the shared error envelope, and contract tests alongside the handlers.

## Acceptance criteria

- Every documented route behaves as the spec states, including `?raw=true`.
- An Extraction containing rejected items returns 200, not an error.
- A provider that fails every attempt returns 502 with the error envelope.
- A Correction targeting a nonexistent item returns 422.
- Malformed request bodies return 400 from schema validation, not a 500.
- Contract tests run through in-process injection with no port bound, covering 200, 400, 422 and 502, parsing responses against the `core` schemas.
