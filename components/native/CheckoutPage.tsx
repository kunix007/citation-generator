import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { CitationTool } from "@/components/native/CitationTool";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderCopy } from "@/lib/render-copy";
import checkout from "@/content/checkout.json";

export function CheckoutPage() {
  const t = uiStringsFor(siteConfig.language);
  const copy = checkout as { h1: string; heroText?: string; sections?: { id: string; title?: string; body?: string }[] };
  return (
    <>
      <SiteHeader config={siteConfig as SiteConfig} />
      <main id="content" className="price-wrap">
        <h1>{copy.h1}</h1>
        {copy.heroText ? <p>{renderCopy(copy.heroText)}</p> : null}
        <CitationTool t={t} id="tool" />
        {(copy.sections ?? []).map((section) => (
          <section key={section.id} id={section.id}>
            {section.title ? <h2>{section.title}</h2> : null}
            {section.body ? <p>{renderCopy(section.body)}</p> : null}
          </section>
        ))}
      </main>
      <SiteFooter config={siteConfig as SiteConfig} />
    </>
  );
}
