import { renderCopy } from "@/lib/render-copy";

export type SectionItem = { title?: string; body?: string };
export type SectionTableRow = string[] | { cells?: string[] };
export type SectionTable = {
  head?: string[];
  columns?: string[];
  caption?: string;
  lastCheckedAt?: string;
  rows?: SectionTableRow[];
};
export type SectionMedia = { src: string; alt: string; caption?: string; credit?: string };
export type PageSection = {
  id: string;
  title?: string;
  body?: string;
  items?: SectionItem[];
  steps?: SectionItem[];
  table?: SectionTable;
  table2?: SectionTable;
  layout?: "cards" | "points";
  media?: SectionMedia;
};

function formatDate(iso: string) {
  const parsed = new Date(`${iso}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? iso
    : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(parsed);
}

/** The copy's tables arrive in two shapes: {head, rows: string[][]} and
 * {caption, columns, rows: [{cells}]}. Both render the same table; a
 * contract's lastCheckedAt is stated once, beside its table. */
function renderTable(table: SectionTable) {
  const head = table.head ?? table.columns;
  const rows = (table.rows ?? []).map((row) => (Array.isArray(row) ? row : row.cells ?? []));
  return (
    <>
      <div className="ss-scroll">
        <table className="copy-table">
          {table.caption ? <caption className="table-caption">{table.caption}</caption> : null}
          {head?.length ? (
            <thead>
              <tr>
                {head.map((cell) => (
                  <th key={cell} scope="col">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {rows.map((row, ri) => (
              <tr key={row[0] ?? ri}>
                {row.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row">
                      {renderCopy(cell)}
                    </th>
                  ) : (
                    <td key={i}>{renderCopy(cell)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <p className="table-checked">
          Checked <time dateTime={table.lastCheckedAt}>{formatDate(table.lastCheckedAt)}</time>
        </p>
      ) : null}
    </>
  );
}

// Shared renderer for the content sections both native pages serve: body, an
// optional figure, the how-it-works steps, a scannable table, and items as
// either an equal-card grid or a full-width points list.
export function renderSection(section: PageSection) {
  return (
    <section key={section.id} id={section.id} className="page-section">
      {section.title ? <h2>{section.title}</h2> : null}
      {section.body ? <p>{renderCopy(section.body)}</p> : null}
      {section.media ? (
        <figure className="section-media">
          <img src={section.media.src} alt={section.media.alt} width={975} height={1300} loading="lazy" />
          <figcaption>
            {section.media.caption}
            {section.media.credit ? <span className="media-credit"> Photo: {section.media.credit}.</span> : null}
          </figcaption>
        </figure>
      ) : null}
      {section.steps?.length ? (
        <ol className="steps">
          {section.steps.map((step) => (
            <li key={step.title}>
              <strong>{step.title}</strong>
              <span>{renderCopy(step.body || "")}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {section.table ? renderTable(section.table) : null}
      {section.table2 ? renderTable(section.table2) : null}
      {section.items?.length ? (
        section.layout === "points" ? (
          <ul className="points">
            {section.items.map((item) => (
              <li key={item.title}>
                <strong>{item.title}</strong>
                <span>{renderCopy(item.body || "")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="cards">
            {section.items.map((item) => (
              <li key={item.title}>
                <strong>{item.title}</strong>
                {(item.body ?? "")
                  .split("\n\n")
                  .map((para) => (
                    <p key={para.slice(0, 48)}>{renderCopy(para)}</p>
                  ))}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}
