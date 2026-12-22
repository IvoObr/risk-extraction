# Api contract tests

Status: ready-for-agent
Blocked by: 11
Estimate: 0.75h

## Goal

Contract tests through in-process injection, asserting status codes and parsing every response against the shared schemas.

## Acceptance criteria

- No port is bound by the suite.
- Each documented status code has a test that provokes it.
- Responses are parsed with the `core` schemas, so handler and schema drift fails the suite.
- The error envelope is asserted on at least two distinct failures.
