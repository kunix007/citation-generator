/** APA 7, MLA 9, Chicago notes-bibliography, Harvard author-date. Client-safe. */

export type StyleId = "apa7" | "mla9" | "chicago" | "harvard" | "ieee";

export type Work = {
  authors: string[];
  year: string;
  title: string;
  source: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  url: string;
  publisher: string;
  place: string;
  type: "article" | "book" | "web" | "unknown";
};

const GAP = {
  author: "[Author]",
  year: "[Year]",
  title: "[Title]",
  source: "[Source]",
};

export function looksLikeDoi(raw: string): string | null {
  const s = raw.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  const m = s.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i);
  return m ? m[0].replace(/[.,;]+$/, "") : null;
}

export function looksLikeUrl(raw: string): string | null {
  const s = raw.trim();
  if (/^https?:\/\/\S+\.\S+/i.test(s) || /^www\.\S+\.\S+/i.test(s)) return s;
  return null;
}

export function looksLikeIsbn(raw: string): string | null {
  const digits = raw.replace(/[^0-9Xx]/g, "");
  if (digits.length === 10 || digits.length === 13) return digits;
  return null;
}

export function emptyWork(): Work {
  return {
    authors: [],
    year: "",
    title: "",
    source: "",
    volume: "",
    issue: "",
    pages: "",
    doi: "",
    url: "",
    publisher: "",
    place: "",
    type: "unknown",
  };
}

function familyGiven(name: string): { family: string; given: string } {
  const t = name.trim();
  if (!t) return { family: "", given: "" };
  if (t.includes(",")) {
    const [family, given] = t.split(",");
    return { family: family.trim(), given: (given || "").trim() };
  }
  const parts = t.split(/\s+/);
  if (parts.length === 1) return { family: parts[0], given: "" };
  return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(" ") };
}

function initials(given: string): string {
  return given
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + ".")
    .join(" ");
}

function apaAuthors(authors: string[]): string {
  if (!authors.length) return GAP.author;
  const bits = authors.map((n) => {
    const { family, given } = familyGiven(n);
    return given ? `${family}, ${initials(given)}` : family;
  });
  if (bits.length === 1) return bits[0];
  if (bits.length === 2) return `${bits[0]}, & ${bits[1]}`;
  if (bits.length > 20) return `${bits.slice(0, 19).join(", ")}, ... ${bits[bits.length - 1]}`;
  return `${bits.slice(0, -1).join(", ")}, & ${bits[bits.length - 1]}`;
}

function mlaAuthors(authors: string[]): string {
  if (!authors.length) return GAP.author;
  const first = familyGiven(authors[0]);
  const head = first.given ? `${first.family}, ${first.given}` : first.family;
  if (authors.length === 1) return head;
  if (authors.length === 2) {
    const second = familyGiven(authors[1]);
    return `${head}, and ${second.given} ${second.family}`.trim();
  }
  return `${head}, et al.`;
}

function chicagoAuthors(authors: string[]): string {
  if (!authors.length) return GAP.author;
  const first = familyGiven(authors[0]);
  const head = first.given ? `${first.family}, ${first.given}` : first.family;
  if (authors.length === 1) return head;
  const rest = authors.slice(1).map((n) => {
    const p = familyGiven(n);
    return `${p.given} ${p.family}`.trim();
  });
  if (rest.length === 1) return `${head}, and ${rest[0]}`;
  return `${head}, ${rest.slice(0, -1).join(", ")}, and ${rest[rest.length - 1]}`;
}

function harvardAuthors(authors: string[]): string {
  if (!authors.length) return GAP.author;
  const bits = authors.map((n) => {
    const { family, given } = familyGiven(n);
    return given ? `${family}, ${initials(given)}` : family;
  });
  if (bits.length === 1) return bits[0];
  if (bits.length === 2) return `${bits[0]} and ${bits[1]}`;
  if (bits.length > 3) return `${bits[0]} et al.`;
  return `${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}`;
}

function ieeeAuthors(authors: string[]): string {
  // IEEE Editorial Style Manual: initials before the surname (T. H. Cormen,
  // not Cormen, T. H.), "and" before the last author, and more than six
  // authors takes the first author plus et al.
  if (!authors.length) return GAP.author;
  const bits = authors.map((n) => {
    const { family, given } = familyGiven(n);
    return given ? `${initials(given)} ${family}` : family;
  });
  if (bits.length === 1) return bits[0];
  if (bits.length > 6) return `${bits[0]} et al.`;
  return `${bits.slice(0, -1).join(", ")}, and ${bits[bits.length - 1]}`;
}

function sentenceCase(title: string): string {
  if (!title) return GAP.title;
  const lower = title.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function formatReference(style: StyleId, work: Work): string {
  const year = work.year || GAP.year;
  const title = work.title || GAP.title;
  const source = work.source || GAP.source;
  const doiBit = work.doi ? `https://doi.org/${work.doi}` : work.url || "";

  if (style === "apa7") {
    const t = sentenceCase(title);
    const vol = work.volume ? (work.issue ? `${work.volume}(${work.issue})` : work.volume) : "";
    const loc = [vol, work.pages].filter(Boolean).join(", ");
    const container = work.type === "book" ? work.publisher || source : source;
    const tail = [container !== GAP.source ? container : source, loc, doiBit].filter(Boolean).join(", ");
    return `${apaAuthors(work.authors)} (${year}). ${t}. ${tail}.`.replace(/\s+/g, " ").replace("..", ".");
  }
  if (style === "mla9") {
    const quoted = work.type === "article" ? `“${title}.”` : `${title}.`;
    const container = work.type === "article" ? source : work.publisher || source;
    const vol = work.volume ? `vol. ${work.volume}` : "";
    const iss = work.issue ? `no. ${work.issue}` : "";
    const pages = work.pages ? `pp. ${work.pages}` : "";
    const bits = [mlaAuthors(work.authors) + ".", quoted, container + ",", vol, iss, year + ",", pages, doiBit].filter(Boolean);
    return bits.join(" ").replace(/\s+,/g, ",").replace(/,\s*$/, ".") + (doiBit ? "" : "");
  }
  if (style === "chicago") {
    const quoted = work.type === "article" ? `“${title}.”` : `${title}.`;
    const vol = work.volume ? (work.issue ? `${work.volume}, no. ${work.issue}` : work.volume) : "";
    const pages = work.pages ? `: ${work.pages}` : "";
    return `${chicagoAuthors(work.authors)}. ${year}. ${quoted} ${source}${vol ? " " + vol : ""}${pages}. ${doiBit}`.replace(/\s+/g, " ").trim();
  }
  if (style === "ieee") {
    // IEEE: numbered entries — quoted article/chapter titles, journal and book
    // titles in the source slot, and a lowercase `doi:` closing the entry.
    const quoted = work.type === "book" ? `${title}.` : `“${title},”`;
    const doiBit = work.doi
      ? `doi: ${work.doi.toLowerCase()}`
      : work.url
        ? `[Online]. Available: ${work.url}`
        : "";
    if (work.type === "book") {
      const pub = [work.place, work.publisher].filter(Boolean).join(": ");
      const tail = [pub, year].filter(Boolean).join(", ");
      return `${ieeeAuthors(work.authors)}, ${quoted} ${tail}.`.replace(/\s+/g, " ").trim();
    }
    const container = work.source && work.source !== GAP.source ? `${source},` : "";
    const yearBit = work.type === "web" ? (work.year ? `${year}.` : "") : `${year},`;
    const bits = [
      `${ieeeAuthors(work.authors)},`,
      quoted,
      container,
      work.volume ? `vol. ${work.volume},` : "",
      work.issue ? `no. ${work.issue},` : "",
      work.pages ? `pp. ${work.pages},` : "",
      yearBit,
      doiBit,
    ].filter(Boolean);
    let out = bits.join(" ").replace(/\s+/g, " ").trim().replace(/,$/, "");
    if (out && !/[.]$/.test(out)) out += ".";
    return out;
  }
  const harvardTitle = work.type === "article" ? `'${title}'` : title;
  const vol = work.volume ? work.volume + (work.issue ? `(${work.issue})` : "") : "";
  const pages = work.pages ? `pp. ${work.pages}` : "";
  return `${harvardAuthors(work.authors)} (${year}) ${harvardTitle}, ${source}${vol ? ", " + vol : ""}${pages ? ", " + pages : ""}${doiBit ? ", " + doiBit : ""}.`.replace(/\s+/g, " ");
}

export function toBibTeX(work: Work, key = "ref"): string {
  const type = work.type === "book" ? "book" : work.type === "web" ? "misc" : "article";
  const author = work.authors.join(" and ") || GAP.author;
  const lines = [
    `@${type}{${key},`,
    `  author = {${author}},`,
    `  title = {${work.title || GAP.title}},`,
    `  year = {${work.year || GAP.year}},`,
    work.source ? `  journal = {${work.source}},` : "",
    work.volume ? `  volume = {${work.volume}},` : "",
    work.issue ? `  number = {${work.issue}},` : "",
    work.pages ? `  pages = {${work.pages}},` : "",
    work.publisher ? `  publisher = {${work.publisher}},` : "",
    work.doi ? `  doi = {${work.doi}},` : "",
    work.url ? `  url = {${work.url}},` : "",
    `}`,
  ].filter(Boolean);
  return lines.join("\n");
}

type CrossrefAuthor = { given?: string; family?: string; name?: string };
type CrossrefMsg = {
  author?: CrossrefAuthor[];
  issued?: { "date-parts"?: number[][] };
  title?: string[];
  "container-title"?: string[];
  volume?: string;
  issue?: string;
  page?: string;
  DOI?: string;
  URL?: string;
  publisher?: string;
  type?: string;
};

export function workFromCrossref(msg: CrossrefMsg): Work {
  const authors = (msg.author || []).map((a) => a.name || [a.family, a.given].filter(Boolean).join(", ")).filter(Boolean);
  const year = String(msg.issued?.["date-parts"]?.[0]?.[0] || "");
  const type = msg.type === "book" || msg.type === "monograph" ? "book" : msg.type === "posted-content" ? "web" : "article";
  return {
    authors,
    year,
    title: msg.title?.[0] || "",
    source: msg["container-title"]?.[0] || msg.publisher || "",
    volume: msg.volume || "",
    issue: msg.issue || "",
    pages: msg.page || "",
    doi: msg.DOI || "",
    url: msg.URL || "",
    publisher: msg.publisher || "",
    place: "",
    type,
  };
}

export function mergeManual(base: Work, manual: Partial<Pick<Work, "authors" | "year" | "title" | "source">>): Work {
  return {
    ...base,
    authors: manual.authors && manual.authors.length ? manual.authors : base.authors,
    year: manual.year || base.year,
    title: manual.title || base.title,
    source: manual.source || base.source,
  };
}

export async function lookupDoi(doi: string): Promise<Work> {
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("crossref");
  const data = (await res.json()) as { message?: CrossrefMsg };
  if (!data.message) throw new Error("crossref");
  const work = workFromCrossref(data.message);
  work.doi = doi;
  return work;
}

export async function lookupIsbn(isbn: string): Promise<Work> {
  const res = await fetch(`https://openlibrary.org/isbn/${encodeURIComponent(isbn)}.json`);
  if (!res.ok) throw new Error("openlibrary");
  const data = (await res.json()) as {
    title?: string;
    publish_date?: string;
    publishers?: string[];
    authors?: { key?: string }[];
  };
  const year = (data.publish_date || "").match(/\d{4}/)?.[0] || "";
  return {
    ...emptyWork(),
    title: data.title || "",
    year,
    source: data.publishers?.[0] || "",
    publisher: data.publishers?.[0] || "",
    type: "book",
  };
}

/** The parenthetical in-text form. APA 7, MLA 9 and Harvard author–date;
 * Chicago notes–bibliography cites in notes, so the caller omits it there. */
function shortTitle(title: string): string {
  return title.split(/\s+/).slice(0, 4).join(" ").replace(/[,.;:!?]+$/, "") || GAP.title;
}

export function formatInText(style: StyleId, work: Work): string {
  const year = work.year || "n.d.";
  const title = work.title || GAP.title;
  const family = (name: string) => familyGiven(name).family;
  // IEEE in-text citations are bare bracketed numbers fixed by first mention.
  if (style === "ieee") return "[1]";
  if (!work.authors.length) {
    // APA 7 and MLA 9 move the title into the author slot when the page names no author.
    if (style === "mla9") return `("${shortTitle(title)}")`;
    return `("${shortTitle(title)}," ${year})`;
  }
  const first = family(work.authors[0]);
  if (style === "mla9") return `(${first})`;
  if (style === "apa7") {
    if (work.authors.length > 2) return `(${first} et al., ${year})`;
    const second = work.authors.length === 2 ? ` & ${family(work.authors[1])}` : "";
    return `(${first}${second}, ${year})`;
  }
  if (style === "harvard") {
    if (work.authors.length > 3) return `(${first} et al., ${year})`;
    const second = work.authors.length === 2 ? ` and ${family(work.authors[1])}` : "";
    return `(${first}${second}, ${year})`;
  }
  // Chicago author–date form, for lists kept in the author–date variant.
  if (work.authors.length > 2) return `(${first} et al. ${year})`;
  const second = work.authors.length === 2 ? ` and ${family(work.authors[1])}` : "";
  return `(${first}${second} ${year})`;
}

type WebpageMeta = { authors?: string[]; year?: string; title?: string; siteName?: string; url?: string };

/** A bare web address: the site's own /api/cite/webpage lookup fills what
 * the page's <meta> tags carry; the rest stays flagged, never invented. */
export async function lookupWebpage(url: string): Promise<Work> {
  const res = await fetch(`/api/cite/webpage?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error("webpage");
  const data = (await res.json()) as { ok?: boolean; work?: WebpageMeta };
  if (!data.ok || !data.work) throw new Error("webpage");
  return {
    ...emptyWork(),
    authors: data.work.authors || [],
    year: data.work.year || "",
    title: data.work.title || "",
    source: data.work.siteName || "",
    url: data.work.url || url,
    type: "web",
  };
}
