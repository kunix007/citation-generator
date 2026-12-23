// The site's words for the chrome, the tool's states and its forms, keyed and
// in the site's language. Pages pass uiStringsFor(language) to client tools as
// props; a client component never imports lib/site-config. Approved page copy
// lives in content/*.json and renders from there — this file is only the words
// the site's own code writes.

export const uiStrings = {
  // Chrome
  skip: "Skip to content",
  menuOpen: "Menu",
  menuClose: "Close menu",

  // Tool: the workbench and its fields
  workbenchLabel: "Citation workbench",
  sourceLabel: "DOI, ISBN, URL or title",
  sourcePlaceholder: "For example: 10.1038/s41586-020-2649-2 — or paste a book or page title",
  workbenchHint: "The lookup runs in your browser. Nothing you paste is stored on our servers.",
  sourceTypeLabel: "Source type",
  styleLabel: "Style",

  // Primary action and its states
  needSource: "Paste a source first",
  lookupButton: "Find the source",
  formatButton: "Format citation",
  invalidSource: "Enter a valid DOI, ISBN, URL or title",
  lookupFailed: "The lookup could not reach the source. Check your connection and try again.",
  workingLine: "Reading the source's metadata…",
  exampleNote: "Try it now — no account, nothing to install.",
  progressLabel: "Building your citation",
  stepRead: "Reading the source",
  stepFill: "Filling the fields",
  stepFormat: "Formatting the entry",

  // Result
  outputHint: "Your citation appears here, ready to paste.",
  checkLine: "All {count} required fields found. Review the entry before you copy.",
  inTextLabel: "In-text",
  missingLabel: "Missing fields, marked beside them below",
  missingTag: "missing",
  copyCitation: "Copy citation",
  copied: "Copied",
  downloadBib: "Download BibTeX",
  addToList: "Add to bibliography",
  bibliographyHeading: "Your bibliography",
  removeEntry: "Remove",
  moreOptions: "More options: enter fields manually",
  fieldsFilledBy: "{count} of 7 required fields filled",
  authorsLabel: "Authors",
  titleLabel: "Title",
  yearLabel: "Year",
  containerLabel: "Container (journal, publisher or site)",
  volumeLabel: "Volume",
  issueLabel: "Issue",
  pagesLabel: "Pages",
  publisherLabel: "Publisher",
  urlLabel: "URL",
  doiLabel: "DOI",
  isbnLabel: "ISBN",
  annotationLabel: "Annotation",
  annotationPlaceholder: "Two or three sentences evaluating this source…",
  moreFormats: "Other styles",

  // Library
  saveLibrary: "Save to library",
  signInToSave: "Sign in to save",
  savedToLibrary: "Saved to your library",
  browserOnlyNote: "Exports happen in your browser.",

  // Offer card
  offerListTitle: "Keep your bibliography in the cloud",
  offerExportTitle: "Download in more formats",
  offerBullet1: "Reference lists saved across devices",
  offerBullet2: "Downloads in BibTeX, LaTeX and DOCX",
  offerBullet3: "Unlimited entries with Plus",
  offerWorkaround: "On the free plan you can copy your bibliography as BibTeX.",

  // Paywall cards
  planBadge: "Plus",
  remaining: "{count} left this month",
  notNow: "Not now",
  waitCompare: "{plan} formats a page with no DOI without the wait",
  limitTitle: "Your free plan holds one list at a time",
  limitWorkaround: "You can export the list you have, then start a new one.",
  offerTitle: "Upgrade to Plus",
  offerButton: "Get {plan} — {intro} first month, then {price}/month",
  offerButtonFlat: "Get {plan} — {price}/month",
  offerButtonAnnual: "Get {plan} — {price}/year",
  offerTerms: "Renews at {price}/month. Cancel anytime.",
  offerTermsFlat: "Renews at {price}/month. Cancel anytime.",
  offerAnnualTerms: "That’s {perMonth}/month, billed {price} yearly. Save {save}%.",

  // Pricing words
  annual: "Annual",
  monthly: "Monthly",
  recommended: "Recommended",
  perMonth: "/month",
  billedYearly: "billed yearly",

  // Page chrome
  faqTitle: "Questions about this tool",
  closingLine: "Ready to format your first citation?",
  closingAction: "Back to the tool",
  lastUpdatedLabel: "Last updated:",

  // Contact form
  contactName: "Name",
  contactEmail: "Your email",
  contactMessage: "Message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStored: "Message stored. We reply within two working days.",
  contactFailed: "The message could not be stored. Try again shortly.",

  // Account area
  signIn: "Sign in",
  signInSoon: "Sign-in coming soon",
  signOut: "Sign out",
  manageSubscription: "Manage subscription",
  upgrade: "Upgrade",
} as const;

export type UiStringKey = keyof typeof uiStrings;
export type UiStrings = Record<UiStringKey, string>;

export function uiStringsFor(_language?: string): UiStrings {
  return uiStrings;
}

/** Fill "{key}" slots in a contract template with real values. */
export function formatMessage(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, key) => (key in vars ? String(vars[key]) : slot));
}
