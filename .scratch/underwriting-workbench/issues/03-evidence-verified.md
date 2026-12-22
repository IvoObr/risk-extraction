# 03: Evidence verified against the source

**What to build:** An underwriter can tell, per item, whether the citation behind it is real. Evidence carries the exact span it came from, and the system checks the Disclosure actually says that at that position. A citation that cannot be confirmed is shown as unverified rather than quietly trusted or silently dropped.

**Blocked by:** 02

**Status:** done

- [x] Evidence carries a verbatim quote plus the character offsets it occupies in the Disclosure
- [x] Evidence whose offsets match the source text is marked verified
- [x] Evidence whose offsets do not match is marked unverified, and the item is kept rather than dropped
- [x] Offsets falling outside the Disclosure are handled without throwing
- [x] A fixture citing a quote absent from its source exists and exercises this path
- [x] The review pane distinguishes verified from unverified citations at a glance
- [x] No attempt is made to relocate a misplaced quote (spec, Cut from scope)

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `51687b5`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
