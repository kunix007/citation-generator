"use client";

import { useMemo, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import {
  type StyleId,
  type Work,
  emptyWork,
  formatInText,
  formatReference,
  looksLikeDoi,
  looksLikeIsbn,
  looksLikeUrl,
  lookupDoi,
  lookupIsbn,
  lookupWebpage,
  mergeManual,
  toBibTeX,
} from "@/lib/citation";
import { trackEvent } from "@/lib/analytics";

const STYLES: { value: StyleId; label: string }[] = [
  { value: "apa7", label: "APA 7" },
  { value: "mla9", label: "MLA 9" },
  { value: "chicago", label: "Chicago" },
  { value: "harvard", label: "Harvard" },
  { value: "ieee", label: "IEEE" },
];

type Props = {
  t: UiStrings;
  id?: string;
  defaultStyle?: StyleId;
  /** Page preset: what the entry field asks for, and the sample it offers. */
  entryLabel?: string;
  entryPlaceholder?: string;
  sample?: string;
  sampleCredit?: string;
};

export function CitationTool({
  t,
  id = "tool",
  defaultStyle = "apa7",
  entryLabel,
  entryPlaceholder,
  sample,
  sampleCredit,
}: Props) {
  const [style, setStyle] = useState<StyleId>(defaultStyle);
  const [entry, setEntry] = useState("");
  const [author, setAuthor] = useState("");
  const [year, setYear] = useState("");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [state, setState] = useState<"idle" | "working" | "success" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [reference, setReference] = useState("");
  const [work, setWork] = useState<Work | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const ready = entry.trim().length > 0;
  const label = ready ? t.startFormat : t.startNeedEntry;

  const manual = useMemo(
    () => ({
      authors: author.trim() ? author.split(/\s*;\s*/) : [],
      year: year.trim(),
      title: title.trim(),
      source: source.trim(),
    }),
    [author, year, title, source],
  );

  async function run() {
    if (!ready) {
      document.getElementById("cg-entry")?.focus();
      setError(t.emptyEntry);
      setState("error");
      return;
    }
    setError("");
    setCopied(false);
    setState("working");
    // Measurement (owner-accounts.md "Events"): the visitor started the tool.
    trackEvent("task_start", { tool: "citation-entry", style });
    setProgress(12);
    const timer = window.setInterval(() => setProgress((p) => Math.min(90, p + 8)), 120);
    try {
      let base = emptyWork();
      let lookup = "manual";
      const doi = looksLikeDoi(entry);
      const isbn = looksLikeIsbn(entry);
      if (doi) {
        base = await lookupDoi(doi);
        base.doi = doi;
        lookup = "doi";
      } else if (isbn && !/[a-zA-Z]{3,}/.test(entry)) {
        base = await lookupIsbn(isbn);
        lookup = "isbn";
      } else {
        const url = looksLikeUrl(entry);
        if (url) {
          // A bare web address: the site's own public-metadata lookup fills
          // what the page's <meta> tags carry; the rest stays flagged (GAP),
          // never invented. Free-first: no plan gate on this route.
          base = await lookupWebpage(url);
          lookup = "url";
        } else {
          base.title = title.trim() || entry.trim();
          base.type = "unknown";
        }
      }
      const merged = mergeManual(base, manual);
      if (!merged.title) merged.title = entry.trim();
      const text = formatReference(style, merged);
      setWork(merged);
      setReference(text);
      setProgress(100);
      trackEvent("task_complete", { tool: "citation-entry", style, lookup });
      setState("success");
    } catch {
      const merged = mergeManual(emptyWork(), {
        ...manual,
        title: title.trim() || entry.trim(),
      });
      if (looksLikeDoi(entry)) merged.doi = looksLikeDoi(entry) || "";
      setWork(merged);
      setReference(formatReference(style, merged));
      setError(t.lookupFailed);
      trackEvent("task_complete", { tool: "citation-entry", style, lookup: "manual" });
      setState("success");
    } finally {
      window.clearInterval(timer);
    }
  }

  function download(kind: "bib" | "rtf") {
    if (!work || !reference) return;
    // Measurement (owner-accounts.md "Events"): the visitor exported the result.
    trackEvent("export", { tool: "citation-entry", format: kind });
    const body = kind === "bib" ? toBibTeX(work) : `{\\rtf1\\ansi ${reference.replace(/[\\{}]/g, "")}}`;
    const blob = new Blob([body], { type: kind === "bib" ? "application/x-bibtex" : "application/rtf" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = kind === "bib" ? "reference.bib" : "reference.rtf";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function reset() {
    setEntry("");
    setAuthor("");
    setYear("");
    setTitle("");
    setSource("");
    setReference("");
    setWork(null);
    setState("idle");
    setError("");
    setProgress(0);
    setCopied(false);
  }

  return (
    <>
      <section id={id} className="tool-card capability-actions" data-capability="citation-entry" data-operation="tool-spec" data-tool="citation-entry" data-state={state}>
      <header className="tool-head">
        <p className="tool-style-name" style={{ color: "#14241e" }}>{STYLES.find((s) => s.value === style)?.label}</p>
      </header>
      <label className="field" htmlFor="cg-style">
        <span>{t.styleLabel}</span>
        <select id="cg-style" data-tool-input="cg-style" data-input="cg-style" value={style} onChange={(e) => setStyle(e.target.value as StyleId)}>
          {STYLES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field" htmlFor="cg-entry">
        <span>{entryLabel ?? t.entryLabel}</span>
        <input
          id="cg-entry"
          data-tool-input="cg-entry"
          data-input="cg-entry"
          value={entry}
          placeholder={entryPlaceholder ?? t.entryPlaceholder}
          onChange={(e) => setEntry(e.target.value)}
          autoComplete="off"
        />
      </label>
      <details className="more-options">
        <summary>{t.moreOptions}</summary>
        <div className="extra-fields">
          <label className="field" htmlFor="cg-author">
            <span>{t.authorLabel}</span>
            <input id="cg-author" data-tool-input="cg-author" data-input="cg-author" value={author} placeholder={t.authorPlaceholder} onChange={(e) => setAuthor(e.target.value)} />
          </label>
          <label className="field" htmlFor="cg-year">
            <span>{t.yearLabel}</span>
            <input id="cg-year" data-tool-input="cg-year" data-input="cg-year" value={year} placeholder={t.yearPlaceholder} onChange={(e) => setYear(e.target.value)} />
          </label>
          <label className="field" htmlFor="cg-title">
            <span>{t.titleLabel}</span>
            <input id="cg-title" data-tool-input="cg-title" data-input="cg-title" value={title} placeholder={t.titlePlaceholder} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field" htmlFor="cg-source">
            <span>{t.sourceLabel}</span>
            <input id="cg-source" data-tool-input="cg-source" data-input="cg-source" value={source} placeholder={t.sourcePlaceholder} onChange={(e) => setSource(e.target.value)} />
          </label>
        </div>
      </details>
      {error ? (
        <p className="tool-error" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="primary"
        data-jtbd-action=""
        data-action="start"
        aria-disabled={ready ? "false" : "true"}
        aria-busy={state === "working" ? "true" : undefined}
        onClick={() => void run()}
      >
        {state === "working" ? t.formatting : label}
      </button>
      {state === "working" ? (
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={t.progressLabel}>
          <span style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {state === "success" && reference ? (
        <div className="result" data-tool-output data-state="success">
          <p className="hanging">{reference}</p>
          {style !== "chicago" && work ? (
            <>
              <p className="hint">{t.inTextLabel}</p>
              <p className="hanging" data-in-text>
                {formatInText(style, work)}
              </p>
            </>
          ) : null}
          <p className="hint">{t.missingMarked}</p>
          <div className="result-actions">
            <button type="button" className="quiet" onClick={() => void copy()} data-action="copy">
              {copied ? t.copied : t.copyReference}
            </button>
            <button type="button" className="quiet" onClick={() => download("bib")} data-action="download-bib">
              {t.downloadBib}
            </button>
            <button type="button" className="quiet" onClick={() => download("rtf")} data-action="download-rtf">
              {t.downloadRtf}
            </button>
            <button type="button" className="text-link" onClick={reset} data-action="reset">
              {t.startOver}
            </button>
          </div>
        </div>
      ) : null}
    </section>
      <div className="tool-demo">
        <button
          type="button"
          className="text-link example-link"
          data-shipsite-example=""
          onClick={() => {
            setEntry(sample ?? "10.1038/s41586-020-2649-2");
            setAuthor("");
            setYear("");
            setTitle("");
            setSource("");
            setError("");
            setState("idle");
          }}
        >
          {t.tryExample}
        </button>
        <p className="hint" data-shipsite-example-credit="">
          {sampleCredit ?? t.exampleCredit}
        </p>
      </div>
    </>
  );
}
