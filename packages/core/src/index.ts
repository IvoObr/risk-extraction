export { CreateDisclosureSchema, DisclosureSchema, createDisclosure } from "./disclosure.js";
export type { CreateDisclosure, Disclosure } from "./disclosure.js";

export { EvidenceSchema } from "./evidence.js";
export type { Evidence } from "./evidence.js";

export { ApiErrorCodeSchema, ApiErrorSchema, apiError, validationDetails } from "./errors.js";
export type { ApiError, ApiErrorCode } from "./errors.js";

export {
  ENVELOPE_SCHEMA_VERSION,
  ExtractedMeasureItemSchema,
  ExtractionEnvelopeSchema,
  ExtractionSchema,
  QUARANTINED_ITEM_KINDS,
  QuarantinedItemKindSchema,
  QuarantinedItemSchema,
  measureItemId,
  parseEnvelope,
  validateItem,
  validateMeasureItem,
} from "./extraction.js";
export type {
  ExtractedMeasureItem,
  Extraction,
  ExtractionEnvelope,
  ItemValidation,
  QuarantinedItem,
  QuarantinedItemKind,
} from "./extraction.js";

export { InvalidEnvelopeError, ProviderUnavailableError } from "./extraction-provider.js";
export type {
  ExtractionProvider,
  ExtractionProviderConfig,
  ExtractionRequest,
  ProviderFailureConfig,
} from "./extraction-provider.js";

export {
  DEFAULT_PROVIDER_CONFIG,
  FIXTURE_PROVIDER_NAME,
  createFixtureExtractionProvider,
} from "./fixture-extraction-provider.js";

export { disclosureFixtures, fixtureDisclosures, fixtureEnvelopeFor, spanOf } from "./fixtures/index.js";
export type { DisclosureFixture } from "./fixtures/index.js";

export { mintId } from "./ids.js";

export {
  MEASURE_KINDS,
  MEASURE_UNIT,
  MeasureKindSchema,
  MeasureSchema,
  MeasureValueSchema,
  PeriodSchema,
  ProvenanceSchema,
} from "./measure.js";
export type {
  ExtractedProvenance,
  Measure,
  MeasureKind,
  MeasureValue,
  Period,
  Provenance,
  SuppliedProvenance,
} from "./measure.js";

export { runExtraction } from "./pipeline.js";
export type { RunExtractionOptions } from "./pipeline.js";

export { DEFAULT_RETRY_POLICY, isTransient, sleep } from "./retry.js";
export type { RetryPolicy } from "./retry.js";

export { seededDraw, seededLatencyMs } from "./seeded-random.js";
export type { LatencyRange } from "./seeded-random.js";
