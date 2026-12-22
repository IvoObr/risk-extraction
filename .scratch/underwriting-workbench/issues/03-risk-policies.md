# Risk policies

Status: ready-for-agent
Blocked by: 02

## Goal

The Risk Policy type and the two shipped policies, `veritas-standard-v1` and `veritas-conservative-v1`, differing only in threshold values.

## Acceptance criteria

- A policy is data, holds a name and a version, and is passed into evaluation rather than read from module scope.
- Both policies validate against the policy schema.
- `GET /policies` has something to return.
