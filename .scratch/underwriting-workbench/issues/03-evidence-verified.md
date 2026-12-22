# 03: Evidence verified against the source

**What to build:** An underwriter can tell, per item, whether the citation behind it is real. Evidence carries the exact span it came from, and the system checks the Disclosure actually says that at that position. A citation that cannot be confirmed is shown as unverified rather than quietly trusted or silently dropped.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Evidence carries a verbatim quote plus the character offsets it occupies in the Disclosure
- [ ] Evidence whose offsets match the source text is marked verified
- [ ] Evidence whose offsets do not match is marked unverified, and the item is kept rather than dropped
- [ ] Offsets falling outside the Disclosure are handled without throwing
- [ ] A fixture citing a quote absent from its source exists and exercises this path
- [ ] The review pane distinguishes verified from unverified citations at a glance
- [ ] No attempt is made to relocate a misplaced quote (spec, Cut from scope)
