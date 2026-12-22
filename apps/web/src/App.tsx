import type { Covenant, Disclosure, Extraction, Measure } from "@workbench/core";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { analyse, fetchDisclosures } from "./api.js";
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

const EvidenceFigure = ({ evidence }: { evidence: Covenant["evidence"] }) => (
  <figure className="evidence">
    <blockquote>{evidence.quote}</blockquote>
    <figcaption>
      characters {evidence.startOffset}–{evidence.endOffset}
    </figcaption>
  </figure>
);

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

      {/* Ticket 05 fills this pane from the Findings of a Risk Policy. */}
      <section aria-labelledby="findings-heading">
        <h2 id="findings-heading">Findings</h2>
        <p className="muted">Evaluation against a risk policy is not wired up yet.</p>
      </section>

      <p className="muted">
        Extraction {extraction.id} · provider {extraction.provider.name}
      </p>
    </>
  );
};
