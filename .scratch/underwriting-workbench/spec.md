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

The fuller design costed at ~13h and a first narrowing at ~11.75h, both against a
brief suggesting 6. Holding 6.5h therefore required cutting into material the
brief names as distinguishing a high-performing submission. What was cut, and the
reasoning for where the cuts fell, is recorded under "Cut from scope" below. The
README states this plainly rather than presenting the result as the whole design.

## Domain decisions

- Measures and Covenants are distinct shapes within one Extraction, not a single
  flat field list.
- A Measure carries Provenance: extracted (with Evidence) or supplied by an
  underwriter (no Evidence). See ADR 0005.
- Evidence carries a verbatim quote plus character offsets into the Disclosure.
  The boundary asserts the text at those offsets equals the quote; on mismatch the
  Evidence is marked unverified and the item is kept. No attempt is made to
  relocate a misplaced quote.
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

- `ExtractionProvider` interface with one implementation, a fixture-backed mock.
  The interface exists so a real provider can be dropped in, and the README
  documents how, but no second implementation ships. No paid API is needed at any
  point, and nothing in the suite reaches the network.
- Validation is two-tier: the envelope must be structurally valid or the run
  retries and then fails; each Measure and Covenant is validated individually,
  with failures quarantined into a rejected list carrying their reason. See ADR
  0004.
- Retries: up to 3 attempts with a fixed delay, on transient provider errors,
  timeouts and invalid envelopes. Item-level rejections never retry. Exponential
  backoff, jitter, a total deadline and early-stop on a repeated deterministic
  failure were all cut; the README names them as the obvious next increment.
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

## Persistence

Module-level maps, no repository interface. The README states the caveat and that
a repository seam is what the code would grow first.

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

Two seams, not three. The highest seam that can answer a question is the one that
answers it, and the fewer seams the better.

- **Pure logic, unit-tested directly.** Both rules against the shipped policy and a
  second defined inline, each threshold boundary, indeterminate when Measures are
  absent, Evidence verification including the mismatch path, and the Correction
  reducer including a `supply` that flips a verdict. These are pure functions with
  no I/O, and the brief names extraction-logic tests explicitly.
- **Everything else through the API seam.** In-process injection, no port bound,
  covering 200, 400 and 502, with responses parsed against the shared schemas. The
  provider failure paths — an invalid envelope exhausting retries, an item
  quarantined — are exercised here rather than in a separate suite against the
  pipeline, since the mock's failure injection is configurable from outside.
- No UI tests. The README states this omission and why.

Reduced in breadth, not in kind: every layer the brief names still has tests, each
covering the representative case rather than the full matrix.

## Cut from scope

Costed at ~13h as designed, ~11.75h after a first narrowing, against a brief
suggesting 6. Holding ~6.5h meant the frontend and the edges were not enough, so
some of what the brief names as graded was cut too. Where that happened it was
depth rather than kind: every layer the brief asks for is present and tested, each
less exhaustively than it should be.

Covenants were deliberately **not** cut despite no rule consuming them: the brief
asks underwriters to "inspect extracted structured covenants alongside raw
evidence citations", so they are a named deliverable.

Cut from the graded material:

- **Retry sophistication.** Three attempts with a fixed delay, instead of
  exponential backoff with jitter, a total deadline, and early-stop on a repeated
  deterministic failure.
- **Evidence relocation.** A quote whose offsets do not match is marked unverified
  rather than being searched for in the source.
- **Test breadth.** Representative cases per layer rather than the full matrix;
  timeout and retry-then-succeed paths untested.
- **A dedicated suite at the extraction-boundary seam.** Collapsed into the API
  seam; the pipeline is covered through the endpoints that drive it, not directly.
- **The second provider implementation.** The interface ships with the mock alone.
- **The repository seam.** Module-level maps.

Cut from the frontend and the edges:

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
- **The web app's structure**, collapsed to a single component.

## Delivery

One public GitHub repository. Commits per vertical slice, following the ticket
order, so the history reads as deliberate work. README covers running both
services, running tests, architectural trade-offs, and where AI assistance was
used. The session log is committed at `docs/ai-session-log.md` and linked from the
README, so a single URL satisfies the whole submission.
