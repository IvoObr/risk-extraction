# Rest api

Status: ready-for-agent
Blocked by: 04, 05, 08, 10
Estimate: 1h

## Goal

The endpoints and status taxonomy from the spec, with the shared error envelope.

## Acceptance criteria

- Every documented route behaves as the spec states, including `?raw=true`.
- An Extraction containing rejected items returns 200, not an error.
- A provider that fails every attempt returns 502 with the error envelope.
- A Correction targeting a nonexistent item returns 422.
- Malformed request bodies return 400 from schema validation, not a 500.
