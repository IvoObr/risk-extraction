# 09: README and session log

**What to build:** A reviewer arriving at the repository can clone it, run both services, run the tests, and understand what was built, what was deliberately left out, and why — then read the conversation in which those decisions were made.

**Blocked by:** 03, 04, 07, 08

**Status:** done

- [x] A reader can clone, install, run and test from the README alone
- [x] States the ~13h full design, the ~11.75h narrowing, and that ~6.5h was held deliberately
- [x] Names what was cut from graded material, and what restoring each would take
- [x] Explains why Covenants are extracted but not evaluated
- [x] States the in-memory persistence caveat
- [x] States that UI tests were omitted deliberately, with the reason
- [x] Links the glossary and the decision records
- [x] Discloses where AI assistance was used and links the session log
- [x] The session log shows the design decisions being taken before any code was written
- [x] The log comes from the design session, transcript `7b88baea-e490-4561-9879-b378d931df42`, in this project's Claude Code transcript directory — not from any implementation session
- [x] One repository URL satisfies every deliverable in the brief

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `71166be`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
