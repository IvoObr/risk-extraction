# A Finding can be indeterminate, not just pass or breach

A rule whose Measures are absent from the Disclosure cannot reach a verdict, so
a Finding carries one of three outcomes rather than a boolean: compliant, in
breach, or indeterminate, with an indeterminate Finding naming the Measures it
needed and could not find.

A reader expects a predicate to return a boolean, so the third case needs
justifying. Collapsing it into "pass" reports a borrower as compliant when the
truth is that nothing is known about them, which is the most damaging thing this
system could tell an underwriter; collapsing it into "breach" trains them to
ignore breaches. Keeping it separate also gives the review interface something
actionable to ask for, and a Correction that supplies the missing Measure
resolves the Finding.

An indeterminate Finding therefore states a *cause*, of which absent Measures is
one. The other is a denominator the Disclosure states as zero: the rule still
has nothing to divide by, so the verdict stands, but nothing is missing and the
Finding must not say it is. Reporting that case under `missing` had the review
pane claim a Disclosure did not state a Measure the Extraction was holding, and
offer to supply a figure already on screen. Only the absent-Measures cause names
Measures, so only it can raise that prompt; a zero that is wrong is corrected
with a `replace` against the item, which is the Correction kind for a figure the
Disclosure does state.
