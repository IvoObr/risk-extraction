import { z } from "zod";

import type { Extraction } from "./extraction.js";
import { MeasureRefSchema } from "./finding.js";
import type { Measure } from "./measure.js";
import { MeasureValueSchema } from "./measure.js";

/**
 * A `supply` Correction: an underwriter asserting a figure the Extraction
 * lacks, so that a rule which could reach no verdict can reach one (ADR 0003).
 *
 * It targets a `MeasureRef` — a kind and a period — rather than an item id,
 * because the item it creates does not exist yet and so has no id to name. That
 * is the same shape an indeterminate Finding lists in `missing`, so the prompt
 * the review pane raises is literally the request the underwriter answers.
 */
const supplyFields = {
  kind: z.literal("supply"),
  target: MeasureRefSchema,
  value: MeasureValueSchema,
  /** Who asserted it: a supplied Measure's Provenance is this, and no Evidence (ADR 0005). */
  suppliedBy: z.string().min(1),
};

/**
 * A `replace` Correction: an underwriter overriding a figure the Extraction
 * already states, because the model read it wrong.
 *
 * It targets an item id minted at extraction time rather than a `MeasureRef`,
 * because the item it corrects already exists and naming it by id is what makes
 * the override unambiguous — two Measures of the same kind and period could not
 * be told apart otherwise. The id also lets the service answer 422 for a target
 * the Extraction does not hold, which a kind-and-period target could not
 * distinguish from a figure that is simply absent.
 *
 * The `flag` kind is cut from scope (spec, "Cut from scope"): `replace` and
 * `supply` carry the review loop.
 */
const replaceFields = {
  kind: z.literal("replace"),
  /** The Measure being overridden, by the id it was minted with. */
  targetId: z.string().min(1),
  value: MeasureValueSchema,
  /** Who overrode it. The item keeps its Provenance; this names the judgement. */
  correctedBy: z.string().min(1),
};

/** What `POST /extractions/:id/corrections` accepts: the judgement, without the bookkeeping. */
export const CorrectionRequestSchema = z.discriminatedUnion("kind", [
  z.strictObject(supplyFields),
  z.strictObject(replaceFields),
]);

export type CorrectionRequest = z.infer<typeof CorrectionRequestSchema>;

const recordFields = {
  id: z.string().min(1),
  extractionId: z.string().min(1),
  recordedAt: z.iso.datetime(),
};

/**
 * A Correction as the log holds it: an underwriter's judgement recorded against
 * one Extraction (GLOSSARY), stamped with when it was recorded and an id of its
 * own.
 *
 * A discriminated union rather than a bag of optional fields: `supply` targets
 * a kind and period and `replace` targets an item id, so no single
 * target field could be typed honestly.
 */
export const CorrectionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...recordFields, ...supplyFields }),
  z.strictObject({ ...recordFields, ...replaceFields }),
]);

export type Correction = z.infer<typeof CorrectionSchema>;

export type SupplyCorrection = Extract<Correction, { kind: "supply" }>;

export type ReplaceCorrection = Extract<Correction, { kind: "replace" }>;

/**
 * The id of the Measure a `supply` creates, derived from the Correction that
 * asserted it rather than minted when the view is built: reducing the same log
 * twice has to yield an identical view, and a freshly minted id would make two
 * reductions differ in the one field a reviewer uses to refer to the figure.
 */
export const suppliedMeasureId = (correctionId: string): string =>
  `${correctionId}-m`;

const suppliedMeasure = (correction: SupplyCorrection): Measure => ({
  id: suppliedMeasureId(correction.id),
  kind: correction.target.kind,
  period: correction.target.period,
  value: correction.value,
  // No Evidence, and not an empty one: a figure a human asserted and a figure
  // the filing stated are different kinds of claim (ADR 0005).
  provenance: { drawnFrom: "underwriter", suppliedBy: correction.suppliedBy },
});

/**
 * Reduces a Correction log over the Extraction it was recorded against,
 * producing the view that is displayed and evaluated (ADR 0001).
 *
 * The base is never mutated and nothing here reads a clock or an id counter, so
 * the reduction is a pure function of its two arguments: replaying the same log
 * over the same base twice yields an identical view, which is what makes an
 * append-only log a safe way to hold an underwriter's judgements. The
 * Extraction the pipeline produced stays retrievable in full (`?raw=true`).
 *
 * The view is an `Extraction` rather than a shape of its own: it is what an
 * underwriter reads and what `evaluate` consumes, and both want exactly the
 * fields an Extraction has.
 */
export const reduceCorrections = (
  base: Extraction,
  corrections: readonly Correction[],
): Extraction => {
  const measures = corrections.reduce<readonly Measure[]>(
    (applied, correction) => {
      switch (correction.kind) {
        case "supply": {
          // A supplied Measure supersedes any Measure already standing for that
          // kind and period: the log is read in order, so the latest judgement is
          // the one in force. In practice an underwriter is only prompted to
          // supply a Measure a rule could not find, so there is usually nothing
          // to supersede; correcting a figure the filing did state is `replace`,
          // which targets the item by id instead.
          const ref = correction.target;

          return [
            ...applied.filter(
              (measure) =>
                !(measure.kind === ref.kind && measure.period === ref.period),
            ),
            suppliedMeasure(correction),
          ];
        }

        case "replace": {
          // Only the value moves. The item keeps its Provenance — the model's
          // claim and the Evidence behind it are what the underwriter is
          // disagreeing with, and discarding them would discard the disagreement
          // (ADR 0001, ADR 0005). The figure the model produced stays retrievable
          // in the base Extraction, which this never writes to.
          //
          // A target the Extraction does not hold changes nothing here: the
          // reduction stays total over any log, and rejecting such a Correction
          // before it is ever appended is the service's job (422).
          return applied.map((measure) =>
            measure.id === correction.targetId
              ? { ...measure, value: correction.value }
              : measure,
          );
        }
      }
    },
    base.measures,
  );

  return { ...base, measures: [...measures] };
};
