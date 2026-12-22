# Validation is two-tier: envelope strictly, items individually

Extraction output is validated in two stages. The envelope must be structurally
valid or the run is retried and then fails. Within a valid envelope, each
Measure and Covenant is validated on its own: those that pass enter the
Extraction, and those that fail are retained separately alongside the reason they
were rejected.

The obvious implementation parses the whole payload in one go and fails if any
part of it is bad, which discards correct extractions because one sibling was
malformed. In a workbench where a human reviews everything anyway, a partial
Extraction with its failures shown is more useful than none, and the rejected
items are themselves a signal about extraction quality. Repairing or coercing bad
values was rejected: it manufactures data that no source supports.
