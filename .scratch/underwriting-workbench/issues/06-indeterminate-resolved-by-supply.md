# 06: An indeterminate Finding resolved by supplying a Measure

**What to build:** A Disclosure that never states EBITDA cannot support a leverage verdict, and the workbench says so rather than guessing. The underwriter is prompted for the missing figure, supplies it, and watches the Finding resolve to a real verdict — one that records it rests on a figure a human provided, not one the filing stated.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] A rule whose Measures are absent returns indeterminate naming them, never compliant
- [ ] The fixture with no stated EBITDA produces an indeterminate Finding
- [ ] An indeterminate Finding renders as a prompt naming the Measure it could not find
- [ ] An underwriter can supply that Measure from the prompt
- [ ] A supplied Measure appears with underwriter provenance, carries no citation, and says why it has none
- [ ] The Finding re-evaluates to a real verdict on screen, marked as resting on a supplied Measure
- [ ] The base Extraction is never mutated; the view is derived from it plus the Correction log
- [ ] Replaying the same Correction log twice yields an identical view
