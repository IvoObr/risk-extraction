# Fintech Credit Risk Extraction & Underwriting Workbench

_For: Ivo Obretenov_

_Language: TypeScript • Due in 7 days • Suggested time: ~6h_

## Overview
At Veritas Credit, senior commercial underwriters analyze quarterly financial filings, balance sheets, and earnings disclosures to assess corporate loan covenants and liquidity risks. Currently, underwriters spend hours manually copying unstructured disclosures into spreadsheets, leading to turnaround delays and elevated risk when contingent liabilities or restrictive covenants are buried in footnotes. You have been tasked with building an AI-assisted Underwriting Workbench that ingests corporate financial disclosures, extracts structured risk metrics, checks financial health rules, and presents findings in a human-in-the-loop review interface.

You will build a full-stack TypeScript application composed of a backend service and an interactive web frontend. The backend must accept unstructured financial text disclosures (such as debt schedule footnotes or earnings commentary), invoke an extraction pipeline with strict schema enforcement (using an LLM client or an included deterministic mock provider with realistic latency/failures), and execute deterministic risk rule checks (such as Debt-to-EBITDA thresholds and interest coverage red flags). Under no circumstances are paid API services required—your architecture should support local/free model endpoints or offline fixture-based execution seamlessly.

The frontend does not need to be visually elaborate, but it must be functional and demonstrate the core underwriting workflow. Underwriters should be able to select or paste a disclosure sample, trigger the analysis, inspect extracted structured covenants alongside raw evidence citations, and flag or correct inaccurate extractions. High-performing submissions will demonstrate disciplined error handling, clean domain decomposition, and automated tests for both the extraction logic and API contracts.

## Deliverables
- A single public GitHub repository or GitHub Gist URL containing the full TypeScript solution with clean commit history.
- A functional TypeScript web UI (e.g., React, Next.js, or Vite-based) allowing underwriters to submit text filings, view extracted risk signals with citations, and record human-in-the-loop validation feedback.
- A TypeScript backend service exposing REST or RPC endpoints for document ingestion, structured schema-validated extraction, and rule evaluation.
- A comprehensive README.md with clear instructions for running both services locally, executing tests, and notes on architectural trade-offs.

## Suggested tools / libraries
- TypeScript / Node.js or Bun
- React or Next.js with Vite
- Tailwind CSS or plain CSS
- Zod for schema definitions and runtime validation
- Fastify, Express, or Hono for backend routing
- Vitest or Jest for testing
- Vercel AI SDK, LangChain.js, or mock provider implementation

## On AI assistants & follow-up
- We encourage the use of AI coding assistants (such as Copilot, Claude, or ChatGPT) as you would in your normal workflow; please include a brief section in your README noting where and how they were utilized.
- You need to attach the conversation log with your AI assistant to demonstrate your prompting and problem-decomposition strategies.
- Be prepared to walk through your design decisions, code organization, and verification trade-offs during the subsequent technical round.

## How to submit
Reply to this email with **one** public GitHub repository or gist URL containing your solution.

<!-- AI-EVALUATOR:PRESCREEN-META {"language":"TypeScript","dueDays":7,"timeBudgetHours":6} -->