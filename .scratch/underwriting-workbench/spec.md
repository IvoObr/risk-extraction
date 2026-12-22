# Underwriting Workbench

Status: ready-for-agent

A full-stack TypeScript workbench that ingests unstructured corporate financial
Disclosures, extracts structured Measures and Covenants with traceable Evidence,
evaluates them against a named Risk Policy, and lets an underwriter correct what
the model got wrong. Vocabulary is defined in `GLOSSARY.md`; the decisions below
that are hard to reverse are recorded in `docs/adr/`.

## Shape

npm workspaces:

- `packages/core` — schemas, Risk Policies, rule engine, Correction reducer,
  Evidence verification, extraction pipeline and providers. No server, no
  browser, no network in tests.
- `apps/api` — REST service over `core`, in-memory repositories.
- `apps/web` — Vite + React single screen over the API.

## Effort allocation

Deliberately deep in the domain core and the extraction boundary; deliberately
thin in the UI, which the brief excuses from being elaborate. Target ~8h. The
README states this allocation and its reasoning rather than leaving it implied.

## Domain decisions

- Measures and Covenants are distinct shapes within one Extraction, not a single
  flat field list.
- A Measure carries Provenance: extracted (with Evidence) or supplied by an
  underwriter (no Evidence). See ADR 0005.
- Evidence carries a verbatim quote plus character offsets into the Disclosure.
  The boundary asserts the text at those offsets equals the quote; on mismatch it
  relocates the quote by search, and failing that marks the Evidence unverified
  rather than discarding the item.
- Extractions are immutable. Corrections are appended and reduced over the base
  to produce the view that is displayed and evaluated. See ADR 0001.
- Corrections are a discriminated union: `replace` and `flag` target an item id
  minted at extraction time; `supply` targets a Measure kind and period, because
  the item it creates does not exist yet.
- Thresholds live in a named, versioned Risk Policy passed into evaluation. Every
  Finding records the policy and threshold that produced it. See ADR 0002.
- A Finding is compliant, in breach, or indeterminate; indeterminate names the
  Measures it could not find. See ADR 0003.
- Rules: leverage (Debt-to-EBITDA), interest coverage (EBITDA over interest
  expense), and covenant headroom (each disclosed Covenant against the Measure it
  governs). Two policies, `veritas-standard-v1` and `veritas-conservative-v1`,
  differing only in thresholds.

## Extraction boundary

- `ExtractionProvider` interface with two implementations: a fixture-backed mock
  (the default, the only one used in tests) and an adapter for an
  OpenAI-compatible local endpoint, documented but never required and never
  exercised in CI. No paid API is needed at any point.
- Validation is two-tier: the envelope must be structurally valid or the run
  retries and then fails; each Measure and Covenant is validated individually,
  with failures quarantined into a rejected list carrying their reason. See ADR
  0004.
- Retries: up to 3 attempts, exponential backoff from ~150ms with jitter, bounded
  by a ~10s total deadline, on transient provider errors, timeouts and invalid
  envelopes. An envelope that fails identically twice is deterministic, so stop
  early. Item-level rejections never retry.
- The mock injects latency and failures deterministically from a seed plus
  config, so tests reproduce exactly and a failure can be summoned on demand
  during a walkthrough.

## Fixture corpus

Six Disclosures, chosen adversarially:

1. A clean debt-schedule footnote.
2. One where EBITDA is never stated, driving an indeterminate Finding.
3. A covenant-only passage with no Measures.
4. Figures in prose with mixed units: "$450.0 million" against "450,000,000".
5. Output citing a quote absent from the source, exercising Evidence verification.
6. A malformed envelope, exercising retry-then-fail.

## API

Error bodies are one shape, `{ error: { code, message, details? } }`, defined as a
schema in `core` so the client parses failures as strictly as successes.

```
POST /disclosures                  201, create from pasted text
GET  /disclosures                  fixtures plus anything created
GET  /disclosures/:id
POST /disclosures/:id/extractions  201 Extraction, 502 if the provider failed out
GET  /extractions/:id              base plus applied Corrections; ?raw=true for the model's original
POST /extractions/:id/corrections  201, appends to the log
GET  /extractions/:id/findings?policy=veritas-standard-v1
GET  /policies
```

400 for input failing schema validation, 404 for an unknown Disclosure, 422 for a
Correction targeting an item that does not exist, 502 for a provider that failed
every attempt, 200 for anything the pipeline actually produced — an Extraction
with quarantined items is a success, not an error.

Extraction is a POST because it is slow, non-deterministic and creates state.
Evaluation is a GET because it is a pure function of the Extraction view and a
policy.

## Web

One screen, no router. Disclosure picker and textarea on the left; the Disclosure
with Evidence highlighted in the middle; Measures, Covenants, rejected items and
Findings on the right with inline correct, flag and supply controls. Request state
is a hand-rolled discriminated union (`idle | loading | success | error`) behind a
small fetch hook — no data-fetching library, because the loading and error states
are part of what is being assessed.

## Testing

- `core`: every rule against both policies, threshold boundaries, indeterminate
  when Measures are absent, Evidence verification including the mismatch path,
  and the Correction reducer including a `supply` that flips a verdict.
- Extraction boundary: valid output, invalid envelope, item quarantined, timeout,
  provider error, retry-then-succeed.
- API: in-process injection, no port bound, asserting status codes and that
  response bodies parse against the shared schemas.
- No UI tests. The README states this omission and why.

## Delivery

One public GitHub repository. Commits per vertical slice, following the ticket
order, so the history reads as deliberate work. README covers running both
services, running tests, architectural trade-offs, and where AI assistance was
used. The session log is committed at `docs/ai-session-log.md` and linked from the
README, so a single URL satisfies the whole submission.
