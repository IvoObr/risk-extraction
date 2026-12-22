# A Measure records whether a human or the model produced it

An underwriter resolving an indeterminate Finding supplies a Measure that
appears nowhere in the Disclosure, so a Measure is one of two shapes: drawn from
a Disclosure and carrying the Evidence that supports it, or supplied by an
underwriter and carrying who supplied it instead.

The obvious model is a flat value, with Evidence as an optional field that
happens to be empty for human input. That loses the distinction exactly where it
matters: a figure a human asserted and a figure the filing stated are different
kinds of claim, and a leverage ratio computed from the former should say so.
Encoding it as two shapes rather than an optional field means the distinction
cannot be dropped by accident downstream.
