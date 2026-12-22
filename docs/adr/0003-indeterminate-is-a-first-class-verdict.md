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
