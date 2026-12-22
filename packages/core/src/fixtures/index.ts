import type { Disclosure } from "../disclosure.js";

import { cleanDebtSchedule } from "./clean-debt-schedule.js";
import type { DisclosureFixture } from "./fixture.js";
import { malformedEnvelope } from "./malformed-envelope.js";
import { quoteAbsentFromSource } from "./quote-absent-from-source.js";

export type { DisclosureFixture } from "./fixture.js";
export { spanOf } from "./fixture.js";
export { MALFORMED_ENVELOPE } from "./malformed-envelope.js";

/**
 * The fixture corpus index. A new case is a new file added to this list:
 * ticket 03 adds the Disclosure whose citation is absent from its source, and
 * ticket 08 the one whose envelope is malformed.
 */
export const disclosureFixtures: readonly DisclosureFixture[] = [
  cleanDebtSchedule,
  quoteAbsentFromSource,
  malformedEnvelope,
];

export const fixtureDisclosures = (): readonly Disclosure[] =>
  disclosureFixtures.map((fixture) => fixture.disclosure);

export const fixtureEnvelopeFor = (disclosureId: string): unknown =>
  disclosureFixtures.find((fixture) => fixture.disclosure.id === disclosureId)?.envelope;
