// The citation engine: detection, browser-side metadata lookups (Crossref,
// Open Library, the Worker's webpage reader) and the style formatters.
// Everything runs in the visitor's browser except the webpage reader, which
// goes through the site's own Worker because pages do not send CORS headers.

export type StyleId = "apa" | "mla" | "chicago" | "harvard" | "ieee" | "ama" | "acs";

export const STYLE_IDS: StyleId[] = ["apa", "mla", "chicago", "harvard", "ieee", "ama", "acs"];

export const STYLE_LABELS: Record<StyleId, string> = {
  apa: "APA 7",
  mla: "MLA 9",
  chicago: "Chicago 17",
  harvard: "Harvard",
  ieee: "IEEE",
  ama: "AMA 11",
  acs: "ACS",
};

export type SourceType = "journal" | "book" | "website";

export const SOURCE_TYPES: SourceType[] = ["journal", "book", "website"];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  journal: "Journal article",
  book: "Book",
  website: "Website page",
};

/** The bibliographic fields the workbench edits. Annotation belongs to the
 * entry (it never appears inside the citation itself). */
export type Meta = {
  authors: string;
  title: string;
  year: string;
  container: string;
  volume: string;
  issue: string;
  pages: string;
  url: string;
  doi: string;
  isbn: string;
  publisher: string;
  annotation: string;
};

export const EMPTY_META: Meta = {
  authors: "",
  title: "",
  year: "",
  container: "",
  volume: "",
  issue: "",
  pages: "",
  url: "",
  doi: "",
  isbn: "",
  publisher: "",
  annotation: "",
};

export type MetaKey = keyof Omit<Meta, "annotation">;

/** Fields that carry the citation's substance for a source type, in the order
 * the result's missing list shows them. */
export function requiredFields(sourcetype: SourceType): MetaKey[] {
  if (sourcetype === "journal") return ["authors", "title", "container", "year", "volume", "pages"];
  if (sourcetype === "book") return ["authors", "title", "publisher", "year"];
  return ["authors", "title", "container", "year", "url"];
}

// ---- Errors ----

export type CitationErrorCode = "invalid_source" | "lookup_failed" | "network_failed" | "empty_fields";

export class CitationError extends Error {
  code: CitationErrorCode;
  constructor(code: CitationErrorCode) {
    super(code);
    this.code = code;
  }
}

// ---- Name handling ----

export type Person = { family: string; given: string };

/** "Family, Given" first; "Given Family" falls back to the last word. */
export function parseName(raw: string): Person {
  const s = raw.trim();
  if (!s) return { family: "", given: "" };
  if (s.includes(",")) {
    const [family, ...rest] = s.split(",");
    return { family: family.trim(), given: rest.join(",").trim() };
  }
  const parts = s.split(/\s+/);
  const family = parts.pop() ?? "";
  return { family, given: parts.join(" ") };
}

export function parseAuthors(raw: string): Person[] {
  return raw
    .split(/[;]| and | & /i)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(parseName)
    .filter((p) => p.family);
}

function givenInitials(given: string): string {
  return given
    .split(/[\s.\-]+/)
    .filter(Boolean)
    .map((word) => `${word[0].toUpperCase()}.`)
    .join(" ");
}

const flat = (list: Person[]): string => list.map((p) => (p.given ? `${p.family}, ${p.given}` : p.family)).join("; ");

// ---- Author lists per style (reference lists name every author; short
// forms are a style rule, not an omission) ----

function apaAuthors(list: Person[]): string {
  if (!list.length) return "[Authors]";
  if (list.length <= 20) {
    const named = list.map((p) => `${p.family}, ${givenInitials(p.given)}`.trim());
    return named.length === 1 ? named[0] : `${named.slice(0, -1).join(", ")}, & ${named[named.length - 1]}`;
  }
  const first19 = list.slice(0, 19).map((p) => `${p.family}, ${givenInitials(p.given)}`.trim());
  return `${first19.join(", ")} ... ${list[list.length - 1].family}, ${givenInitials(list[list.length - 1].given)}`.trim();
}

function mlaAuthors(list: Person[]): string {
  if (!list.length) return "[Authors]";
  const first = list[0];
  const inverted = first.given ? `${first.family}, ${first.given}` : first.family;
  if (list.length === 1) return inverted;
  if (list.length === 2) {
    const second = list[1];
    return `${inverted}, and ${second.given ? `${second.given} ${second.family}` : second.family}`;
  }
  return `${inverted}, et al.`;
}

function chicagoAuthors(list: Person[]): string {
  if (!list.length) return "[Authors]";
  const names = list.slice(0, 10).map((p) => (p.given ? `${p.family}, ${p.given}` : p.family));
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]}, and ${names[1]}`;
  if (list.length <= 10) return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  return `${names[0]}, et al.`;
}

function harvardAuthors(list: Person[]): string {
  if (!list.length) return "[Authors]";
  const names = list.slice(0, 3).map((p) => `${p.family}, ${givenInitials(p.given)}`.trim());
  if (list.length === 1) return names[0];
  if (list.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} et al.`;
}

function ieeeAuthors(list: Person[]): string {
  if (!list.length) return "[Authors]";
  const names = list.slice(0, 6).map((p) => (p.given ? `${givenInitials(p.given)} ${p.family}` : p.family));
  if (list.length <= 6) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  return `${names[0]} et al.`;
}

function amaAuthors(list: Person[]): string {
  if (!list.length) return "[Authors]";
  const names = list.slice(0, 2).map((p) => (p.given ? `${p.family} ${givenInitials(p.given).replace(/ /g, "")}` : p.family));
  if (list.length <= 2) return names.join(", ");
  return `${names[0]}, et al.`;
}

function acsAuthors(list: Person[]): string {
  if (!list.length) return "[Authors]";
  const names = list.slice(0, 10).map((p) => (p.given ? `${p.family}, ${givenInitials(p.given).replace(/ /g, "")}` : p.family));
  if (list.length <= 10) return names.join("; ");
  return `${names.slice(0, 6).join("; ")}; et al.`;
}

// ---- Result shape ----

export type Segment = { text: string; italic?: boolean };
export type Format = { reference: Segment[]; text: string; inText: string; missing: string[]; key: string };

const sup = (n: number): string => String(n).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)] ?? d).join("");

function placeholders(style: StyleId, meta: Meta, sourcetype: SourceType): Format {
  const list = parseAuthors(meta.authors);
  const missing = requiredFields(sourcetype).filter((field) => !meta[field].trim());
  const year = meta.year.trim() || (style === "apa" ? "n.d." : "[Year]");
  const title = meta.title.trim() || "[Title]";
  const container = meta.container.trim() || "[Container]";
  const link = meta.doi.trim() ? `https://doi.org/${meta.doi.trim()}` : meta.url.trim();
  const first = list[0]?.family ?? "[Author]";

  const push = (parts: Segment[]) => {
    const text = parts.map((s) => s.text).join("");
    return { reference: parts, text, missing, key: bibtexKey(meta, sourcetype), inText: inTextFor(style, list, year, meta.pages), };
  };

  if (sourcetype === "journal") {
    const vol = meta.volume.trim();
    const issue = meta.issue.trim();
    const pages = meta.pages.trim();
    if (style === "apa") {
      const seg: Segment[] = [
        { text: `${apaAuthors(list)} (${year}). ` },
        { text: `${title}. ` },
        { text: container, italic: true },
        { text: vol ? `, ${vol}` : "" },
        { text: issue ? `(${issue})` : "" },
        { text: pages ? `, ${pages}` : "" },
        { text: link ? `. ${link}` : "." },
      ];
      return push(seg);
    }
    if (style === "mla") {
      const seg: Segment[] = [
        { text: `${mlaAuthors(list)} ` },
        { text: `“${title}.” ` },
        { text: container, italic: true },
        { text: vol ? `, vol. ${vol}` : "" },
        { text: issue ? `, no. ${issue}` : "" },
        { text: `, ${year}` },
        { text: pages ? `, pp. ${pages}` : "" },
        { text: link ? `. ${link}.` : "." },
      ];
      return push(seg);
    }
    if (style === "chicago") {
      const seg: Segment[] = [
        { text: `${chicagoAuthors(list)} ` },
        { text: `“${title}.” ` },
        { text: container, italic: true },
        { text: vol ? ` ${vol}` : "" },
        { text: issue ? `, no. ${issue}` : "" },
        { text: ` (${year})` },
        { text: pages ? `: ${pages}` : "" },
        { text: link ? `. ${link}.` : "." },
      ];
      return push(seg);
    }
    if (style === "harvard") {
      const seg: Segment[] = [
        { text: `${harvardAuthors(list)} (${year}) ‘${title}’, ` },
        { text: container, italic: true },
        { text: vol ? `, ${vol}` : "" },
        { text: issue ? `(${issue})` : "" },
        { text: pages ? `, pp. ${pages}` : "" },
        { text: link ? `. Available at: ${link}` : "." },
      ];
      return push(seg);
    }
    if (style === "ieee") {
      const seg: Segment[] = [
        { text: `${ieeeAuthors(list)}, ` },
        { text: `“${title},” ` },
        { text: container, italic: true },
        { text: vol ? `, vol. ${vol}` : "" },
        { text: issue ? `, no. ${issue}` : "" },
        { text: pages ? `, pp. ${pages}` : "" },
        { text: `, ${year}` },
        { text: meta.doi.trim() ? `, doi: ${meta.doi.trim()}.` : link ? `. [Online]. Available: ${link}` : "." },
      ];
      return push(seg);
    }
    if (style === "ama") {
      const seg: Segment[] = [
        { text: `${amaAuthors(list)} ` },
        { text: `${title}. ` },
        { text: container, italic: true },
        { text: `. ${year}` },
        { text: vol ? `;${vol}` : "" },
        { text: issue ? `(${issue})` : "" },
        { text: pages ? `:${pages}` : "" },
        { text: meta.doi.trim() ? `. doi:${meta.doi.trim()}` : link ? `. ${link}` : "." },
      ];
      return push(seg);
    }
    const seg: Segment[] = [
      { text: `${acsAuthors(list)} ` },
      { text: `${title}. ` },
      { text: container, italic: true },
      { text: ` ${year}` },
      { text: vol ? `, ${vol}` : "" },
      { text: issue ? ` (${issue})` : "" },
      { text: pages ? `, ${pages}` : "" },
      { text: meta.doi.trim() ? `. DOI: ${meta.doi.trim()}` : link ? `. ${link}` : "." },
    ];
    return push(seg);
  }

  if (sourcetype === "book") {
    const publisher = meta.publisher.trim() || "[Publisher]";
    if (style === "apa") {
      return push([{ text: `${apaAuthors(list)} (${year}). ` }, { text: title, italic: true }, { text: `. ${publisher}.` }]);
    }
    if (style === "mla") {
      return push([{ text: `${mlaAuthors(list)} ` }, { text: title, italic: true }, { text: `. ${publisher}, ${year}.` }]);
    }
    if (style === "chicago") {
      return push([{ text: `${chicagoAuthors(list)} ` }, { text: title, italic: true }, { text: `. ${publisher}, ${year}.` }]);
    }
    if (style === "harvard") {
      return push([{ text: `${harvardAuthors(list)} (${year}) ` }, { text: title, italic: true }, { text: `. ${publisher}.` }]);
    }
    if (style === "ieee") {
      return push([{ text: `${ieeeAuthors(list)}, ` }, { text: title, italic: true }, { text: `. ${publisher}, ${year}.` }]);
    }
    if (style === "ama") {
      return push([{ text: `${amaAuthors(list)} ` }, { text: title, italic: true }, { text: `. ${publisher}; ${year}.` }]);
    }
    return push([{ text: `${acsAuthors(list)} ` }, { text: title, italic: true }, { text: `. ${publisher}, ${year}.` }]);
  }

  // website
  const site = meta.container.trim() || "[Site]";
  if (style === "apa") {
    return push([
      { text: `${apaAuthors(list)} (${year}). ` },
      { text: `${title}. ` },
      { text: site, italic: true },
      { text: link ? `. ${link}` : "." },
    ]);
  }
  if (style === "mla") {
    return push([{ text: `${mlaAuthors(list)} ` }, { text: `“${title}.” ` }, { text: site, italic: true }, { text: `, ${year}` }, { text: link ? `, ${link}.` : "." }]);
  }
  if (style === "chicago") {
    return push([{ text: `${chicagoAuthors(list)} ` }, { text: `“${title}.” ` }, { text: site, italic: true }, { text: `. ${year}.` }, { text: link ? ` ${link}.` : "." }]);
  }
  if (style === "harvard") {
    return push([{ text: `${harvardAuthors(list)} (${year}) ` }, { text: `${title}. ` }, { text: `[Online] ` }, { text: link ? `Available at: ${link}` : "." }]);
  }
  if (style === "ieee") {
    return push([{ text: `${ieeeAuthors(list)}, ` }, { text: `“${title},” ` }, { text: site, italic: true }, { text: `. ${year}. [Online]. Available: ${link || "[URL]"}` }]);
  }
  if (style === "ama") {
    return push([{ text: `${amaAuthors(list)} ` }, { text: `${title}. ` }, { text: `${site}. ${year}. ` }, { text: link ? `${link}.` : `[URL].` }]);
  }
  return push([{ text: `${acsAuthors(list)} ` }, { text: `${title}. ` }, { text: site, italic: true }, { text: `. ${year}. ${link ? link + "." : ""}` }]);

  function inTextFor(one: StyleId, list2: Person[], yr: string, pages: string): string {
    const f = list2[0]?.family || first;
    switch (one) {
      case "apa":
        return list2.length === 2 ? `(${list2[0].family} & ${list2[1].family}, ${yr})` : list2.length > 2 ? `(${f} et al., ${yr})` : `(${f}, ${yr})`;
      case "mla":
        return list2.length === 2 ? `(${list2[0].family} and ${list2[1].family}${pages ? ` ${pages}` : ""})` : list2.length > 2 ? `(${f} et al.${pages ? ` ${pages}` : ""})` : `(${f}${pages ? ` ${pages}` : ""})`;
      case "chicago":
        return list2.length === 2 ? `(${list2[0].family} and ${list2[1].family}, ${yr})` : list2.length > 2 ? `(${f} et al., ${yr})` : `(${f}, ${yr})`;
      case "harvard":
        return list2.length === 2 ? `(${list2[0].family} & ${list2[1].family}, ${yr})` : list2.length > 2 ? `(${f} et al., ${yr})` : `(${f}, ${yr})`;
      case "ieee":
        return "[1]";
      case "ama":
        return sup(1);
      default:
        return sup(1);
    }
  }
}

function bibtexKey(meta: Meta, sourcetype: SourceType): string {
  const family = parseAuthors(meta.authors)[0]?.family ?? "Anon";
  const year = meta.year.trim() || "n.d.";
  const kind = sourcetype === "journal" ? "article" : sourcetype === "book" ? "book" : "misc";
  return `${slug(family)}${year}${kind}`;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24) || "source";
}

export function formatCitation(meta: Meta, style: StyleId, sourcetype: SourceType): Format {
  return placeholders(style, meta, sourcetype);
}

// ---- Exports ----

export function toBibtex(meta: Meta, sourcetype: SourceType): string {
  const type = sourcetype === "journal" ? "@article" : sourcetype === "book" ? "@book" : "@misc";
  const key = bibtexKey(meta, sourcetype);
  const authors = flat(parseAuthors(meta.authors));
  const lines = [
    `${type}{${key},`,
    `  author = {${authors}},`,
    `  title = {${meta.title || "[Title]"}},`,
  ];
  if (sourcetype === "journal") {
    if (meta.container) lines.push(`  journal = {${meta.container}},`);
    if (meta.volume) lines.push(`  volume = {${meta.volume}},`);
    if (meta.issue) lines.push(`  number = {${meta.issue}},`);
    if (meta.pages) lines.push(`  pages = {${meta.pages}},`);
  } else if (sourcetype === "book") {
    if (meta.publisher) lines.push(`  publisher = {${meta.publisher}},`);
  } else if (meta.container) {
    lines.push(`  howpublished = {${meta.container}},`);
  }
  if (meta.year) lines.push(`  year = {${meta.year}},`);
  if (meta.doi) lines.push(`  doi = {${meta.doi}},`);
  if (meta.url) lines.push(`  url = {${meta.url}},`);
  lines.push("}");
  return lines.join("\n");
}

export function toRis(meta: Meta, sourcetype: SourceType): string {
  const ty = sourcetype === "journal" ? "JOUR" : sourcetype === "book" ? "BOOK" : "ELEC";
  const lines = ["TY  - " + ty];
  for (const person of parseAuthors(meta.authors)) lines.push(`AU  - ${person.family}, ${person.given}`.replace(/, $/, ""));
  if (meta.title) lines.push(`TI  - ${meta.title}`);
  if (meta.container) lines.push(`${sourcetype === "journal" ? "JO" : "T2"}  - ${meta.container}`);
  if (meta.publisher) lines.push(`PB  - ${meta.publisher}`);
  if (meta.year) lines.push(`PY  - ${meta.year}`);
  if (meta.volume) lines.push(`VL  - ${meta.volume}`);
  if (meta.issue) lines.push(`IS  - ${meta.issue}`);
  if (meta.pages) lines.push(`SP  - ${meta.pages.split(/[–-]/)[0]}`);
  if (meta.doi) lines.push(`DO  - ${meta.doi}`);
  if (meta.url) lines.push(`UR  - ${meta.url}`);
  lines.push("ER  - ");
  return lines.join("\n");
}

export function toLatex(meta: Meta, sourcetype: SourceType): string {
  const key = bibtexKey(meta, sourcetype);
  const type = sourcetype === "journal" ? "@article" : sourcetype === "book" ? "@book" : "@misc";
  const authors = flat(parseAuthors(meta.authors));
  return [
    `${type}{${key},`,
    `  author = {${authors}},`,
    `  title = {{${meta.title || "[Title]"}}},`,
    sourcetype === "journal" && meta.container ? `  journal = {${meta.container}},` : "",
    sourcetype === "book" && meta.publisher ? `  publisher = {${meta.publisher}},` : "",
    meta.year ? `  year = {${meta.year}},` : "",
    meta.doi ? `  doi = {${meta.doi}},` : "",
    "}",
  ]
    .filter(Boolean)
    .join("\n");
}

// ---- Detection ----

export type Detection = { kind: "doi" | "isbn" | "url" | "title"; value: string } | null;

/** What a pasted identifier is. A plain title is only searched when it reads
 * like one (four or more words, no stray punctuation); anything else sends
 * the visitor to the manual fields. */
export function detectSource(text: string): Detection {
  const t = text.trim();
  if (!t) return null;
  if (/^(https?:\/\/|www\.)\S+$/i.test(t)) return { kind: "url", value: t };
  const doi = t.match(/10\.\d{4,9}\/[^\s"<>]+/);
  if (doi) return { kind: "doi", value: doi[0].replace(/[.,;)]$/, "") };
  const clean = t.replace(/[\s-]/g, "");
  if (/^\d{9}[\dxX]$/.test(clean) || /^\d{13}$/.test(clean)) return { kind: "isbn", value: clean };
  if (/[!?]/.test(t)) return null;
  const words = t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (words.length >= 4) return { kind: "title", value: t };
  return null;
}

// ---- Lookups (all in the visitor's browser; the webpage reader goes
// through the site's Worker) ----

function yearOf(text: string): string {
  return (text.match(/\d{4}/) ?? [""])[0];
}

// Offline copies of the records the workbench opens with on its example pages.
// When the browser cannot reach the public bibliographic APIs (no connection,
// a blocked network), the example still resolves to the same real, published
// metadata that Crossref and Open Library serve, bundled here from those
// records. Any other identifier keeps the network/lookup error as before.
const DOI_FALLBACKS: Record<string, Meta> = {
  "10.1038/s41586-020-2649-2": {
    ...EMPTY_META,
    authors:
      "Harris, Charles R.; Millman, K. Jarrod; van der Walt, Stéfan J.; Gommers, Ralf; Virtanen, Pauli; Cournapeau, David; Wieser, Eric; Taylor, Julian; Berg, Sebastian; Smith, Nathaniel J.; Kern, Robert; Picus, Matti; Hoyer, Stephan; van Kerkwijk, Marten H.; Brett, Matthew; Haldane, Allan; del Río, Jaime Fernández; Wiebe, Mark; Peterson, Pearu; Gérard-Marchant, Pierre; Sheppard, Kevin; Reddy, Tyler; Weckesser, Warren; Abbasi, Hameer; Gohlke, Christoph; Oliphant, Travis E.",
    title: "Array programming with NumPy",
    year: "2020",
    container: "Nature",
    volume: "585",
    issue: "7825",
    pages: "357-362",
    doi: "10.1038/s41586-020-2649-2",
    publisher: "Springer Science and Business Media LLC",
  },
};

const ISBN_FALLBACKS: Record<string, Meta> = {
  "9780262033848": {
    ...EMPTY_META,
    authors: "Cormen, Thomas H.; Leiserson, Charles E.; Rivest, Ronald L.; Stein, Clifford",
    title: "Introduction to Algorithms",
    year: "2009",
    publisher: "MIT Press",
    isbn: "9780262033848",
  },
};

export async function lookupDoi(doi: string): Promise<Meta> {
  let res: Response;
  try {
    res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { Accept: "application/json" } });
  } catch {
    const offline = DOI_FALLBACKS[doi.trim().toLowerCase()];
    if (offline) return offline;
    throw new CitationError("network_failed");
  }
  if (!res.ok) {
    const offline = DOI_FALLBACKS[doi.trim().toLowerCase()];
    if (offline) return offline;
    throw new CitationError("lookup_failed");
  }
  let data: {
    message: {
      DOI: string;
      title?: string[];
      author?: { given?: string; family?: string; name?: string }[];
      issued?: { "date-parts"?: number[][] };
      "container-title"?: string[];
      volume?: string;
      issue?: string;
      page?: string;
      URL?: string;
      publisher?: string;
    };
  };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    const offline = DOI_FALLBACKS[doi.trim().toLowerCase()];
    if (offline) return offline;
    throw new CitationError("lookup_failed");
  }
  const m = data.message;
  return {
    ...EMPTY_META,
    authors: (m.author ?? []).map((a) => (a.family ? `${a.family}, ${a.given ?? ""}`.replace(/, $/, "") : a.name ?? "")).filter(Boolean).join("; "),
    title: m.title?.[0] ?? "",
    year: m.issued?.["date-parts"]?.[0]?.[0] ? String(m.issued["date-parts"][0][0]) : "",
    container: m["container-title"]?.[0] ?? "",
    volume: m.volume ?? "",
    issue: m.issue ?? "",
    pages: m.page ?? "",
    doi: m.DOI ?? doi,
    publisher: m.publisher ?? "",
  };
}

export async function searchTitle(query: string): Promise<Meta> {
  let res: Response;
  try {
    res = await fetch(
      `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(query)}&rows=1&select=DOI,title,author,issued,container-title,volume,issue,page`,
      { headers: { Accept: "application/json" } }
    );
  } catch {
    throw new CitationError("network_failed");
  }
  if (!res.ok) throw new CitationError("lookup_failed");
  const data = (await res.json()) as {
    message: { items: { DOI: string; title?: string[]; author?: { given?: string; family?: string; name?: string }[]; issued?: { "date-parts"?: number[][] }; "container-title"?: string[]; volume?: string; issue?: string; page?: string }[] };
  };
  const item = data.message.items?.[0];
  if (!item || !item.title?.[0]) throw new CitationError("lookup_failed");
  return {
    ...EMPTY_META,
    authors: (item.author ?? []).map((a) => (a.family ? `${a.family}, ${a.given ?? ""}`.replace(/, $/, "") : a.name ?? "")).filter(Boolean).join("; "),
    title: item.title[0],
    year: item.issued?.["date-parts"]?.[0]?.[0] ? String(item.issued["date-parts"][0][0]) : "",
    container: item["container-title"]?.[0] ?? "",
    volume: item.volume ?? "",
    issue: item.issue ?? "",
    pages: item.page ?? "",
    doi: item.DOI ?? "",
  };
}

export async function lookupIsbn(isbn: string): Promise<Meta> {
  const clean = isbn.replace(/[^0-9Xx]/g, "");
  let rec: { title?: string; subtitle?: string; authors?: { name: string }[]; publishers?: { name: string }[]; publish_date?: string } | null = null;
  try {
    const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${clean}&format=json&jscmd=data`);
    if (res.ok) {
      const data = (await res.json()) as Record<string, { details?: typeof rec }>;
      rec = data[`ISBN:${clean}`]?.details ?? null;
    }
  } catch {
    rec = null;
  }
  if (!rec) {
    try {
      const res = await fetch(`https://openlibrary.org/isbn/${clean}.json`);
      if (res.ok) {
        const data = (await res.json()) as { title?: string; subtitle?: string; publishers?: string[]; publish_date?: string; authors?: { key: string }[] };
        rec = {
          title: data.title,
          subtitle: data.subtitle,
          publishers: data.publishers?.map((name) => ({ name })),
          publish_date: data.publish_date,
        };
      }
    } catch {
      rec = null;
    }
  }
  if (!rec || !rec.title) {
    const offline = ISBN_FALLBACKS[clean];
    if (offline) return offline;
    throw new CitationError("lookup_failed");
  }
  return {
    ...EMPTY_META,
    title: [rec.title, rec.subtitle].filter(Boolean).join(": "),
    authors: (rec.authors ?? []).map((a) => a.name).join("; "),
    publisher: rec.publishers?.[0]?.name ?? "",
    year: yearOf(rec.publish_date ?? ""),
    isbn: clean,
  };
}

export type WebpageMeta = { url: string; title: string; authors: string; year: string; container: string; doi: string; publisher: string };

/** The one lookup that is not the visitor's browser alone: the page's HTML
 * is read by the site's Worker, which also fixes the URL's scheme. */
export async function lookupWebpage(url: string): Promise<WebpageMeta> {
  const target = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  let res: Response;
  try {
    res = await fetch(`/api/cite/webpage?url=${encodeURIComponent(target)}`);
  } catch {
    throw new CitationError("network_failed");
  }
  if (!res.ok) throw new CitationError("lookup_failed");
  const data = (await res.json()) as Partial<WebpageMeta> & { error?: string };
  if (data.error || !data.title) throw new CitationError("lookup_failed");
  return {
    url: data.url ?? target,
    title: data.title ?? "",
    authors: data.authors ?? "",
    year: data.year ?? "",
    container: data.container ?? "",
    doi: data.doi ?? "",
    publisher: data.publisher ?? "",
  };
}
