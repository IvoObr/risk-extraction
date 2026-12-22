# Extraction pipeline

Status: ready-for-agent
Blocked by: 07
Estimate: 0.6h

## Goal

Two-tier validation and a simple retry loop, turning provider output into an Extraction or a typed failure.

## Acceptance criteria

- A valid envelope with one invalid Measure yields an Extraction with the rest intact and that Measure in rejected, with its reason.
- An invalid envelope retries to the attempt limit, then fails with a typed error.
- Retries are three attempts at a fixed delay; backoff, jitter, deadline and early-stop are deliberately absent.
- Item-level rejections never trigger a retry.
