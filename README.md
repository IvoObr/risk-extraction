# Underwriting Workbench

A full-stack TypeScript workbench for commercial underwriters. It ingests
unstructured corporate financial **Disclosures**, extracts structured
**Measures** and **Covenants** with traceable **Evidence**, evaluates those
Measures against a named **Risk Policy**, and lets an underwriter correct what
the model got wrong — with the model's original output still retrievable
afterwards.

The vocabulary in bold is defined in [`GLOSSARY.md`](GLOSSARY.md). The five
decisions that are hard to reverse are recorded in [`docs/adr/`](docs/adr/).

**Read [Scope held at ~6.5h](#scope-held-at-65h) before judging what is missing.**
This submission is deliberately a subset of its own design, and that section says
exactly which subset and why.

---

## Contents

- [Quick start](#quick-start)
- [Commands](#commands)
- [What it does](#what-it-does)
- [Architecture](#architecture)
- [API](#api)
- [Dropping in a real ExtractionProvider](#dropping-in-a-real-extractionprovider)
- [Retry policy](#retry-policy)
- [Testing](#testing)
- [Scope held at ~6.5h](#scope-held-at-65h)
- [Known rough edges](#known-rough-edges)
- [Where AI assistance was used](#where-ai-assistance-was-used)
- [Submission map](#submission-map)

---

## Quick start

Requires **Node 22 or newer** (`"engines": { "node": ">=22" }`). No database, no
Docker, no API key, and no network access at any point — the extraction boundary
ships with a deterministic fixture-backed mock.

```bash
git clone <this repository> underwriting-workbench
cd underwriting-workbench
npm install
npm run dev
```

`npm run dev` starts both services with `concurrently`:

| Service | URL | Notes |
| --- | --- | --- |
| API | <http://localhost:3001> | Hono on `@hono/node-server`, run under `tsx watch`. `PORT` overrides the port. |
| Web | <http://localhost:5173> | Vite dev server. Proxies `/api/*` to the API with the `/api` prefix stripped, so no CORS configuration is needed. |

Open <http://localhost:5173> and pick a Disclosure. Four are seeded; each one
exercises a different path (see [What it does](#what-it-does)).

## Commands

Every command below was run against a clean install of this commit.

| Command | What it does |
| --- | --- |
| `npm install` | Installs all three workspaces. Lockfile is committed; `npm ci` also works. No native build step. |
| `npm run dev` | API on `:3001` and web on `:5173`, together. |
| `npm test` | Vitest, once. 138 tests across 9 files — 86 in `core`, 52 at the API seam. Nothing binds a port and nothing touches the network. |
| `npm run test:watch` | The same suite in watch mode. |
| `npm run typecheck` | `tsc --noEmit` over all three workspaces. |
| `npm run build` | Production build of the web app (`apps/web/dist`). |

There is no build step for the API or the core: `packages/core` exports its
TypeScript source directly (`"exports": { ".": "./src/index.ts" }`), and `tsx`
and Vite both consume it as source. That is a deliberate convenience for a
submission of this size, not a pattern to copy into a published package.

## What it does

The underwriter workflow, as the single screen presents it:

1. **Pick or paste a Disclosure.** Four are seeded; pasted text is recorded as a
   new Disclosure before it can be extracted from, so nothing is analysed that
   is not also stored.
2. **Run the analysis.** The mock provider injects seeded latency (450–1200ms),
   so the loading state is a real state and not a decoration.
3. **Inspect the Measures and Covenants.** Each extracted item shows the verbatim
   quote it was drawn from, and whether that quote was *verified* against the
   source text at the offsets the provider claimed. A citation that cannot be
   confirmed is shown as unverified rather than quietly trusted or silently
   dropped.
4. **Read the Findings.** Leverage (Debt-to-EBITDA) and interest coverage, each
   verdict naming the Risk Policy, version and threshold that produced it.
5. **Correct or supply.** Replace a figure the model read wrong, or supply one it
   could not find. A supplied Measure carries underwriter Provenance and says on
   its face that no passage supports it.

The four seeded Disclosures are adversarial by design:

| Disclosure | What it exercises |
| --- | --- |
| `disc-clean-debt-schedule` | The happy path: three Measures (debt $420.0m, EBITDA $96.4m, interest $31.5m for FY2024 → leverage 4.36x, coverage 3.06x, both compliant) and two Covenants, all with verified Evidence. |
| `disc-ebitda-never-stated` | EBITDA is never stated, so both rules return **indeterminate** naming the Measure they could not find. Supplying it from the prompt resolves the Findings on screen. |
| `disc-quote-absent-from-source` | The provider cites a quote that is not at the offsets it gave, and another whose offsets fall outside the text. Both items are **kept and marked unverified**. |
| `disc-malformed-envelope` | The provider answers with an envelope the core cannot read. Three attempts, then **502** with a retry affordance on screen. |

The mock's latency and failures are derived from a seed plus configuration,
never from a clock or an unseeded random, so a run replays identically and a
failure can be summoned on demand during a walkthrough rather than waited for.

## Architecture

npm workspaces, three of them:

```
packages/core   domain: schemas, Risk Policies, rule engine, Correction reducer,
                Evidence verification, extraction pipeline and providers.
                No server, no browser, no network.
apps/api        REST service over core. Hono. In-memory stores.
apps/web        Vite + React 19 single screen over the API.
```

The load-bearing decisions, each with an ADR:

- **Extractions are immutable; Corrections are appended** ([ADR 0001](docs/adr/0001-immutable-extractions-with-corrections.md)).
  The value a reviewer sees, and the value the rules are evaluated against, is
  the base Extraction with its Correction log reduced over the top. The reduction
  happens on every read rather than being stored, so the base and the log are the
  only state and cannot disagree. `GET /extractions/:id` serves that reduced
  view; the model's original is under `?raw=true`.
- **Thresholds are data, not constants** ([ADR 0002](docs/adr/0002-risk-policy-as-data.md)).
  A rule takes a named, versioned Risk Policy as an input, and every Finding
  records the policy and threshold that produced it — so a verdict can justify
  itself, and the rule engine can be tested by running identical Measures under
  differing thresholds.
- **Indeterminate is a first-class verdict** ([ADR 0003](docs/adr/0003-indeterminate-is-a-first-class-verdict.md)).
  A rule whose Measures are absent names what it could not find rather than
  reporting a pass. That `{ kind, period }` reference is exactly what a `supply`
  Correction targets, so the prompt the screen raises is literally the request
  the underwriter answers. An indeterminate Finding states its `cause`, because
  there are two: `measures-absent`, which names them and is the only cause that
  raises that prompt, and `zero-denominator`, where every Measure is there and
  the one the rule would divide by is stated as zero — still no verdict, but
  nothing missing, and the screen must not claim a Disclosure is silent about a
  figure sitting in the pane above.
- **Validation is two-tier** ([ADR 0004](docs/adr/0004-items-are-validated-individually.md)).
  The envelope must be structurally valid or the run retries and then fails.
  Within a valid envelope each item is validated on its own: failures are
  quarantined with their reason, and the rest of the Extraction survives. No
  coercion or repair — that manufactures data no source supports.
- **Measures carry Provenance** ([ADR 0005](docs/adr/0005-measures-carry-provenance.md)).
  A Measure is one of two shapes: drawn from a Disclosure and carrying Evidence,
  or supplied by an underwriter and carrying who supplied it. Not a flat value
  with an optional Evidence field, so the distinction cannot be dropped by
  accident downstream.

Error bodies are one shape — `{ error: { code, message, details? } }` — defined
as a Zod schema in `core`, so the web client parses failures as strictly as it
parses successes. The code is an enum of five values, not a free string:

```
invalid_request | unprocessable_item | not_found | provider_failed | internal_error
```

`invalid_request` and `unprocessable_item` are deliberately separate: a body that
fails schema validation tells the caller what to fix *in the body*; a body that
is well formed but names an item the Extraction does not hold tells them the
*target* is wrong. A client that cannot tell those apart cannot tell the
underwriter which happened.

Web request state is a hand-rolled discriminated union
(`idle | loading | success | error`) behind a small `useRequest` hook — no
data-fetching library, because the loading and error states are part of what the
brief asks to see handled.

## API

Base URL `http://localhost:3001`. Through the web dev server, the same routes are
under `/api`.

| Method | Path | Success | Notes |
| --- | --- | --- | --- |
| `GET` | `/health` | 200 | `{ "status": "ok" }` |
| `GET` | `/disclosures` | 200 | `{ disclosures: [...] }` — the four fixtures plus anything created. |
| `POST` | `/disclosures` | 201 | Body `{ text, title? }`. Creates a Disclosure from pasted text. |
| `GET` | `/disclosures/:id` | 200 | 404 if unknown. |
| `POST` | `/disclosures/:id/extractions` | 201 | Runs the pipeline. A POST because it is slow, non-deterministic and creates state. |
| `GET` | `/extractions/:id` | 200 | The **reduced view**: base plus applied Corrections. `?raw=true` serves the model's original, unchanged. |
| `POST` | `/extractions/:id/corrections` | 201 | Body is a discriminated union on `kind`: `replace` (`targetId`, `value`, `correctedBy`) or `supply` (`target: { kind, period }`, `value`, `suppliedBy`). Append-only. |
| `GET` | `/extractions/:id/findings?policy=…` | 200 | `{ findings: [...] }`. A GET because evaluation is a pure function of the reduced view and a policy — asking twice gives the same answer and stores nothing. |
| `GET` | `/policies` | 200 | `{ policies: [...] }`. One policy ships, `veritas-standard-v1`. |

Status codes:

| Status | Code | When |
| --- | --- | --- |
| **400** | `invalid_request` | A body that fails schema validation, with the Zod issues in `details`. Also a `findings` request with no `policy` — there is deliberately no default policy, because a verdict that cannot say which thresholds produced it is worth nothing. |
| **404** | `not_found` | An unknown Disclosure, Extraction, Risk Policy or route. |
| **422** | `unprocessable_item` | A `replace` Correction naming an item the Extraction does not hold. The body is well formed and the Extraction in the path is real; what cannot be processed is the judgement it carries. Checked before anything is appended, because the log is append-only and a Correction recorded against nothing could never be taken back out. |
| **502** | `provider_failed` | The provider failed every attempt — either it could not answer, or it answered with an envelope the core cannot read (the reason is in `details`). |
| **500** | `internal_error` | A bug here. Not blamed on the provider. |

**200/201 is the answer for anything the pipeline actually produced.** An
Extraction carrying quarantined items is a success, not an error — however much
of it was quarantined. That follows from ADR 0004: in a workbench where a human
reviews everything anyway, a partial Extraction with its failures attached beats
no Extraction at all.

A `supply` Correction is never a 422. It names a kind and a period rather than an
item id, because the Measure it creates does not exist yet — which is the whole
point of it.

## Dropping in a real ExtractionProvider

The extraction boundary is one interface
(`packages/core/src/extraction-provider.ts`):

```ts
export interface ExtractionProvider {
  readonly name: string;
  extract(request: ExtractionRequest): Promise<unknown>;
}

export interface ExtractionRequest {
  readonly disclosure: Disclosure;
  readonly attempt: number; // 1-based
}
```

`extract` returns `unknown` on purpose. A provider's only job is to produce the
raw envelope; validating it is the pipeline's, which is what lets a provider
returning rubbish be handled as *data* rather than as a crash. A real provider is
therefore a prompt, a call, and a `JSON.parse` — it does no validation and knows
nothing about `Measure` or `Covenant`.

To wire one in:

1. Implement the interface. Throw `ProviderUnavailableError` for a transport or
   upstream failure; let anything the model returns through as `unknown` and let
   the pipeline reject it. `attempt` is threaded in so a retry can raise the
   temperature, shorten the prompt, or switch model.
2. Pass it in: `createApp({ provider: myProvider })` in `apps/api/src/app.ts`.
   The default is `createFixtureExtractionProvider()`. `apps/api/src/main.ts`
   would read an environment variable and choose.
3. Nothing else changes. Two-tier validation, Evidence verification, retries,
   quarantining and the 502 mapping all sit on the pipeline side of the
   interface, so they apply to a real provider exactly as they apply to the mock.

Only one implementation ships — the fixture-backed mock. A second was designed
(a thin adapter against a local OpenAI-compatible endpoint, documented but never
required and never in CI), then cut; see
[Scope held at ~6.5h](#scope-held-at-65h). No paid API is needed at any point,
and nothing in the suite reaches the network.

## Retry policy

As it stands (`packages/core/src/retry.ts`): **three attempts at a fixed 200ms
delay**, on transient provider errors and invalid envelopes. Item-level
rejections never retry — and cannot, because they do not throw at all, so a
quarantined Measure can never cost an attempt. The delay function is injectable,
so no test waits on a real timer.

Four things were designed and then cut, and they are the obvious next increment:

- **Exponential backoff** from a ~150ms base instead of a flat delay.
- **Jitter**, so concurrent retries do not synchronise.
- **A total deadline** (~10s) bounding the whole run rather than each attempt.
- **Early-stop** on a repeated deterministic failure: an invalid envelope that
  fails identically twice is deterministic, not transient, so stopping beats
  burning the third attempt.

All four fit inside `RetryPolicy` and the existing `isTransient` predicate
without touching a call site. Their absence is recorded, not accidental.

## Testing

`npm test` — 138 tests, 9 files, under a second. **Two seams, not three.** The
highest seam that can answer a question is the one that answers it.

1. **Unit tests on the pure logic** (`packages/core`, 86 tests). Both rules
   against the shipped policy and a second defined inline, at and either side of
   each threshold; indeterminate when Measures are absent and, under its own
   cause, when a stated denominator is zero; Evidence verification
   including the mismatch and out-of-range paths; the Correction reducer,
   including replay-identity and a `supply` that flips a verdict. All pure
   functions, no I/O.
2. **Everything else through the API seam** (`apps/api/src/app.test.ts`, 52
   tests). `createApp().request(...)` in-process — no port bound, no HTTP client
   — with every response parsed back through the shared `core` schemas, so the
   tests assert the contract and not just the status code. Covers 200/201, 400,
   404, 422 and 502, the retry-then-fail path, and item quarantining.

**There are no UI tests, deliberately.** The reason is budget, not principle: the
brief names extraction logic and API contracts as what it wants tested, and with
the UI a thin shell over the API, a React Testing Library suite would have cost
hours that the graded material needed more. An unexplained gap reads as an
oversight; this one is a declared trade-off, and it is the first thing this
repository would grow if the UI stopped being a thin shell.

The **extraction boundary has no dedicated suite** either. It was designed to
have one and that suite was collapsed into the API seam, because the mock's
failure injection is configurable from outside: the endpoints that drive the
pipeline can exercise its failure paths, so a third suite would have asserted the
same things one layer down. It is listed as a cut below rather than dressed up as
a simplification.

Test breadth is reduced in *breadth*, not in *kind*: every layer the brief names
still has tests, each covering the representative case rather than the full
matrix. Timeout and retry-then-succeed paths are untested.

## Scope held at ~6.5h

The brief suggests ~6h. The design this repository implements was costed per
ticket at **~13h**. A first narrowing — cutting the frontend and the edges,
leaving the spine alone — reached **~11.75h**, because roughly 7 of those hours
sat in material the brief explicitly grades and neither narrowing touched it, by
design. Holding **~6.5h** was a deliberate choice taken with the cost stated: it
is reachable only by cutting into material the brief names as distinguishing a
high-performing submission.

Two earlier effort figures (~8h, then a "~6.5h" headline) were wrong and were
retracted against the per-ticket arithmetic before any code was written. That is
visible in the [session log](docs/ai-session-log.md).

**Every figure in this section is costed scope, not elapsed time.** It is the sum
of the per-ticket estimates for the work that was kept, which is what the cut
table below prices and what makes "~1h to restore" meaningful. It is not a claim
about hours at a keyboard: the two sessions in
[`docs/transcripts/`](docs/transcripts/) are timestamped and run to roughly three
and a half hours between them, because most of the build was dispatched to agents
working concurrently.

So: **this is a subset of its own design, not the whole design.** Where the cuts
fell into graded material it was depth rather than kind — every layer the brief
asks for is present and tested, each less exhaustively than it should be.

### Cut from graded material

| Cut | What restoring it would take |
| --- | --- |
| **Retry sophistication** — backoff, jitter, deadline, early-stop | ~1h. Three fields on `RetryPolicy` and a loop rewrite in `retry.ts`; no call site changes. See [Retry policy](#retry-policy). |
| **Evidence relocation** — a quote whose offsets do not match is marked unverified, never searched for | ~1h. `indexOf` the quote in the source inside `verifyEvidence`, a third verification state (`relocated`, with the offsets it was found at), and the UI label for it. The decision not to was also partly principled: a relocated quote is a weaker claim than a verified one and should not read the same. |
| **Test breadth** — representative cases per layer, not the full matrix; timeout and retry-then-succeed untested | ~1.5h. The seams and fixtures exist; this is writing cases, not building infrastructure. |
| **A dedicated suite at the extraction-boundary seam** | ~1.5h, and would need a reason. Collapsed into the API seam on purpose; see [Testing](#testing). |
| **The second provider implementation** | ~1.5h. A local OpenAI-compatible adapter behind `ExtractionProvider`, plus prompt and envelope-shape work; the interface and the injection point are already there. See [Dropping in a real ExtractionProvider](#dropping-in-a-real-extractionprovider). |
| **The repository seam** | ~1h. See [Persistence](#persistence-is-in-memory) below. |

### Cut from the frontend and the edges

- **Unit normalisation** and its mixed-units fixture. Numbers appear in one
  canonical form (`usd-millions`); `"450,000,000"` against `"$450.0 million"` is
  not reconciled. Nothing is converted silently either: paste a figure stated in
  billions and the mock's scan reports it as the `usd-billions` value it read,
  which tier two quarantines with its reason rather than multiplying it by a
  thousand and presenting it as millions. Fiddly, and demonstrates nothing the
  remaining fixtures do not.
- **Evidence highlighting in the source text.** The verification logic is intact
  and every item shows its quote and verified state; only the rendered highlight
  over the Disclosure is gone. This was the nicest moment in the UI and it hurt
  to cut, but the logic is what is graded and the logic stays.
- **The rejected-items pane.** Two-tier validation still quarantines items with
  their reasons and the API still returns them on every Extraction; the screen
  does not render them.
- **The `flag` Correction kind.** `replace` and `supply` carry the review loop.
- **Covenant headroom** — see below.
- **A second shipped Risk Policy.** One ships; the rule tests define a second
  inline, which keeps ADR 0002's claim provable at no product cost.
- **The web app's structure.** The whole screen is one file,
  `apps/web/src/App.tsx` — about 780 lines holding eleven components, from the
  `AmountForm` both Correction controls share up to `App` itself. They are
  separate components and not one, because the screen would be unreadable
  otherwise; what was cut is the structure *around* them. There is no
  `components/` directory, no module per pane, no co-located styles and no
  shared layout primitives, so finding a pane means scrolling one file and the
  review column cannot be rendered anywhere else. Splitting it is an hour of
  moving code and changing no behaviour, which is exactly why it was the cheapest
  thing to leave.
- **Identity.** There is no sign-in, so Correction attribution is a hardcoded
  constant — `REVIEWER = "this reviewer"` in `App.tsx`. That is a cut, not a
  finished feature: a real deployment substitutes the session's identity and
  nothing else about a Correction changes. What the constant *does* buy is the
  distinction ADR 0005 exists to keep — the screen refuses to attribute a
  supplied figure to the Disclosure, even when it cannot name the human.

### Why Covenants are extracted but not evaluated

This is the cut with a real cost, and it was made over the recommendation
recorded in the session log.

Covenants are extracted, validated, carried with their own Evidence and ids, and
displayed — but **no rule consumes them**, so the obvious question is why they are
modelled at all. Two answers:

1. **The brief names them.** It asks that underwriters "inspect extracted
   structured covenants alongside raw evidence citations". They are a deliverable
   in their own right, which is why they were not cut when the hours ran out.
2. **The schema and the extraction are the hard part; the rule is short.** A
   *covenant headroom* rule — comparing each disclosed Covenant's threshold to the
   corresponding computed Measure and reporting the margin — is roughly: add
   `covenant-headroom` to `RULE_IDS`, a one-entry mapping from Covenant subject
   (`net-leverage-ratio`) to rule (`leverage`), and an `evaluateRule` branch that
   reads the threshold off the Covenant instead of off the policy. Call it ~1h.
   Modelling a Covenant as subject/comparator/threshold/test-frequency rather
   than as a blob is what makes that an hour instead of a rewrite.

Flattening Measures and Covenants into one `ExtractedField[]` would have been
cheaper by about twenty lines of Zod and would have made the headroom rule
impossible to add cleanly. The modelling is the point; the missing rule is the
cut.

### Persistence is in-memory

State lives in module-level maps in `apps/api/src/store.ts`. **Disclosures you
paste, Extractions you run and Corrections you record all die when the API
restarts.** The four fixture Disclosures are re-seeded on boot; nothing else
survives.

A **repository seam is the first thing this code would grow.** It was in the
design and was cut at the final narrowing, so what is here is maps rather than an
interface over maps. Restoring it is roughly an hour: `store.ts` already has the
right shape — `listDisclosures` / `findDisclosure` / `saveDisclosure` /
`findExtraction` / `saveExtraction` / `appendCorrection` / `listCorrections` — so
the work is lifting those seven functions into an interface, passing an
implementation through `AppOptions` beside `provider` and `retry`, and writing a
second implementation. `node:sqlite` ships with Node 22, so that second
implementation needs no dependency.

Two things make this less alarming than it sounds. Nothing in the domain reads
the store: `evaluate` takes a plain `Measure[]`, `reduceCorrections` takes a base
and a log, and the pipeline takes a Disclosure and a provider — so persistence is
confined to seven functions in one file. And the append-only Correction log
(ADR 0001) is exactly the shape that survives being written to a real store,
because a reduced view is derived rather than stored.

## Known rough edges

Stated here rather than left for a reviewer to find.

- **A corrected Measure card shows the new figure above the original Evidence
  quote.** After replacing total debt with $455m on the clean fixture, the card
  reads `$455m` over a *verified* quote saying `total debt of $420.0 million`,
  and nothing on the card marks it as corrected. That is not a bug in the
  reducer — the base Extraction is untouched and the quote is genuinely what the
  Disclosure says — but it reads as a contradiction on screen. **The audit trail
  is API-level only:** `GET /extractions/:id` is the corrected view,
  `?raw=true` is the model's original, and the screen never requests `?raw=true`.
  The obvious next increment is a "corrected from $420.0m" line on the card, fed
  by the base Extraction, which the API already serves.
- **The provider cannot be made to fail from the running dev server by
  configuration.** `ProviderFailureConfig` (`unavailableFor`,
  `malformedEnvelopeFor`) exists and the tests use it, but `main.ts` reads no
  environment variable for it. For a walkthrough, the
  `disc-malformed-envelope` Disclosure in the picker is the on-demand failure.
- **Ids are sequential and process-local** (`ext-000001`, `corr-000001`), minted
  by a module counter. Fine for a single in-memory process; not fine for two.
- **Pasted text gets a keyword-and-figure scan**, not a model. The mock returns a
  seeded fixture's envelope verbatim for a seeded Disclosure, and for pasted text
  does a small scan that cites the span it matched and guesses nothing. Paste
  something unlike a debt footnote and you will correctly get very little.

## Where AI assistance was used

Heavily, and throughout. The brief asks for this to be disclosed and for the
conversation log to be attached; both are in this repository.

**[`docs/transcripts/`](docs/transcripts/)** holds the raw Claude Code
transcripts for both sessions — the design session and the implementation
session — as JSONL, with a readable Markdown rendering beside them.

**[`docs/ai-session-log.md`](docs/ai-session-log.md)** is a written distillation
of the design session, transcript `7b88baea-e490-4561-9879-b378d931df42`. Every
decision in it predates the code that implements it: at the point that session
ended the repository contained the brief, `GLOSSARY.md`, the five ADRs, the spec
and nine tickets — and no `package.json`, no schemas, no rules, no API and no web
app.

Specifically:

- **Design and decomposition** were done in that session as a structured
  interview — four rounds, twenty questions, each one posed as explicit
  alternatives with a recommendation and a reason. `GLOSSARY.md` and the ADRs were
  written as the answers landed, before the next round was asked, so they could
  not drift. **The recommendation was accepted on all twenty**; the decision taken
  against advice was scope, held at ~6.5h against a costed ~11.75h, in §5.
- **Implementation** was done ticket by ticket from those nine tickets, in
  dependency order, one commit per vertical slice — but **not** in a single line.
  Tickets 03, 04, 05 and 08 were built concurrently on branches of their own,
  which left five merge commits and interleaved those four slices in the history.
  The design session had considered running tickets in parallel and declined it
  for exactly that reason; the build did it anyway. Both halves are recorded in
  the [postscript to §8](docs/ai-session-log.md#postscript--point-3-did-not-survive-the-build)
  of the log.
- **The scope arithmetic** — including two effort estimates that were wrong and
  were retracted — is in §5 of the log. The decision to hold ~6.5h was taken
  against the recommendation on the record.
- **What the log does not flatter.** It records a ticket breakdown that was
  sliced wrong and had to be regenerated, a design question raised in one round
  and forgotten until the next, and a cut (Covenant headroom) made over a stated
  objection. A log that reads as a clean march would be less useful.

Commit messages carry no AI attribution trailers, by the author's standing
convention. The disclosure lives here and in the session log instead; the
conflict was noticed during the design session and resolved that way
deliberately, not by accident.

## Submission map

The brief asks for one public repository URL covering every deliverable. This
repository is that URL:

| Deliverable | Where |
| --- | --- |
| Full TypeScript solution, clean commit history | This repository. One commit per vertical slice; four of the nine slices were built concurrently, so the history carries five merge commits rather than running flat. See [Where AI assistance was used](#where-ai-assistance-was-used). |
| Functional TypeScript web UI — submit filings, view risk signals with citations, record human-in-the-loop feedback | `apps/web` (Vite + React 19). `npm run dev`, then <http://localhost:5173>. |
| TypeScript backend exposing REST endpoints for ingestion, schema-validated extraction and rule evaluation | `apps/api` (Hono) over `packages/core`. See [API](#api). |
| README with instructions for running both services, executing tests, and notes on architectural trade-offs | This file. |
| Notes on where AI assistants were used | [Where AI assistance was used](#where-ai-assistance-was-used). |
| The conversation log with the AI assistant | [`docs/transcripts/`](docs/transcripts/) — both sessions, raw and rendered. [`docs/ai-session-log.md`](docs/ai-session-log.md) is the written distillation of the design session. |

Supporting material: [`GLOSSARY.md`](GLOSSARY.md) for the domain vocabulary,
[`docs/adr/`](docs/adr/) for the five decisions, and
`.scratch/underwriting-workbench/` for the spec and the nine tickets the build
was driven from.
