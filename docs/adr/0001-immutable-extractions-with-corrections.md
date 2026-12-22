# Extractions are immutable; corrections are appended

An underwriter reviewing an Extraction can change what it says, so we had to
choose between editing the Extraction in place and recording the change
separately. We keep the Extraction exactly as the pipeline produced it and
record each underwriter judgement as a Correction appended to a log; the value a
reviewer sees, and the value rules are evaluated against, is the Extraction with
its Corrections applied over the top.

Editing in place is simpler, but it destroys the pairing of what the model said
with what the human decided. That pairing is the only record of extraction
quality this system produces, and it is also the audit trail: in underwriting,
being able to answer "what did the machine claim, and who overrode it" matters
more than storage simplicity.
