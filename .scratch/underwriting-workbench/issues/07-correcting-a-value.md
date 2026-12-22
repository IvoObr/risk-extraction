# 07: Correcting an extracted value

**What to build:** An underwriter who spots a wrong figure replaces it, and the review pane updates — while what the model originally produced stays retrievable, so the pairing of machine claim and human override survives.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] An underwriter can replace the value of an extracted Measure from the review pane
- [ ] The view updates to show the corrected value
- [ ] The model's original output remains retrievable, unchanged
- [ ] A Correction targeting an item that does not exist is rejected with 422
- [ ] The Correction log is only ever appended to
