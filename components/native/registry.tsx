import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { HomePage } from "./HomePage";
import { CheckoutPage } from "./CheckoutPage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { PricingPage } from "./PricingPage";
import { PrivacyPage } from "./PrivacyPage";
import { RefundPage } from "./RefundPage";
import { TermsPage } from "./TermsPage";
import { ApaCitationGeneratorPage } from "./ApaCitationGeneratorPage";
import { BibliographyGeneratorPage } from "./BibliographyGeneratorPage";
import { HarvardReferencingGeneratorPage } from "./HarvardReferencingGeneratorPage";
import { ChicagoCitationGeneratorPage } from "./ChicagoCitationGeneratorPage";
import { IeeeCitationGeneratorPage } from "./IeeeCitationGeneratorPage";
import { MlaCitationGeneratorPage } from "./MlaCitationGeneratorPage";
import { CiteABookPage } from "./CiteABookPage";
import { CiteAJournalArticlePage } from "./CiteAJournalArticlePage";
import { CiteAWebsitePage } from "./CiteAWebsitePage";
import { ReferenceGeneratorPage } from "./ReferenceGeneratorPage";
import { AnnotatedBibliographyPage } from "./AnnotatedBibliographyPage";
import { HowToCiteAYoutubeVideoPage } from "./HowToCiteAYoutubeVideoPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/apa-citation-generator/": ApaCitationGeneratorPage,
  "/bibliography-generator/": BibliographyGeneratorPage,
  "/harvard-referencing-generator/": HarvardReferencingGeneratorPage,
  "/chicago-citation-generator/": ChicagoCitationGeneratorPage,
  "/ieee-citation-generator/": IeeeCitationGeneratorPage,
  "/mla-citation-generator/": MlaCitationGeneratorPage,
  "/cite-a-book/": CiteABookPage,
  "/cite-a-journal-article/": CiteAJournalArticlePage,
  "/cite-a-website/": CiteAWebsitePage,
  "/reference-generator/": ReferenceGeneratorPage,
  "/annotated-bibliography/": AnnotatedBibliographyPage,
  "/how-to-cite-a-youtube-video/": HowToCiteAYoutubeVideoPage,
  "/checkout/": CheckoutPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};

