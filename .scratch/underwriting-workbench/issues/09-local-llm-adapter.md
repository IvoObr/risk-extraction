# Local llm adapter

Status: ready-for-agent
Blocked by: 07

## Goal

An adapter for an OpenAI-compatible local endpoint behind the same interface. Optional at runtime, never used by tests.

## Acceptance criteria

- Satisfies `ExtractionProvider` with no change to callers.
- Absent configuration selects the mock rather than failing at boot.
- No test in the suite reaches the network.
- README documents pointing it at Ollama or LM Studio.
