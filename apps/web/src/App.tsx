import type {
  Covenant,
  Disclosure,
  Evidence,
  EvidenceMismatchReason,
  Extraction,
  Finding,
  Measure,
  MeasureRef,
} from "@workbench/core";
import { RULES, restsOnSuppliedMeasure } from "@workbench/core";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { analyse, fetchDisclosures, fetchFindings } from "./api.js";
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
  "offsets-outside-disclosure": "the cited characters fall outside this disclosure",
  "quote-not-at-offsets": "the disclosure does not say this at the cited characters",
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
export const EvidenceFigure = ({ evidence }: { evidence: Evidence }) => {
  const { verification } = evidence;

  return (
    <figure className={verification.verified ? "evidence is-verified" : "evidence is-unverified"}>
      <blockquote>{evidence.quote}</blockquote>
      <figcaption>
        <span className="evidence-state">
          {verification.verified ? "Verified" : "Unverified"}
        </span>{" "}
        characters {evidence.startOffset}–{evidence.endOffset}
        {verification.verified ? null : <> · {MISMATCH_LABELS[verification.reason]}</>}
      </figcaption>
    </figure>
  );
};

const MeasureCard = ({ measure }: { measure: Measure }) => (
  <li className="item">
    <div className="item-head">
      <span className="item-name">{MEASURE_LABELS[measure.kind]}</span>
      <span className="item-period">{measure.period}</span>
      <span className="item-value">{formatAmount(measure)}</span>
    </div>
    {measure.provenance.source === "disclosure" ? (
      <EvidenceFigure evidence={measure.provenance.evidence} />
    ) : (
      <p className="supplied">Supplied by {measure.provenance.suppliedBy}; no passage supports it.</p>
    )}
    <p className="item-id">{measure.id}</p>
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

const FindingCard = ({ finding }: { finding: Finding }) => (
  <li className="item">
    <div className="item-head">
      <span className="item-name">{RULES[finding.ruleId].label}</span>
      <span className="item-period">{finding.period}</span>
      <span className={`item-value verdict verdict-${finding.verdict}`}>
        {VERDICT_LABELS[finding.verdict]}
      </span>
    </div>
    {finding.verdict === "indeterminate" ? (
      // ADR 0003: the verdict names what it could not find, so the prompt an
      // underwriter answers is the Measure the rule actually needs. Ticket 06
      // turns this into a control that supplies it.
      <p className="supplied">
        Could not reach a verdict: this disclosure does not state{" "}
        {finding.missing.map(describeMeasureRef).join(", or ")}.
      </p>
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
const FindingsPane = ({ extractionId }: { extractionId: string }) => {
  const findings = useRequest(fetchFindings);
  const start = findings.start;

  useEffect(() => {
    void start(extractionId, POLICY_NAME);
  }, [start, extractionId]);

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
    return <p className="muted">No measures to evaluate under {POLICY_NAME}.</p>;
  }

  return (
    <ul className="items">
      {findings.state.data.map((finding) => (
        <FindingCard key={`${finding.period}-${finding.ruleId}`} finding={finding} />
      ))}
    </ul>
  );
};

const CovenantCard = ({ covenant }: { covenant: Covenant }) => (
  <li className="item">
    <div className="item-head">
      <span className="item-name">{COVENANT_LABELS[covenant.subject]}</span>
      <span className="item-period">{FREQUENCY_LABELS[covenant.testedEvery]}</span>
      <span className="item-value">
        {COMPARATOR_LABELS[covenant.comparator]} {covenant.threshold.toFixed(2)}x
      </span>
    </div>
    <EvidenceFigure evidence={covenant.evidence} />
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
          Extract Measures from a disclosure and trace every figure back to the passage it was
          drawn from.
        </p>
      </header>

      <div className="columns">
        <form className="source" onSubmit={submit}>
          <section aria-labelledby="corpus-heading">
            <h2 id="corpus-heading">Disclosure</h2>
            {corpus.state.status === "loading" ? <p className="muted">Loading disclosures…</p> : null}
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
              <button type="submit" disabled={text.trim() === "" || extraction.state.status === "loading"}>
                {extraction.state.status === "loading" ? "Analysing…" : "Run analysis"}
              </button>
              {isEdited && text.trim() !== "" ? (
                <span className="muted">Analysed as a new pasted disclosure.</span>
              ) : null}
            </div>
          </section>
        </form>

        <div className="review">
          {/* A failed extraction is retried from here, over the same text: the
              provider is non-deterministic in principle, so trying again is a
              real answer and not just a way to see the same error twice. */}
          <ReviewPanes state={extraction.state} onRetry={run} />
        </div>
      </div>
    </main>
  );
};

const ReviewPanes = ({
  state,
  onRetry,
}: {
  state: RequestState<Extraction>;
  onRetry: () => void;
}) => {
  if (state.status === "idle") {
    return <p className="muted">No analysis yet. Pick a disclosure and run one.</p>;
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
      <section aria-labelledby="measures-heading">
        <h2 id="measures-heading">Measures</h2>
        {extraction.measures.length === 0 ? (
          <p className="muted">No measures were extracted from this disclosure.</p>
        ) : (
          <ul className="items">
            {extraction.measures.map((measure) => (
              <MeasureCard key={measure.id} measure={measure} />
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
        <FindingsPane extractionId={extraction.id} />
      </section>

      <p className="muted">
        Extraction {extraction.id} · provider {extraction.provider.name}
      </p>
    </>
  );
};
