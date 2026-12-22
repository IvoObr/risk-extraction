# Rule engine

Status: ready-for-agent
Blocked by: 02, 03

## Goal

Leverage, interest coverage and covenant headroom rules producing three-valued Findings, each recording the policy and threshold that produced it.

## Acceptance criteria

- A rule missing its Measures returns indeterminate naming those Measures, never compliant.
- A Finding states the policy name, version and threshold it used.
- Covenant headroom compares each disclosed Covenant against the Measure it governs and reports the margin.
- A Finding computed from a supplied Measure says so.
- Tested against both policies, at and either side of each threshold.
