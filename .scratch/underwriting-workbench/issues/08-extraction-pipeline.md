# Extraction pipeline

Status: ready-for-agent
Blocked by: 07
Estimate: 1h

## Goal

Two-tier validation and the retry policy, turning provider output into an Extraction or a typed failure.

## Acceptance criteria

- A valid envelope with one invalid Measure yields an Extraction with the rest intact and that Measure in rejected, with its reason.
- An invalid envelope retries to the attempt limit, then fails with a typed error.
- An envelope failing identically twice stops early instead of using the third attempt.
- Backoff is bounded by the total deadline.
- Item-level rejections never trigger a retry.
