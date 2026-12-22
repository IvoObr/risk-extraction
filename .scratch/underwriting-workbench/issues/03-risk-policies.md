# Risk policies

Status: ready-for-agent
Blocked by: 02
Estimate: 0.25h

## Goal

The Risk Policy type and the one shipped policy, `veritas-standard-v1`.

## Acceptance criteria

- A policy is data, holds a name and a version, and is passed into evaluation rather than read from module scope.
- The shipped policy validates against the policy schema.
- Nothing in the type prevents a second policy being added; the rule tests define one inline.
