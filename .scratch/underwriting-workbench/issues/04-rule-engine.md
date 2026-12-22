# Rule engine

Status: ready-for-agent
Blocked by: 02, 03
Estimate: 0.7h

## Goal

Leverage and interest coverage rules producing three-valued Findings, each recording the policy and threshold that produced it. No covenant rule; see 'Cut from scope' in the spec.

## Acceptance criteria

- A rule missing its Measures returns indeterminate naming those Measures, never compliant.
- A Finding states the policy name, version and threshold it used.
- A Finding computed from a supplied Measure says so.
- Each rule is tested at and either side of its threshold.
- Both rules are tested against the shipped policy and against a second policy defined inline, showing differing thresholds yield differing verdicts over identical Measures.
