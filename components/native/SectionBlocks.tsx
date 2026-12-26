import { renderCopy } from "@/lib/render-copy";

export type SectionItem = { title?: string; body?: string };
export type SectionTable = { head?: string[]; rows?: string[][] };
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

function renderTable(table: SectionTable) {
  return (
    <div className="ss-scroll">
      <table className="copy-table">
        {table.head ? (
          <thead>
            <tr>
              {table.head.map((head) => (
                <th key={head} scope="col">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {table.rows?.map((row) => (
            <tr key={row[0]}>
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
            {section.items.map((item) => {
              const paras = (item.body ?? "").split("\n\n");
              return (
                <li key={item.title}>
                  <strong>{item.title}</strong>
                  {paras.map((para, i) => (
                    // First paragraph of a multi-paragraph card is the scan
                    // lead; the rest sit smaller as supporting detail so a
                    // stack of cards reads as headline → lead → detail.
                    <p key={i} className={i === 0 && paras.length > 1 ? "card-lead" : "card-detail"}>
                      {renderCopy(para)}
                    </p>
                  ))}
                </li>
              );
            })}
          </ul>
        )
      ) : null}
    </section>
  );
}
