# AI session log — designing the Underwriting Workbench

Distilled from the design session held in this repository before any application
code existed: Claude Code transcript `7b88baea-e490-4561-9879-b378d931df42`.

This is a **distillation, not a raw dump**. The session ran to several hundred
transcript records, most of them tool calls reading and writing files. What
follows is the decision record: what was asked, what alternatives were weighed,
what was chosen, and why — in the order it happened, including the places where a
decision was reversed, an estimate was wrong, or a trade-off was taken
reluctantly. Turns are attributed neutrally as **the brief** (the assignment
text), **the user**, and **Claude**.

At the point this session ended, the repository contained the brief, project
instructions, `GLOSSARY.md`, `docs/adr/0001`–`0005`, the spec at
`.scratch/underwriting-workbench/spec.md` and nine tickets. No `package.json`, no
schemas, no rules, no API, no web app. Every decision below therefore predates
the code that implements it.

---

## 0. Where the session started

The user opened with a status question. Claude read the repository and reported:
one commit, three files — the brief, the project instructions, and an
issue-tracker convention. No code.

Claude then proposed a build order and, importantly, an effort allocation: domain
core and extraction boundary first, "the part that gets graded hardest", with the
UI last and thin, because the brief explicitly excuses the UI from being
elaborate. That framing — *spend where the brief says the marks are* — is the one
that governs every scope decision later in the session.

The user did not accept the plan. Instead they invoked a structured interview
(`/grill-with-docs`), which forced the design to be settled as an explicit
decision tree, in rounds, with each answer recorded in `GLOSSARY.md` and in an
ADR where the decision was hard to reverse. Four rounds of questions followed,
twenty questions in all.

---

## 1. Round one — the spine

### What the submission optimises for

**Asked:** treat the brief's "~6h suggested" as a hard cap and ship the thinnest
thing that satisfies every bullet; target ~8h, deep in the domain core and
extraction boundary and thin in the UI; or go large.

**Chosen:** the middle option. Claude's reasoning: "The UI is explicitly excused
from being elaborate, which is the brief telling you where the marks aren't."

**Reluctance to record:** the ~8h figure was wrong, and Claude later had to
retract it twice. See §5.

### Measures and Covenants: one shape or two

**Asked:** the brief is loose with language — it calls the input a disclosure, a
filing, a document, and earnings commentary; it calls the output risk metrics,
structured covenants, risk signals. Does an Extraction hold one kind of thing or
two?

**Alternatives:** a single flat `ExtractedField[]`, or two distinct shapes within
one Extraction.

**Chosen:** two shapes. A Measure has a value, a unit and a period; a Covenant has
a subject, a comparator, a threshold and a test frequency. Claude's argument was
that flattening them "is the modeling mistake a sharp reviewer pounces on", and
that the cost is "maybe twenty extra lines of Zod".

This round also fixed the canonical vocabulary — Disclosure, Extraction, Measure,
Covenant, Evidence, Finding — against the brief's synonyms. `GLOSSARY.md` was
written at this point, with an `_Avoid_` list per term precisely because the
brief's own language was inconsistent.

### Thresholds: constants or data

**Asked:** should a maximum Debt-to-EBITDA ratio be a constant inside the rule, or
should rules take a named, versioned Risk Policy as input?

**Chosen:** data. Recorded as **ADR 0002**. The reasoning was auditability plus
testability in one move:

> A Finding that reads "breach: Debt-to-EBITDA 5.0x exceeds 4.0x (policy:
> `veritas-standard-v1`)" is auditable; one that reads "breach: leverage too high"
> is not.

and, separately, that the rule engine becomes testable by feeding identical
Measures to two policies and asserting different verdicts — which tests the
rule's logic rather than its hardcoded numbers.

### What underwriter feedback actually does

**Asked:** the brief says underwriters "flag or correct inaccurate extractions".
Three readings were put up:

- **(a) Audit log only** — Corrections are recorded, nothing recomputes. Cheapest,
  and described in the session as "slightly dishonest: the UI shows a wrong number
  next to the underwriter's note saying it's wrong."
- **(b) Mutate in place** — simple, but destroys the record of what the model
  originally said.
- **(c) Immutable Extraction plus append-only Corrections** — the view displayed
  and evaluated is base plus applied Corrections.

**Chosen:** (c), recorded as **ADR 0001**. The argument was that it is "barely
more code than (b) — a reducer over an event list" and that the pairing of model
claim with human judgement "is the training signal, the accuracy metric, and the
audit trail all at once."

### Provider posture

**Asked:** the brief forbids requiring a paid API. What ships behind the
`ExtractionProvider` interface?

**Chosen at the time:** a fixture-backed mock as the default *plus* a thin adapter
against a local OpenAI-compatible endpoint, documented but never required and
never in CI. The reasoning: "two implementations is the only proof an interface
isn't decoration."

**Later reversed.** The second implementation was first trimmed to a ~25-line
documented stub, then cut entirely. The shipped design has the interface and the
mock alone. See §5.

The user accepted all five recommendations (`1b, 2 yes, 3 yes, 4c, 5b`).
`GLOSSARY.md` and ADRs 0001 and 0002 were committed before round two was asked —
deliberately, "before they drift".

---

## 2. Round two — anchoring, failure, and the third verdict

### Repository shape

**Chosen:** npm workspaces — `packages/core` consumed by `apps/api` and
`apps/web`. The alternative of a single Next.js app was rejected on the grounds
that it "collapses the two services the brief asks for into one and makes 'a
backend service exposing REST endpoints' harder to point at".

### Persistence

**Asked:** in-memory maps behind a repository interface; `node:sqlite`; or
Postgres with Docker Compose.

**Chosen:** in-memory, with the honest caveat stated: Corrections die on restart,
and the README says so. Claude explicitly offered SQLite as "a genuine option now
that SQLite ships with Node" and the user declined it.

**Partially reversed later:** the repository *interface* was also cut at the final
narrowing, leaving module-level maps. See §5.

### How Evidence is anchored

**Asked:** verbatim quote alone; quote plus character offsets with the boundary
asserting the text at those offsets equals the quote; or chunking the Disclosure
into numbered spans at ingest.

**Chosen:** quote plus offsets, *with the assertion*. This was argued as the
strongest single mechanism in the design:

> if `disclosure.slice(start, end) !== quote`, the model has cited text that isn't
> there, and you've caught a hallucination mechanically rather than hoping a human
> spots it.

**Recommended at the time, and later cut:** on a failed check, search the
Disclosure to relocate the quote, and only mark it unverified if that also fails.
The shipped design does no relocation — a mismatch marks the Evidence unverified
and keeps the item. See §5.

### Two-tier validation

**Asked:** the provider returns six Measures and one has `"approximately 90"`
where a number belongs. Fail the whole run; validate the envelope strictly but
each item individually, quarantining failures with their reason; or coerce and
repair.

**Chosen:** two-tier, recorded as **ADR 0004**. Against all-or-nothing: it "throws
away five good extractions because of one bad one, which in a human-in-the-loop
tool is exactly backwards". Against coercion, bluntly: "that is how you silently
invent data."

### Indeterminate as a first-class verdict

**Asked:** if EBITDA never appears in the Disclosure, Debt-to-EBITDA is not
computable. Treat it as a pass, a breach, or a third verdict naming the Measures
it could not find?

**Chosen:** the third verdict, recorded as **ADR 0003**. Reporting a pass "tells an
underwriter a loan is fine when you simply don't know, which is the single worst
failure mode this system could have"; reporting a breach "cries wolf".

The payoff noted at the time became the product's headline flow: an indeterminate
Finding renders as a prompt, a Correction *supplies* the missing Measure rather
than replacing one, and the Finding resolves in front of the reviewer. This is the
reason `Correction` was widened in the glossary from "replace a value" to "replace
or supply" in the same round.

Accepted as recommended (`6a, 7a, 8b, 9b, 10c`); ADRs 0003 and 0004 written
immediately.

---

## 3. Round three — the wire, the fixtures, and the tests

### Transport and which failures are HTTP failures

tRPC versus REST was treated as the smaller half of the question. The larger half
was the status taxonomy, and it follows directly from two-tier validation: an
Extraction with quarantined items is a *success* carrying rejected data, not an
error.

**Chosen:** REST, with 400 for input failing schema validation, 404 for an unknown
Disclosure, 422 for a Correction targeting an item that does not exist, 502 for a
provider that failed every attempt, and 200 for anything the pipeline actually
produced. Error bodies in one shape, `{ error: { code, message, details? } }`,
defined as a schema in `core` so the client parses failures as strictly as
successes.

REST was preferred over tRPC because "tRPC makes the service inseparable from its
TypeScript client", and because importing the same schemas on both sides and
parsing responses client-side "is strictly more honest than tRPC's inference,
because it actually validates at runtime instead of asserting at compile time".

### The fixture corpus

**Proposed:** six Disclosures, chosen adversarially — a clean debt-schedule
footnote; one where EBITDA is never stated; a Covenant-only passage; one with
mixed units (`"$450.0 million"` against `"450,000,000"`); one citing a quote
absent from the source; and one returning a malformed envelope. Failure injection
deterministic from a seed plus config, "so tests reproduce exactly, and so you can
force a failure live in the UI".

The stated principle: "Random failure in a demo is a liability; a failure you can
summon on command is a feature."

**Later reduced to four.** The mixed-units and Covenant-only fixtures went in the
first narrowing. See §5.

### What the tests are obliged to cover

**Chosen at the time:** three layers — unit tests on `core`, a dedicated suite at
the extraction boundary, and API contract tests through in-process injection with
no port bound. No UI tests, with the omission stated in the README, because "an
unexplained gap reads as an oversight, a declared one reads as judgement".

**Later reversed to two seams.** See §6.

### Request state in the web app

**Asked:** TanStack Query, or plain `fetch` behind a small hook with an explicit
`idle | loading | success | error` union.

**Chosen:** the hand-rolled union. "TanStack Query is what you'd reach for in
production, but here the loading and error states *are* the thing being assessed,
and handling them explicitly demonstrates the discipline rather than delegating it
to a library the reviewer then has to take on trust."

### Delivery, and a conflict flagged rather than resolved silently

**Chosen:** one public repository; this session committed at
`docs/ai-session-log.md` and linked from the README, so a single URL satisfies the
whole submission.

Claude flagged a possible conflict here rather than acting on it: the user's global
commit convention strips AI attribution from commit messages, while the brief asks
for AI usage to be disclosed. The resolution — disclosure belongs in the README
and this log, not in commit trailers — was put to the user as a reversal that
should not be made silently. The user left the convention as it was.

---

## 4. Round four — the gaps round three left

Claude opened round four by naming its own omission: the question of whether
disclosed Covenants are ever *used* "I raised in round 2 and then dropped, which
was a mistake, because it decides whether modeling Covenant separately was worth
anything."

### Covenant headroom

**Proposed:** a third rule comparing each disclosed Covenant's threshold against
the corresponding Measure and reporting the margin, plus two shipped Risk
Policies.

**Argued for on the grounds that** without it "Covenant is extracted and then
displayed and never *used*, and the first thing a sharp reviewer asks is why you
bothered modelling it."

**Accepted here, cut later, and cut over Claude's objection.** See §5 — this is
the one cut the session records as having a real cost.

### How a Correction addresses what it corrects

**Asked:** JSON paths into the Extraction (`measures[2].value`), or stable item ids
minted at extraction time.

**Chosen:** ids — paths "break the moment the shape shifts and they make the
correction log unreadable six months later". The wrinkle, surfaced in the same
breath: a Correction that *supplies* a missing Measure has no item to point at, so
the kinds are not symmetrical. `supply` targets a Measure kind and period instead.
Modelling that as a different shape rather than a nullable id was called "the
honest option — they genuinely are different acts".

Three kinds were specified at this point: `replace`, `supply`, `flag`. The `flag`
kind was cut at the final narrowing and removed from the glossary.

### Retry policy

**Proposed:** max three attempts, exponential backoff from ~150ms with jitter,
bounded by a total deadline of ~10s, firing on transient provider errors, timeouts
and invalid envelopes; item-level rejections never retry. Plus early-stop: "an
invalid envelope that fails identically twice is deterministic, not transient, so
stop early rather than burning the third attempt."

**Accepted here; reduced to three attempts with a fixed delay at the final
narrowing.** Backoff, jitter, the deadline and early-stop were all cut. The README
names them as the obvious next increment.

### Provenance on the Measure

**Asked:** what Evidence does an underwriter-supplied Measure carry? Claude noted
it "falls out of Q10 and I don't think it has an obvious answer."

**Alternatives:** a flat value with Evidence as an optional field that happens to
be empty for human input, or a union of two shapes — extracted (carrying Evidence)
and supplied (carrying who supplied it, and no Evidence).

**Chosen:** the union, recorded as **ADR 0005**. The optional field "loses the
distinction exactly where it matters: a figure a human asserted and a figure the
filing stated are different kinds of claim." Encoding it as two shapes "means the
distinction cannot be dropped by accident downstream".

### Endpoints, and which operations are reads

**Chosen:** the eight-endpoint surface in the spec. The deliberate distinction:
extraction is slow, non-deterministic and creates state, so it is a POST that
mints a resource; evaluation is a pure function of the Extraction view and a Risk
Policy, so it is a GET with the policy as a query parameter.

`GET /extractions/:id?raw=true` was added for a specific reason: it "makes ADR 0001
demonstrable rather than merely claimed — a reviewer can see the model's untouched
output next to the corrected view."

With that the frontier was empty and Claude read the whole design back in one
piece, naming the through-line it had converged on: **a verdict in this system can
always explain itself** — verified Evidence, then Provenance, then immutable
Extractions with appended Corrections, then policy-as-data with three-valued
Findings, composing into one demo gesture.

---

## 5. The scope arithmetic — three figures, two of them wrong

This is the least flattering part of the session and the most useful.

**First figure: ~8h.** Set in round one, never reconciled against anything.

**Second figure: 13–14h.** When the design was read back, Claude flagged "the 8h
target is optimistic for 18 tickets" and gave an honest estimate of 10–12h. The
user asked directly: "if you think the work is too much, can we narrow down the
scope? Is this reasonable?" Claude's answer opened by retracting its own number:
"my 8h figure was wrong, which is worth correcting before you plan around it.
Costed per ticket, the design as written is **13–14h**, not 8."

A first narrowing was proposed, with the cuts falling deliberately on the frontend
and the edges rather than the spine, because all four things the brief names as
graded — disciplined error handling, clean domain decomposition, extraction tests,
API contract tests — are backend:

- Cut cleanly: unit normalisation and its mixed-units fixture; six fixtures down to
  four; the Evidence highlighting pane down to inline quotes under each item. The
  last of these was recorded as hurting — "the highlight is the nicest moment in
  the UI" — but survivable, because the verification logic is what is graded and it
  stays intact.
- Trimmed rather than removed: the local-LLM adapter down to a documented stub;
  Covenant headroom down to net leverage only, a one-entry mapping table.
- Explicitly not touched: two-tier validation, the retry policy, the contract
  tests, both Risk Policies, the Correction reducer.

That landed at ~9h, with the note: "I don't think [6h] is achievable for anything
that satisfies the brief's own criteria, and I'd rather say that than quietly ship
something thin and call it 6."

**Third figure, and the correction that mattered: ~11.75h.** The user chose a
leaner option labelled "~6.5h". Claude applied the cuts, then stopped before any
code was written to retract the label:

> I totalled the ticket estimates and the lean build comes to **11.75h**, not 6.5h.
> The 6.5 figure was a headline number I never reconciled against the per-ticket
> costing, and it doesn't survive the arithmetic.

The reason the cuts saved so little: roughly 7 of the 11.75 hours sat in material
the brief explicitly grades, and neither narrowing had touched it, by design. With
the skeleton and docs that nothing can remove, the floor was "~8.5h whatever
happens to the UI". Both earlier labels were optimistic against the same numbers.

Three honest options were put: accept ~11.75h; cut to the ~8.5h floor by
collapsing the web app to one component, dropping the repository abstraction for
module-level maps and folding the contract tests in; or hold ~6.5h, reachable
"only by cutting graded material". Claude advised against the third.

**The user chose ~6.5h.** That decision is recorded as the user's, taken with the
cost stated: it cuts into material the brief names as separating high-performing
submissions.

Having re-read the brief, Claude held one line against the cut: **Covenants stay.**
The brief asks underwriters to "inspect extracted structured covenants alongside
raw evidence citations", so they are a named deliverable even though no rule
consumes them — which constrained where the remaining hours could come from.

Two things were taken reluctantly:

- **Covenant headroom.** Cut over Claude's stated objection: "I think dropping
  covenant headroom costs more than it saves — it's the rule that makes extracting
  Covenants worth doing, and a reviewer will likely ask why you modelled them and
  then didn't use them." The agreed mitigation is that the README answers the
  question directly — the schema and the extraction are the hard part, the rule is
  a short addition on top — rather than leaving a reviewer to wonder.
- **The second shipped Risk Policy.** Replaced by a free win: ship one policy, and
  have the rule tests define a second inline as a fixture. "That costs nothing in
  product scope and keeps ADR 0002's claim provable — identical Measures, different
  thresholds, different verdicts." ADR 0002 was amended to say so.

Cut from graded material, all recorded in the spec and destined for the README:
retry sophistication, Evidence relocation, test breadth, the dedicated
extraction-boundary suite, the second provider implementation, and the repository
seam.

Claude stopped shaving at **6.70h across 13 tickets**, explicitly: "further cuts
would be smaller than the error in my own estimates."

---

## 6. Two test seams, not three

Late in the session the user asked for the plan to be checked against the skills
that were supposed to have produced it. Two defects came back, and both were
Claude's.

**The second defect first, because it changed the design.** The three-layer test
plan from round three was reduced to two seams: unit tests on the pure logic — the
rule engine, the Correction reducer, Evidence verification — and everything else
through the API seam in-process. The dedicated suite at the extraction boundary was
collapsed into the API seam, on the grounds that the mock's failure injection is
configurable from outside, so the endpoints that drive the pipeline can exercise
its failure paths. The principle recorded in the spec: "The highest seam that can
answer a question is the one that answers it, and the fewer seams the better."

The collapsed suite is listed under *Cut from scope* rather than presented as a
simplification. One consequence worth knowing: the API seam tests cover 200, 400
and 502; the 422 path remains in the status taxonomy but not in the test list.

> _Added after the build, not part of the session:_ ticket 07 needed the 422
> assertion anyway, so the shipped suite does cover it. The plan is recorded
> above as it stood when the session ended.

This decision was also written into the project instructions so that later
sessions would not each re-guess the seams — and deliberately written *without*
ticket numbers, since the tickets were about to be renumbered.

---

## 7. The tickets were sliced wrong, and re-cut

**The first defect:** the original 13 tickets were sliced horizontally — "the
schema layer", "the API layer" — where the ticketing skill requires vertical
tracer bullets, each independently demoable. Claude had hand-rolled them instead of
using the skill that existed to produce them.

The fix was deliberately *not* to hand-roll a second time. The spec was left alone
— "it's the ticket layer that's wrong" — and the tickets were regenerated from it,
with two things held: the ~6.5h budget, and the `## Cut from scope` section, on
the grounds that a fresh reading of the spec alone "will happily re-expand the
work we spent three rounds cutting".

The re-cut produced eight vertical slices. The user pushed back on one: the walking
skeleton at ~1.3h was too big. Claude split it, keeping the split vertical — by how
much of the citation story each slice tells, not by layer:

- **02. Pick a Disclosure, see Measures extracted** — Evidence is the quote alone,
  but `Measure` lands as the Provenance union from the start, so nothing is
  reshaped later.
- **03. Evidence verified against the source** — offsets arrive, the boundary
  asserts the text at them equals the quote, and the absent-quote fixture arrives
  with it.

Nine tickets, ~6.75h, in dependency order:

```
01 ──> 02 ──┬──> 03  (evidence verified)
            ├──> 04  (covenants)
            ├──> 05 ──> 06 ──> 07  (findings → supply → correct)
            └──> 08  (failure paths)
                      03,04,07,08 ──> 09  (docs)
```

The frontier after ticket 02 is four wide, where the horizontal breakdown had been
a near-linear chain.

---

## 8. How the build was to be driven

The user's plan was one ticket per session with a clear in between. Claude agreed
in spirit and flagged three things:

1. **A cleared session starts blind.** It loads the project instructions but not
   the spec, the glossary or the ADRs — so a ticket saying "Measure as a Provenance
   discriminated union" arrives with no definition of Provenance in scope. Fixed by
   adding a pointer block to the project instructions, which every session loads.
2. **Clearing fragments this log, which is a deliverable.** Nothing is lost, but
   the design decisions are all in *this* session; the implementation sessions
   would mostly be "wrote the thing the ticket said". Hence ticket 09 names this
   transcript id explicitly, so that nine clears later nothing has to guess which
   of several transcripts was the design one.
3. **Running every ticket in parallel was considered and declined.** The
   orchestrating skill would have run the graph in waves and finished sooner, but
   the brief asks for a clean commit history, the spec commits to one commit per
   vertical slice, and a merger subagent per ticket produces a branchy history
   instead. Secondary reasons: four parallel agents would all be editing the same
   single React component, and the per-slice checkpoint would be lost — if ticket
   02 named things off-glossary, four downstream agents would inherit it before any
   review saw it.

The session ends there, with the design written down and no code written. What the
transcript records as still outstanding at that moment: a retrospective on the two
defects above, which the user had not yet run.

### Postscript — point 3 did not survive the build

**Not part of the design session.** Added after the implementation session,
because point 3 records a decision the build reversed within the hour, and a log
that preserved only the intention would be worse than no log at all.

Tickets 01 and 02 were dispatched one at a time. Then four went out together:

    10:51:56  ticket 01
    10:59:02  ticket 02
    11:14:36  ticket 03  ┐
    11:14:54  ticket 04  │  four agents, all dispatched inside 58 seconds
    11:15:13  ticket 05  │
    11:15:34  ticket 08  ┘
    11:28:35  merge tickets 05 and 08
    11:33:30  ticket 06
    11:46:21  ticket 07
    11:57:59  ticket 09

Both consequences point 3 predicted duly arrived.

The wave left three ticket branches — `ticket/03-evidence-verified`,
`ticket/05-findings-under-a-policy`, `ticket/08-failure-paths` — and five merge
commits reconciling them, so the slices from that wave land interleaved rather
than in ticket order. `git log --graph` shows it plainly: 47 commits, of which 37
are on the first-parent spine. The spec's "commits per vertical slice, following
the ticket order" holds for the slices themselves and not for the order they
appear in.

And all four agents did reach for the same React component. Every one of the five
merges touches `apps/web/src/App.tsx`, alongside `extraction.ts`, `pipeline.ts`
and the core's barrel file — the three fan-in merges exist specifically to carry
ticket 04's Covenants work into the three branches running beside it.

Nothing broke as a result: the slices are intact and the suite is green. What was
lost is the clean spine, which is the thing point 3 was protecting.

---

## What this log is evidence of

Every load-bearing decision in the shipped system — immutable Extractions,
policy-as-data, indeterminate as a verdict, two-tier validation, Provenance as a
union, Evidence verification, the two test seams — was settled, argued against an
alternative, and written into `GLOSSARY.md` or an ADR **before** the first line of
application code. The five ADRs are the durable form of those decisions; this log
is the reasoning behind them, including the parts that went wrong: an effort
estimate retracted twice, a ticket breakdown that had to be thrown away and
regenerated, a design question raised in one round and forgotten until the next,
and a scope decision taken against Claude's own recommendation with the cost
recorded rather than smoothed over.
