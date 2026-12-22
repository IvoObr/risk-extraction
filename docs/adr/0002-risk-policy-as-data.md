# Thresholds live in a Risk Policy, not in rule code

Underwriting thresholds such as a maximum Debt-to-EBITDA ratio could be
constants inside each rule. Instead, a rule takes a named, versioned Risk Policy
as an input, and every Finding records which policy and which threshold produced
it.

One policy ships, `veritas-standard-v1`. The rule tests define a second policy
inline as a fixture rather than shipping it as a product concept, which keeps the
claim below provable at no cost to scope.

A reader would reasonably expect the thresholds to be inlined, so the indirection
needs explaining. It buys two things: a Finding becomes self-justifying rather
than a bare verdict, and the rule engine can be tested by running identical
Measures against differing policies, which tests the rule's logic rather than its
hardcoded numbers.
