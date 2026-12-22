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
thin in the UI, which the brief excuses from being elaborate. Target ~6.5h.

Scope was narrowed from the fuller design once that was costed at ~13h. What was
cut, and why it was safe to cut, is recorded under "Cut from scope" below. The
README states the allocation and the cuts rather than leaving them implied.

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
- Corrections are a discriminated union: `replace` targets an item id minted at
  extraction time; `supply` targets a Measure kind and period, because the item it
  creates does not exist yet.
- Thresholds live in a named, versioned Risk Policy passed into evaluation. Every
  Finding records the policy and threshold that produced it. One policy ships,
  `veritas-standard-v1`; the rule tests define a second inline so that differing
  thresholds over identical Measures are shown to yield differing verdicts. See
  ADR 0002.
- A Finding is compliant, in breach, or indeterminate; indeterminate names the
  Measures it could not find. See ADR 0003.
- Rules: leverage (Debt-to-EBITDA) and interest coverage (EBITDA over interest
  expense). Covenants are extracted, validated and displayed, but no rule consumes
  them.

## Extraction boundary

- `ExtractionProvider` interface with two implementations: a fixture-backed mock
  (the default, the only one used in tests) and a minimal adapter for an
  OpenAI-compatible local endpoint — a documented stub, never required and never
  exercised in CI, present to show the interface carries more than one
  implementation. No paid API is needed at any point.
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

Four Disclosures, chosen adversarially. Numbers appear in one canonical form; no
unit normalisation is attempted.

1. A clean debt-schedule footnote, including Covenants.
2. One where EBITDA is never stated, driving an indeterminate Finding.
3. Output citing a quote absent from the source, exercising Evidence verification.
4. A malformed envelope, exercising retry-then-fail.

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

One screen, no router. Disclosure picker and textarea on the left; Measures,
Covenants and Findings on the right, each extracted item showing its Evidence
quote inline with its verified state. Correct and supply controls on each item.
Request state is a hand-rolled discriminated union
(`idle | loading | success | error`) behind a small fetch hook — no data-fetching
library, because the loading and error states are part of what is being assessed.

The source text is not rendered with highlighted spans, and rejected items are not
listed; both exist in the API response. See "Cut from scope".

## Testing

- `core`: both rules against the shipped policy and a second defined inline,
  threshold boundaries, indeterminate when Measures are absent, Evidence
  verification including the mismatch path, and the Correction reducer including a
  `supply` that flips a verdict.
- Extraction boundary: valid output, invalid envelope, item quarantined, timeout,
  provider error, retry-then-succeed.
- API: in-process injection, no port bound, asserting status codes and that
  response bodies parse against the shared schemas.
- No UI tests. The README states this omission and why.

## Cut from scope

Costed at ~13h as originally designed, then narrowed to ~6.5h against a brief
suggesting 6. The cuts fall on the frontend and the edges, never on the four
things the brief names as graded: error handling, domain decomposition,
extraction tests and API contract tests.

- **Unit normalisation** and its mixed-units fixture. Fiddly, and demonstrates
  nothing the remaining fixtures do not.
- **Evidence highlighting in the source text.** The verification logic is intact
  and each item shows its quote and verified state; only the rendered highlight is
  gone.
- **The rejected-items pane.** Two-tier validation still quarantines items and the
  API still returns them; the UI does not render them.
- **The `flag` Correction kind.** `replace` and `supply` carry the review loop.
- **Covenant headroom.** This is the cut with a real cost: Covenants are extracted
  and displayed but nothing evaluates them, so the obvious question is why they are
  modelled at all. The answer — that the schema and extraction are the hard part
  and the rule is a short addition on top — belongs in the README rather than being
  left for a reviewer to wonder about.
- **A second shipped Risk Policy.** The second policy lives in the tests instead.
- **The local-LLM adapter**, reduced to a documented stub.

## Delivery

One public GitHub repository. Commits per vertical slice, following the ticket
order, so the history reads as deliberate work. README covers running both
services, running tests, architectural trade-offs, and where AI assistance was
used. The session log is committed at `docs/ai-session-log.md` and linked from the
README, so a single URL satisfies the whole submission.
