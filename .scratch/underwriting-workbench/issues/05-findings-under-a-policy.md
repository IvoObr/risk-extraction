# 05: Findings under a Risk Policy

**What to build:** Having extracted the numbers, the workbench tells the underwriter what they mean: leverage and interest coverage evaluated against named thresholds, each verdict stating the policy and the threshold that produced it.

**Blocked by:** 02

**Status:** done

- [x] A Risk Policy is data, carrying a name and a version, passed into evaluation rather than read from module scope
- [x] `veritas-standard-v1` ships and is listed by the API
- [x] Leverage and interest coverage are evaluated and rendered as Findings
- [x] Every Finding states the policy name, version and threshold that produced it
- [x] Evaluation is a read: asking twice gives the same answer and stores nothing
- [x] Both rules are tested at and either side of each threshold
- [x] Both rules are tested against the shipped policy and a second defined inline in the tests, showing differing thresholds yield differing verdicts over identical Measures

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `95220ab`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
