# 07: Correcting an extracted value

**What to build:** An underwriter who spots a wrong figure replaces it, and the review pane updates — while what the model originally produced stays retrievable, so the pairing of machine claim and human override survives.

**Blocked by:** 06

**Status:** done

- [x] An underwriter can replace the value of an extracted Measure from the review pane
- [x] The view updates to show the corrected value
- [x] The model's original output remains retrievable, unchanged
- [x] A Correction targeting an item that does not exist is rejected with 422
- [x] The Correction log is only ever appended to

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `f5cc330`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
