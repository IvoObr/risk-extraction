# 05: Findings under a Risk Policy

**What to build:** Having extracted the numbers, the workbench tells the underwriter what they mean: leverage and interest coverage evaluated against named thresholds, each verdict stating the policy and the threshold that produced it.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A Risk Policy is data, carrying a name and a version, passed into evaluation rather than read from module scope
- [ ] `veritas-standard-v1` ships and is listed by the API
- [ ] Leverage and interest coverage are evaluated and rendered as Findings
- [ ] Every Finding states the policy name, version and threshold that produced it
- [ ] Evaluation is a read: asking twice gives the same answer and stores nothing
- [ ] Both rules are tested at and either side of each threshold
- [ ] Both rules are tested against the shipped policy and a second defined inline in the tests, showing differing thresholds yield differing verdicts over identical Measures
