# Local llm adapter

Status: ready-for-agent
Blocked by: 07
Estimate: 0.25h

## Goal

A minimal adapter for an OpenAI-compatible local endpoint behind the same interface: a documented stub, present to show the interface carries more than one implementation.

## Acceptance criteria

- Satisfies `ExtractionProvider` with no change to callers.
- Absent configuration selects the mock rather than failing at boot.
- No test in the suite reaches the network.
- README documents pointing it at Ollama or LM Studio, and states it is unexercised.
