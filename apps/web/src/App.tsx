import type {
  Covenant,
  Disclosure,
  Evidence,
  EvidenceMismatchReason,
  Extraction,
  Finding,
  IndeterminateCause,
  Measure,
  MeasureRef,
} from "@workbench/core";
import { RULES, restsOnSuppliedMeasure } from "@workbench/core";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  analyse,
  fetchDisclosures,
  fetchExtraction,
  fetchFindings,
  replaceMeasure,
  supplyMeasure,
} from "./api.js";
import type { RequestState } from "./useRequest.js";
import { useRequest } from "./useRequest.js";

const MEASURE_LABELS: Record<Measure["kind"], string> = {
  "total-debt": "Total debt",
  ebitda: "EBITDA",
  "interest-expense": "Interest expense",
};

const COVENANT_LABELS: Record<Covenant["subject"], string> = {
  "net-leverage-ratio": "Net leverage ratio",
  "interest-coverage-ratio": "Interest coverage ratio",
};

// Read as the obligation, not as the schema: a ceiling and a floor.
const COMPARATOR_LABELS: Record<Covenant["comparator"], string> = {
  "at-most": "no more than",
  "at-least": "at least",
};

const FREQUENCY_LABELS: Record<Covenant["testedEvery"], string> = {
  quarterly: "Tested quarterly",
  "semi-annually": "Tested semi-annually",
  annually: "Tested annually",
};

const formatAmount = (measure: Measure): string =>
  `$${measure.value.amount.toLocaleString("en-US", { maximumFractionDigits: 1 })}m`;

const MISMATCH_LABELS: Record<EvidenceMismatchReason, string> = {
  "offsets-outside-disclosure":
    "the cited characters fall outside this disclosure",
  "quote-not-at-offsets":
    "the disclosure does not say this at the cited characters",
};

/**
 * The Evidence behind any extracted item — a Measure or a Covenant — with its
 * verified state said rather than implied: an
 * underwriter reading down the pane has to be able to tell a citation that was
 * confirmed against the source from one that was not, without opening anything.
 * The state is carried by the badge's words as well as the colour, so it does
 * not depend on seeing the difference between two greys.
 *
 * An unverified quote is shown as the extraction stated it, at the offsets it
 * stated. Searching the source for where the quote really sits is cut from
 * scope (spec, Cut from scope), so there is no relocation to render.
 */
export const EvidenceBlock = ({ evidence }: { evidence: Evidence }) => {
  const { verification } = evidence;

  return (
    <figure
      className={
        verification.verified
          ? "evidence is-verified"
          : "evidence is-unverified"
      }
    >
      <blockquote>{evidence.quote}</blockquote>
      <figcaption>
        <span className="evidence-state">
          {verification.verified ? "Verified" : "Unverified"}
        </span>{" "}
        characters {evidence.startOffset}–{evidence.endOffset}
        {verification.verified ? null : (
          <> · {MISMATCH_LABELS[verification.reason]}</>
        )}
      </figcaption>
    </figure>
  );
};

/**
 * Who a Correction is attributed to. There is no sign-in in this workbench, so
 * the screen cannot name the person at it; what it can do is refuse to
 * attribute the judgement to the disclosure, which is the distinction ADR 0005
 * exists to keep. A real deployment replaces this with the session's identity
 * and nothing else about the Correction changes.
 */
const REVIEWER = "this reviewer";

/**
 * The form both Correction controls are: one figure in $m, one button, and the
 * failure reported against the control the underwriter used rather than left to
 * go stale somewhere else on the screen. `supply` and `replace` differ in what
 * they target and in nothing a reviewer types, so they share this.
 */
const AmountForm = ({
  label,
  placeholder,
  submitLabel,
  busyLabel,
  record,
}: {
  label: string;
  placeholder: string;
  submitLabel: string;
  busyLabel: string;
  record: (amount: number) => Promise<void>;
}) => {
  const [amount, setAmount] = useState("");

  const correction = useRequest(record);

  const parsedAmount = Number(amount);
  const isUsable = amount.trim() !== "" && Number.isFinite(parsedAmount);

  return (
    <form
      className="correction-control"
      onSubmit={(event) => {
        event.preventDefault();

        if (isUsable) {
          void correction.start(parsedAmount);
        }
      }}
    >
      <label>
        <span>{label}</span>
        <input
          type="number"
          step="any"
          value={amount}
          placeholder={placeholder}
          onChange={(event) => {
            setAmount(event.target.value);
          }}
        />
      </label>
      <button
        type="submit"
        disabled={!isUsable || correction.state.status === "loading"}
      >
        {correction.state.status === "loading" ? busyLabel : submitLabel}
      </button>
      {correction.state.status === "error" ? (
        <p className="error" role="alert">
          {correction.state.message}
        </p>
      ) : null}
    </form>
  );
};

/**
 * The control on every Measure: an underwriter who reads the quote beside the
 * figure and judges the figure wrong overrides it here, against the item's own
 * id.
 *
 * What the model produced is not shown twice over — the figure on the card is
 * the view's, and the base Extraction is where the original stays retrievable
 * (`?raw=true`). Recording the Correction is only half of it: the view and the
 * verdicts are both re-read afterwards, because the figure just overridden is
 * what the rules are now judged on.
 */
const ReplaceMeasureControl = ({
  extractionId,
  measure,
  onCorrected,
}: {
  extractionId: string;
  measure: Measure;
  onCorrected: () => Promise<void>;
}) => (
  <AmountForm
    label="Correct this figure, in $m"
    placeholder={String(measure.value.amount)}
    submitLabel="Correct this figure"
    busyLabel="Correcting…"
    record={useCallback(
      async (amount: number) => {
        await replaceMeasure(extractionId, {
          targetId: measure.id,
          value: { amount, unit: "usd-millions" },
          correctedBy: REVIEWER,
        });

        await onCorrected();
      },
      [extractionId, measure.id, onCorrected],
    )}
  />
);

const MeasureCard = ({
  measure,
  extractionId,
  onCorrected,
}: {
  measure: Measure;
  extractionId: string;
  onCorrected: () => Promise<void>;
}) => (
  <li className="item">
    <div className="item-head">
      <span className="item-name">{MEASURE_LABELS[measure.kind]}</span>
      <span className="item-period">{measure.period}</span>
      <span className="item-value">{formatAmount(measure)}</span>
    </div>
    {measure.provenance.drawnFrom === "disclosure" ? (
      <EvidenceBlock evidence={measure.provenance.evidence} />
    ) : (
      <p className="supplied">
        Supplied by {measure.provenance.suppliedBy}; no passage supports it.
      </p>
    )}
    <p className="item-id">{measure.id}</p>
    <ReplaceMeasureControl
      extractionId={extractionId}
      measure={measure}
      onCorrected={onCorrected}
    />
  </li>
);

/**
 * The Risk Policy this screen evaluates under. One policy ships, so the screen
 * names it rather than offering a picker; it is still sent on every request,
 * because a Finding that cannot say which thresholds produced it is not worth
 * showing an underwriter.
 */
const POLICY_NAME = "veritas-standard-v1";

const VERDICT_LABELS: Record<Finding["verdict"], string> = {
  compliant: "Compliant",
  "in-breach": "In breach",
  indeterminate: "Indeterminate",
};

const formatRatio = (ratio: number): string => `${ratio.toFixed(2)}x`;

const describeMeasureRef = (ref: MeasureRef): string =>
  `${MEASURE_LABELS[ref.kind]} for ${ref.period}`;

/**
 * The control an indeterminate Finding raises: one per Measure the rule could
 * not find, asking for exactly that kind and period.
 *
 * Recording the Correction is only half of it — the screen then has to re-read
 * the view and re-evaluate, because the figure the underwriter just asserted is
 * now part of what the rules are judged on. Both are awaited here, so a failure
 * in either is reported against the control the underwriter used rather than
 * leaving the pane silently stale.
 */
const SupplyMeasureControl = ({
  extractionId,
  target,
  onSupplied,
}: {
  extractionId: string;
  target: MeasureRef;
  onSupplied: () => Promise<void>;
}) => (
  <AmountForm
    label={`${describeMeasureRef(target)}, in $m`}
    placeholder="e.g. 95.0"
    submitLabel="Supply this figure"
    busyLabel="Supplying…"
    record={useCallback(
      async (amount: number) => {
        await supplyMeasure(extractionId, {
          target,
          value: { amount, unit: "usd-millions" },
          suppliedBy: REVIEWER,
        });

        await onSupplied();
      },
      [extractionId, target, onSupplied],
    )}
  />
);

/**
 * Why a rule reached no verdict, and what the underwriter can do about it.
 *
 * The two causes read differently on purpose. An absent Measure is something
 * only a human can supply, so the Finding names it and raises the control that
 * supplies exactly that kind and period (ADR 0003) — the prompt is literally
 * the request. A denominator the Disclosure states as zero is not missing: the
 * Measure is on screen above with its own Evidence, so saying "this disclosure
 * does not state EBITDA" would be false and offering to supply it would be
 * offering to supply a figure that is already there. If that zero is wrong it
 * is a `replace` on the Measure card, not a `supply` here.
 */
const IndeterminateDetail = ({
  cause,
  extractionId,
  onSupplied,
}: {
  cause: IndeterminateCause;
  extractionId: string;
  onSupplied: () => Promise<void>;
}) => {
  if (cause.kind === "zero-denominator") {
    return (
      <p className="supplied">
        Could not reach a verdict: this disclosure states{" "}
        {describeMeasureRef(cause.denominator)} as zero, so the rule has nothing
        to divide by. Correct that figure on its measure above if it is wrong.
      </p>
    );
  }

  return (
    <>
      <p className="supplied">
        Could not reach a verdict: this disclosure does not state{" "}
        {cause.missing.map(describeMeasureRef).join(", or ")}. Supply the figure
        to resolve it.
      </p>
      {cause.missing.map((ref) => (
        <SupplyMeasureControl
          key={`${ref.kind}-${ref.period}`}
          extractionId={extractionId}
          target={ref}
          onSupplied={onSupplied}
        />
      ))}
    </>
  );
};

const FindingCard = ({
  finding,
  extractionId,
  onSupplied,
}: {
  finding: Finding;
  extractionId: string;
  onSupplied: () => Promise<void>;
}) => (
  <li className="item">
    <div className="item-head">
      <span className="item-name">{RULES[finding.ruleId].label}</span>
      <span className="item-period">{finding.period}</span>
      <span className={`item-value verdict verdict-${finding.verdict}`}>
        {VERDICT_LABELS[finding.verdict]}
      </span>
    </div>
    {finding.verdict === "indeterminate" ? (
      <IndeterminateDetail
        cause={finding.cause}
        extractionId={extractionId}
        onSupplied={onSupplied}
      />
    ) : (
      <p className="supplied">
        {formatRatio(finding.ratio)} against a {finding.threshold.bound} of{" "}
        {formatRatio(finding.threshold.limit)}.
        {restsOnSuppliedMeasure(finding)
          ? " Rests on a figure supplied by an underwriter, not stated in the disclosure."
          : ""}
      </p>
    )}
    <p className="item-id">
      {finding.policy.name} · version {finding.policy.version}
    </p>
  </li>
);

/**
 * Findings are fetched here rather than handed down, because evaluation is a
 * separate read of a separate endpoint: the Extraction can be on screen while
 * the verdicts are still loading, and a failed evaluation must not read as a
 * failed extraction.
 */
const FindingsPane = ({
  extractionId,
  revision,
  onCorrection,
}: {
  extractionId: string;
  /**
   * Bumped by a Correction recorded elsewhere on the screen — a figure replaced
   * on a Measure card. The verdicts rest on the Measures, so they are re-read
   * when the Measures move, wherever the judgement that moved them was made.
   */
  revision: number;
  onCorrection: () => Promise<void>;
}) => {
  const findings = useRequest(fetchFindings);
  const start = findings.start;

  useEffect(() => {
    void start(extractionId, POLICY_NAME);
  }, [start, extractionId, revision]);

  // A Correction invalidates two reads, not one: these verdicts, and the
  // Measures pane above them. Both are re-run from here, because this is where
  // the Correction is recorded and neither read can tell on its own that the
  // view it is showing has moved on.
  const refresh = useCallback(async () => {
    await Promise.all([start(extractionId, POLICY_NAME), onCorrection()]);
  }, [start, extractionId, onCorrection]);

  if (findings.state.status === "loading" || findings.state.status === "idle") {
    return (
      <p className="muted" role="status">
        Evaluating against {POLICY_NAME}…
      </p>
    );
  }

  if (findings.state.status === "error") {
    return (
      <div className="error" role="alert">
        <p>Evaluation failed: {findings.state.message}</p>
      </div>
    );
  }

  if (findings.state.data.length === 0) {
    return (
      <p className="muted">No measures to evaluate under {POLICY_NAME}.</p>
    );
  }

  return (
    <ul className="items">
      {findings.state.data.map((finding) => (
        <FindingCard
          key={`${finding.period}-${finding.ruleId}`}
          finding={finding}
          extractionId={extractionId}
          onSupplied={refresh}
        />
      ))}
    </ul>
  );
};

const CovenantCard = ({ covenant }: { covenant: Covenant }) => (
  <li className="item">
    <div className="item-head">
      <span className="item-name">{COVENANT_LABELS[covenant.subject]}</span>
      <span className="item-period">
        {FREQUENCY_LABELS[covenant.testedEvery]}
      </span>
      <span className="item-value">
        {COMPARATOR_LABELS[covenant.comparator]} {covenant.threshold.toFixed(2)}
        x
      </span>
    </div>
    <EvidenceBlock evidence={covenant.evidence} />
    <p className="item-id">{covenant.id}</p>
  </li>
);

/**
 * The workbench, one screen and no router: the Disclosure picker and the text
 * on the left, the review panes on the right.
 *
 * The review column is three regions — Measures, Covenants, Findings — because
 * that is what an underwriter reads down. Covenants are extracted in ticket 04
 * and Findings evaluated in ticket 05; the regions are here so those land
 * beside the Measures rather than restructuring around them.
 */
export const App = () => {
  const corpus = useRequest(fetchDisclosures);
  const extraction = useRequest(analyse);
  // The reduced view, re-read after a Correction. The extraction POST already
  // answers with the view — a brand-new Extraction has an empty log — so this
  // is not fetched up front; it is how the screen catches up once an
  // underwriter has supplied something.
  const view = useRequest(fetchExtraction);
  const startView = view.start;

  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [text, setText] = useState("");

  const loadCorpus = corpus.start;

  useEffect(() => {
    void loadCorpus();
  }, [loadCorpus]);

  // Text analysed as a new pasted Disclosure becomes part of the corpus: select
  // it and reload the picker, so running the analysis again re-runs it over the
  // same Disclosure rather than recording the text a second time.
  const settled = extraction.state;

  useEffect(() => {
    if (settled.status === "success") {
      setSelectedId(settled.data.disclosureId);
      void loadCorpus();
    }
  }, [settled, loadCorpus]);

  /**
   * What the review column shows: the re-read view when there is one for the
   * Extraction currently on screen, and otherwise the answer the extraction
   * POST gave. Comparing the ids is what keeps a view fetched for a previous
   * Extraction from being shown against this one.
   */
  const displayed: RequestState<Extraction> =
    settled.status === "success" &&
    view.state.status === "success" &&
    view.state.data.id === settled.data.id
      ? { status: "success", data: view.state.data }
      : settled;

  const refreshView = useCallback(async () => {
    if (settled.status === "success") {
      await startView(settled.data.id);
    }
  }, [settled, startView]);

  const disclosures: readonly Disclosure[] =
    corpus.state.status === "success" ? corpus.state.data : [];

  const selected = useMemo(
    () => disclosures.find((disclosure) => disclosure.id === selectedId),
    [disclosures, selectedId],
  );

  const choose = (disclosure: Disclosure) => {
    setSelectedId(disclosure.id);
    setText(disclosure.text);
  };

  // Text the underwriter has edited is no longer the Disclosure it came from,
  // so it is submitted as a new one. Leaving the text untouched analyses the
  // Disclosure already on record.
  const isEdited = selected === undefined || selected.text !== text;

  const run = useCallback(() => {
    void extraction.start({
      disclosureId: isEdited ? undefined : selected?.id,
      text,
    });
  }, [extraction, isEdited, selected, text]);

  const submit = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      run();
    },
    [run],
  );

  return (
    <main>
      <header>
        <h1>Underwriting Workbench</h1>
        <p>
          Extract Measures from a disclosure and trace every figure back to the
          passage it was drawn from.
        </p>
      </header>

      <div className="columns">
        <form className="source" onSubmit={submit}>
          <section aria-labelledby="corpus-heading">
            <h2 id="corpus-heading">Disclosure</h2>
            {corpus.state.status === "loading" ? (
              <p className="muted">Loading disclosures…</p>
            ) : null}
            {corpus.state.status === "error" ? (
              <p className="error">{corpus.state.message}</p>
            ) : null}
            <ul className="picker">
              {disclosures.map((disclosure) => (
                <li key={disclosure.id}>
                  <label>
                    <input
                      type="radio"
                      name="disclosure"
                      checked={disclosure.id === selectedId}
                      onChange={() => {
                        choose(disclosure);
                      }}
                    />
                    <span>{disclosure.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="text-heading">
            <h2 id="text-heading">Text</h2>
            <textarea
              value={text}
              rows={18}
              placeholder="Pick a seeded disclosure, or paste a footnote here."
              onChange={(event) => {
                setText(event.target.value);
              }}
            />
            <div className="actions">
              <button
                type="submit"
                disabled={
                  text.trim() === "" || extraction.state.status === "loading"
                }
              >
                {extraction.state.status === "loading"
                  ? "Analysing…"
                  : "Run analysis"}
              </button>
              {isEdited && text.trim() !== "" ? (
                <span className="muted">
                  Analysed as a new pasted disclosure.
                </span>
              ) : null}
            </div>
          </section>
        </form>

        <div className="review">
          {/* A failed extraction is retried from here, over the same text: the
              provider is non-deterministic in principle, so trying again is a
              real answer and not just a way to see the same error twice. */}
          <ReviewPanes
            state={displayed}
            onRetry={run}
            onCorrection={refreshView}
          />
        </div>
      </div>
    </main>
  );
};

const ReviewPanes = ({
  state,
  onRetry,
  onCorrection,
}: {
  state: RequestState<Extraction>;
  onRetry: () => void;
  onCorrection: () => Promise<void>;
}) => {
  // A Correction invalidates two reads: the view, which `onCorrection` re-runs,
  // and the verdicts, which the Findings pane runs itself. Counting Corrections
  // is what tells that pane to run again — the Findings pane fetching its own
  // verdicts is why it cannot be told by handing it data.
  const [corrections, setCorrections] = useState(0);

  const recordCorrection = useCallback(async () => {
    await onCorrection();
    setCorrections((count) => count + 1);
  }, [onCorrection]);

  if (state.status === "idle") {
    return (
      <p className="muted">No analysis yet. Pick a disclosure and run one.</p>
    );
  }

  if (state.status === "loading") {
    return (
      <p className="muted" role="status">
        Extracting measures…
      </p>
    );
  }

  // A provider that failed every attempt reaches the screen as a 502 carrying
  // the shared error body, so the underwriter is told what failed and offered
  // the retry — never left looking at an empty pane.
  if (state.status === "error") {
    return (
      <div className="error" role="alert">
        <p>Extraction failed: {state.message}</p>
        {state.details.length > 0 ? (
          <ul>
            {state.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        ) : null}
        <p className="muted">
          The boundary already made three attempts before reporting this.
        </p>
        <div className="actions">
          <button type="button" onClick={onRetry}>
            Try the extraction again
          </button>
        </div>
      </div>
    );
  }

  const extraction = state.data;

  return (
    <>
      {/* The Extraction also carries whatever tier two quarantined, with the
          reason. The pane that would list it was cut (spec, "Cut from scope":
          "The rejected-items pane") — the data is in the API response. */}
      {/* The Measures are the view's, not the base Extraction's: a figure an
          underwriter supplied sits here beside the ones the disclosure stated,
          told apart by its provenance rather than by being listed apart. What
          the model originally produced is still retrievable from the API
          (`?raw=true`); this pane is the working view, not the audit trail. */}
      <section aria-labelledby="measures-heading">
        <h2 id="measures-heading">Measures</h2>
        {extraction.measures.length === 0 ? (
          <p className="muted">
            No measures were extracted from this disclosure.
          </p>
        ) : (
          <ul className="items">
            {extraction.measures.map((measure) => (
              <MeasureCard
                key={measure.id}
                measure={measure}
                extractionId={extraction.id}
                onCorrected={recordCorrection}
              />
            ))}
          </ul>
        )}
      </section>

      {/*
        Covenants are listed, not evaluated: no rule consumes them and nothing
        here shows headroom against one. That is a scope decision, not an
        omission — see the README.
      */}
      <section aria-labelledby="covenants-heading">
        <h2 id="covenants-heading">Covenants</h2>
        {extraction.covenants.length === 0 ? (
          <p className="muted">No covenants extracted from this disclosure.</p>
        ) : (
          <ul className="items">
            {extraction.covenants.map((covenant) => (
              <CovenantCard key={covenant.id} covenant={covenant} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="findings-heading">
        <h2 id="findings-heading">Findings</h2>
        <FindingsPane
          extractionId={extraction.id}
          revision={corrections}
          onCorrection={onCorrection}
        />
      </section>

      <p className="muted">
        Extraction {extraction.id} · provider {extraction.provider.name}
      </p>
    </>
  );
};
