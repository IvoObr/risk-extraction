# Risk Extraction

The underwriting workbench ingests unstructured corporate financial disclosures,
extracts structured risk data from them, and evaluates that data against
underwriting thresholds for human review.

## Language

### Input

**Disclosure**:
A single piece of unstructured text submitted for analysis, such as a debt
schedule footnote or a passage of earnings commentary.
_Avoid_: filing, document, submission, text

### Extracted data

**Extraction**:
The structured, schema-valid result of running the extraction pipeline once over
one Disclosure.
_Avoid_: result, parse, output, analysis

**Measure**:
An observed financial quantity attributed to a period, such as total debt or
EBITDA.
_Avoid_: metric, figure, value, field

**Covenant**:
An obligation disclosed by the borrower that binds a financial quantity to a
threshold, together with how often compliance is tested.
_Avoid_: term, condition, restriction, clause

**Evidence**:
The passage of a Disclosure that a Measure or Covenant was drawn from, carried
on that item so a reviewer can trace it back to its source.
_Avoid_: citation, quote, source, provenance

### Review

**Correction**:
An underwriter's judgement recorded against one item of an Extraction: replacing
its value, supplying a value the Extraction lacks, or flagging the item as wrong
without offering a replacement.
_Avoid_: edit, fix, override, feedback

**Risk Policy**:
A named, versioned set of underwriting thresholds that an evaluation is run
against.
_Avoid_: ruleset, config, thresholds, limits

**Finding**:
The verdict of one rule evaluated against one Extraction under one Risk Policy.
_Avoid_: risk signal, flag, alert, violation, red flag

**Indeterminate**:
The verdict of a Finding whose rule could not reach a conclusion because the
Measures it depends on were absent, as distinct from a borrower found compliant.
_Avoid_: unknown, n/a, inconclusive, skipped
