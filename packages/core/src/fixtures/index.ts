import type { Disclosure } from "../disclosure.js";

import { cleanDebtSchedule } from "./clean-debt-schedule.js";
import { ebitdaNeverStated } from "./ebitda-never-stated.js";
import type { DisclosureFixture } from "./fixture.js";
import { malformedEnvelope } from "./malformed-envelope.js";
import { quoteAbsentFromSource } from "./quote-absent-from-source.js";

export type { DisclosureFixture } from "./fixture.js";
export { spanOf } from "./fixture.js";
export { MALFORMED_ENVELOPE } from "./malformed-envelope.js";

/**
 * The fixture corpus index. A new case is a new file added to this list: the
 * clean footnote, the disclosure that never states EBITDA, the one whose
 * citation is absent from its source, and the one whose envelope is malformed.
 */
export const disclosureFixtures: readonly DisclosureFixture[] = [
  cleanDebtSchedule,
  ebitdaNeverStated,
  quoteAbsentFromSource,
  malformedEnvelope,
];

export const fixtureDisclosures = (): readonly Disclosure[] =>
  disclosureFixtures.map((fixture) => fixture.disclosure);

export const fixtureEnvelopeFor = (disclosureId: string): unknown =>
  disclosureFixtures.find((fixture) => fixture.disclosure.id === disclosureId)?.envelope;
