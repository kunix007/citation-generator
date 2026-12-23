"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { trackEvent } from "@/lib/analytics";
import {
  CitationError,
  EMPTY_META,
  SOURCE_TYPES,
  SOURCE_TYPE_LABELS,
  STYLE_IDS,
  STYLE_LABELS,
  detectSource,
  formatCitation,
  lookupDoi,
  lookupIsbn,
  lookupWebpage,
  requiredFields,
  searchTitle,
  toBibtex,
} from "@/lib/citation";
import type { Meta, SourceType, StyleId } from "@/lib/citation";
import { contractOffer, OfferCard, PaywallMoments } from "@/components/Paywall";
import { SALES_OPEN } from "@/lib/sales";

type Entry = { key: string; text: string; segments: { text: string; italic?: boolean }[]; inText: string; style: StyleId };
type ToolState = "idle" | "working" | "result" | "error";

const EXAMPLE_SOURCE = "10.1038/s41586-020-2649-2";

/** The workbench: paste a DOI, ISBN, URL or title, read the public record in
 * the browser, edit every field, and take a formatted citation, an in-text
 * form, a BibTeX file and a growing bibliography. One primary action: it
 * looks up the pasted source, or formats the fields when they carry the
 * entry instead. */
export function CitationTool({ t, defaultStyle = "apa", defaultSourcetype = "journal", lockStyle = false, sample = EXAMPLE_SOURCE }: { t: UiStrings; defaultStyle?: StyleId; defaultSourcetype?: SourceType; lockStyle?: boolean; sample?: string }) {
  const [source, setSource] = useState(sample);
  const [sourcetype, setSourcetype] = useState<SourceType>(defaultSourcetype);
  const [style, setStyle] = useState<StyleId>(defaultStyle);
  const [fields, setFields] = useState<Meta>(EMPTY_META);
  const [state, setState] = useState<ToolState>("idle");
  const [step, setStep] = useState(0);
  const [error, setError] = useState<{ code: string; text: string } | null>(null);
  const [current, setCurrent] = useState<ReturnType<typeof formatCitation> | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [offer, setOffer] = useState<{ title: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [plan, setPlan] = useState<{ user: unknown; plan: string } | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const sourceRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data) setPlan(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const manualMode = Boolean(fields.authors.trim() || fields.title.trim() || fields.container.trim() || fields.year.trim());
  const canRun = manualMode || source.trim().length > 0;
  const primaryLabel = manualMode ? t.formatButton : source.trim() ? t.lookupButton : t.needSource;

  const fail = useCallback(
    (code: "invalid_source" | "lookup_failed" | "network_failed" | "empty_fields") => {
      setState("error");
      setError({ code, text: code === "invalid_source" ? t.invalidSource : t.lookupFailed });
    },
    [t.invalidSource, t.lookupFailed]
  );

  const runLookup = useCallback(async () => {
    const text = source.trim();
    const found = detectSource(text);
    if (!found) {
      fail("invalid_source");
      return;
    }
    setState("working");
    setStep(0);
    setError(null);
    try {
      let meta: Meta;
      if (found.kind === "doi") {
        setStep(1);
        meta = await lookupDoi(found.value);
      } else if (found.kind === "isbn") {
        setStep(1);
        meta = await lookupIsbn(found.value);
      } else if (found.kind === "url") {
        setStep(1);
        const page = await lookupWebpage(found.value);
        meta = {
          ...EMPTY_META,
          title: page.title,
          authors: page.authors,
          year: page.year,
          container: page.container,
          url: page.url,
          doi: page.doi,
          publisher: page.publisher,
        };
      } else {
        setStep(1);
        meta = await searchTitle(found.value);
      }
      setStep(2);
      const merged: Meta = { ...meta, annotation: fields.annotation, url: meta.url || (found.kind === "url" ? found.value : "") };
      setFields(merged);
      setStep(3);
      setCurrent(formatCitation(merged, style, sourcetype));
      setState("result");
    } catch (err) {
      fail(err instanceof CitationError ? err.code : "lookup_failed");
    }
  }, [source, style, sourcetype, fields.annotation, fail]);

  const runPrimary = useCallback(() => {
    if (state === "working") return;
    if (manualMode) {
      setCurrent(formatCitation(fields, style, sourcetype));
      setError(null);
      setState("result");
      return;
    }
    if (!source.trim()) {
      sourceRef.current?.focus();
      return;
    }
    void runLookup();
  }, [manualMode, fields, style, sourcetype, source, runLookup, state]);

  const onPrimary = useCallback(() => {
    if (!canRun) {
      sourceRef.current?.focus();
      return;
    }
    runPrimary();
  }, [canRun, runPrimary]);

  const copyCitation = useCallback(async () => {
    if (!current) return;
    const text = current.text;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    trackEvent("export", { tool: "citation-workbench", format: "copy" });
  }, [current]);

  const downloadBib = useCallback(() => {
    if (!current) return;
    const bib = toBibtex(fields, sourcetype);
    const blob = new Blob([bib], { type: "application/x-bibtex" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${current.key}.bib`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    trackEvent("export", { tool: "citation-workbench", format: "bibtex" });
  }, [fields, sourcetype, current]);

  const addToList = useCallback(() => {
    if (!current) return;
    setEntries((list) =>
      list.some((entry) => entry.text === current.text)
        ? list
        : [...list, { key: `${current.key}-${list.length}`, text: current.text, segments: current.reference, inText: current.inText, style }]
    );
  }, [current, style]);

  const saveToLibrary = useCallback(async () => {
    if (!current) return;
    setSaveNote(null);
    try {
      const res = await fetch("/api/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: current.key, style, sourcetype, ...fields }),
      });
      if (res.status === 401) {
        setSaveNote(t.signInToSave);
        return;
      }
      if (!res.ok) {
        setOffer({ title: t.offerListTitle });
        return;
      }
      setSaveNote(t.savedToLibrary);
    } catch {
      setSaveNote(t.lookupFailed);
    }
  }, [current, fields, style, sourcetype, t]);

  const paidFormat = useCallback((title: string) => {
    setOffer({ title });
  }, []);

  const styleName = STYLE_LABELS[style];
  const missingNow = current ? current.missing : requiredFields(sourcetype).filter((field) => !fields[field].trim());
  const plusOffer = SALES_OPEN ? contractOffer("plus", "en") : null;

  const grid: { id: keyof Meta; label: string; placeholder: string }[] = [
    { id: "authors", label: t.authorsLabel, placeholder: "Watson, James D.; Crick, Francis H. C." },
    { id: "title", label: t.titleLabel, placeholder: "Molecular structure of nucleic acids" },
    { id: "year", label: t.yearLabel, placeholder: "1953" },
    { id: "container", label: t.containerLabel, placeholder: "Nature" },
    { id: "volume", label: t.volumeLabel, placeholder: "171" },
    { id: "issue", label: t.issueLabel, placeholder: "4356" },
    { id: "pages", label: t.pagesLabel, placeholder: "737–738" },
    { id: "publisher", label: t.publisherLabel, placeholder: "MIT Press" },
    { id: "url", label: t.urlLabel, placeholder: "https://…" },
    { id: "doi", label: t.doiLabel, placeholder: "10.1038/…" },
    { id: "isbn", label: t.isbnLabel, placeholder: "9780262033848" },
  ];

  return (
    <PaywallMoments>
      <section id="tool" className="ss-tool" data-capability="citation-workbench" data-operation="tool-spec" data-state={state} aria-label={t.workbenchLabel}>
        <div className="ss-tool-body">
          <div className="ss-field ss-field-source">
            <label htmlFor="source">
              <span>{t.sourceLabel}</span>
            </label>
            <textarea
              id="source"
              ref={sourceRef}
              data-tool-input="source"
              rows={3}
              value={source}
              onChange={(event) => setSource(event.target.value)}
              placeholder={t.sourcePlaceholder}
              spellCheck={false}
            />
            <p className="ss-field-hint">{t.workbenchHint}</p>
          </div>

          <div className="ss-tool-row">
            <label className="ss-field ss-field-select" htmlFor="sourcetype">
              <span>{t.sourceTypeLabel}</span>
              <select id="sourcetype" data-tool-input="sourcetype" value={sourcetype} onChange={(event) => setSourcetype(event.target.value as SourceType)}>
                {SOURCE_TYPES.map((kind) => (
                  <option key={kind} value={kind}>
                    {SOURCE_TYPE_LABELS[kind]}
                  </option>
                ))}
              </select>
            </label>
{lockStyle ? (
            /* The style is preset by the page; keep the value in the DOM so
               the tool's declared input stays present. */
            <input type="hidden" data-tool-input="style" value={style} readOnly />
            ) : (
            <label className="ss-field ss-field-select" htmlFor="style">
              <span>{t.styleLabel}</span>
              <select id="style" data-tool-input="style" value={style} onChange={(event) => setStyle(event.target.value as StyleId)}>
                {STYLE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {STYLE_LABELS[id]}
                  </option>
                ))}
              </select>
            </label>
            )}
          </div>

          <div className="capability-actions ss-actions">
            <button
              type="button"
              className="primary ss-primary"
              data-jtbd-action="run"
              aria-disabled={!canRun || state === "working" ? "true" : undefined}
              aria-busy={state === "working" ? "true" : undefined}
              onClick={onPrimary}
            >
              {primaryLabel}
            </button>
            <p className="ss-primary-note" aria-live="polite">
              {state === "working" ? t.workingLine : t.exampleNote}
            </p>
          </div>

          <div className="ss-output" data-tool-output="" data-state={state} data-error={error?.code} aria-live="polite">
            {state === "working" ? (
              <div className="ss-progress-block">
                <div className="ss-progress" role="progressbar" aria-label={t.progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={step * 33 + 33}>
                  <div className="progress-fill" style={{ width: `${step * 33 + 33}%` }} />
                </div>
                <ol className="ss-steps">
                  {[t.stepRead, t.stepFill, t.stepFormat].map((label, index) => (
                    <li key={label} className={index < step ? "done" : index === step ? "now" : ""} aria-current={index === step ? "step" : undefined}>
                      {label}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            {state === "error" ? (
              <p className="error-note" role="alert">
                {error?.text}
              </p>
            ) : null}

            {state === "idle" ? <p className="ss-output-hint">{t.outputHint}</p> : null}

            {state === "result" && current ? (
              <div className="ss-result">
                <blockquote className="citation-result" cite={fields.doi ? `https://doi.org/${fields.doi}` : fields.url || undefined}>
                  {current.reference.map((part, index) =>
                    part.italic ? (
                      <em key={index}>{part.text}</em>
                    ) : (
                      <span key={index}>{part.text}</span>
                    )
                  )}
                </blockquote>
                <p className="ss-in-text">
                  <span className="ss-label">{t.inTextLabel}</span> <code>{current.inText}</code>
                </p>
                {missingNow.length ? (
                  <p className="ss-missing">
                    {t.missingLabel}: {missingNow.join(", ")}
                  </p>
                ) : null}

                <div className="ss-result-actions">
                  <button type="button" className="ss-secondary" onClick={addToList}>
                    {t.addToList}
                  </button>
                  <button type="button" className="ss-secondary" onClick={() => void copyCitation()}>
                    {copied ? t.copied : t.copyCitation}
                  </button>
                  <button type="button" className="ss-secondary" onClick={downloadBib}>
                    {t.downloadBib}
                  </button>
                </div>
                <div className="ss-paid-row">
                  <button type="button" className="ss-quiet" onClick={() => paidFormat(t.offerExportTitle)}>
                    {t.moreFormats}
                  </button>
                  <button type="button" className="ss-quiet" onClick={() => void saveToLibrary()}>
                    {t.saveLibrary}
                  </button>
                </div>
                {saveNote ? <p className="ss-save-note">{saveNote}</p> : null}

                {entries.length ? (
                  <div className="ss-bibliography">
                    <h3 className="ss-bib-heading">
                      {t.bibliographyHeading} <span className="ss-count">{entries.length}</span>
                    </h3>
                    <ol className="ss-bib-list">
                      {entries.map((entry) => (
                        <li key={entry.key} data-entry="" className="ss-bib-entry">
                          <span className="ss-bib-text">
                            {entry.segments.map((part, index) =>
                              part.italic ? <em key={index}>{part.text}</em> : <span key={index}>{part.text}</span>
                            )}
                          </span>
                          <button
                            type="button"
                            className="ss-bib-remove"
                            aria-label={`${t.removeEntry}: ${entry.text.slice(0, 40)}`}
                            onClick={() => setEntries((list) => list.filter((item) => item.key !== entry.key))}
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ol>
                    <p className="ss-bib-note">{t.browserOnlyNote}</p>
                  </div>
                ) : null}

                {offer && plusOffer ? (
                  <OfferCard
                    moment="export"
                    offer={plusOffer}
                    title={offer.title}
                    bullets={[t.offerBullet1, t.offerBullet2, t.offerBullet3]}
                    workaround={t.offerWorkaround}
                  />
                ) : null}
              </div>
            ) : null}
          </div>

          <details className="ss-tool-more" open>
            <summary>{t.moreOptions}</summary>
            <div className="ss-grid">
              {grid.map((field) => (
                <label className="ss-field ss-grid-field" htmlFor={field.id} key={field.id}>
                  <span>
                    {field.label}
                    {!fields[field.id].trim() && requiredFields(sourcetype).includes(field.id as never) ? <em className="ss-missing-tag">{t.missingTag}</em> : null}
                  </span>
                  <input
                    id={field.id}
                    data-tool-input={field.id}
                    value={fields[field.id]}
                    onChange={(event) => setFields((meta) => ({ ...meta, [field.id]: event.target.value }))}
                    placeholder={field.placeholder}
                    autoComplete="off"
                  />
                </label>
              ))}
            </div>
            <label className="ss-field ss-field-annotation" htmlFor="annotation">
              <span>{t.annotationLabel}</span>
              <textarea
                id="annotation"
                data-tool-input="annotation"
                rows={2}
                value={fields.annotation}
                onChange={(event) => setFields((meta) => ({ ...meta, annotation: event.target.value }))}
                placeholder={t.annotationPlaceholder}
              />
            </label>
            <p className="ss-field-hint">{t.fieldsFilledBy}</p>
          </details>
        </div>
      </section>
    </PaywallMoments>
  );
}
