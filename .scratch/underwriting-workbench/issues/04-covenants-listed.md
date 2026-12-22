# 04: Covenants listed alongside Measures

**What to build:** The Covenants a borrower disclosed appear in the review pane beside the Measures — the obligation, the threshold it binds, and how often compliance is tested — each with the quote it came from.

**Blocked by:** 02

**Status:** done

- [x] Covenants are extracted and validated as a shape distinct from Measures
- [x] Each Covenant records its subject, comparator, threshold and test frequency
- [x] Each Covenant carries Evidence and a stable id, as Measures do
- [x] The clean fixture yields Covenants as well as Measures
- [x] Covenants render in the review pane with their citations
- [x] No rule consumes Covenants, and the README explains why (spec, Cut from scope)

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `e6380b5`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
