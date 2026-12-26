// The words the site's own code writes, in every language the site serves.

const primary = {
  skip: "Skip to content",
  menuOpen: "Open menu",
  menuClose: "Close menu",
  styleLabel: "Style",
  entryLabel: "DOI, ISBN, or title",
  entryPlaceholder: "10.1038/s41586-020-2649-2",
  authorLabel: "Author",
  authorPlaceholder: "Family name, Given",
  yearLabel: "Year",
  yearPlaceholder: "2020",
  titleLabel: "Title",
  titlePlaceholder: "Article or book title",
  sourceLabel: "Source",
  sourcePlaceholder: "Journal, publisher, or site",
  startNeedEntry: "Paste a DOI, ISBN, or title",
  startFormat: "Format reference",
  // The page's closing line names what the tool does, in the tool's own words,
  // so the closing action reads as the same action as the tool's own button.
  closingLine: "One tool for every style: come back here for the next reference.",
  // The closing link carries the tool's own verb ("format the reference") and
  // the paste-what claim from the hero, so it reads as the same action as the
  // tool's button, not a new offer (QA section-arc: the wording names what the
  // tool does with the tool's own verb).
  closingAction: "Back to the tool, paste a DOI, ISBN or title, and format the reference",
  formatting: "Formatting the reference",
  progressLabel: "Formatting progress",
  referenceLabel: "Reference",
  copyReference: "Copy reference",
  copied: "Copied",
  copyAgain: "Copy again",
  downloadBib: "Download .bib",
  downloadRtf: "Download .rtf",
  startOver: "Start over",
  tryExample: "Try a sample reference",
  moreOptions: "More options",
    exampleCredit: "Sample: Harris et al., Array programming with NumPy, Nature, 2020. Public bibliographic record.",
    showExtra: "Add author, year, title, source",
  hideExtra: "Hide extra fields",
  missingMarked: "Missing fields are in square brackets.",
  lookupFailed: "The public record could not be read. Add the fields you know and format again.",
  inTextLabel: "In-text citation",
  webEntryLabel: "Page address (URL)",
  webEntryPlaceholder: "https://example.com/article",
  webExampleCredit: "Sample: a real webpage (Wikipedia, “Pollination”). The tool reads the page’s own metadata; what the page does not carry stays flagged for you.",
  emptyEntry: "Paste a DOI, ISBN, or title first.",
  contactName: "Name",
  contactEmail: "Email",
  contactMessage: "Message",
  contactSend: "Send message",
  contactSending: "Sending",
  contactStored: "Message stored. The owner can reply to the address you gave.",
  contactFailed: "The message was not stored. Try again.",
  planBadge: "Plan",
  remaining: "left this month",
  notNow: "Not now",
  // The paywall words are contract-slot templates: {plan}, {intro} and {price} are filled by contractOffer()
  // in components/Paywall.tsx from lib/plan-contract.json, so every paid button leads with the entry offer
  // ("Get Pro — $1.99 first month, then $4.99/month") and the terms line states the real renewal. Never
  // write a price or a tier name as copy here.
  waitCompare: "Free formatting stays in this tab. {plan} formats a page with no DOI without the wait.",
  offerTitle: "Keep the reference and the list",
  offerBullet1: "A saved list on another device",
  offerBullet2: "A page with no DOI, formatted from the URL",
  offerBullet3: "A file of the references you already made",
  offerButton: "Get {plan} — {intro} first month, then {price}/month",
  offerButtonFlat: "Get {plan} — {price}/month",
  // Yearly button on the pricing cards, same rule: {plan}, {annual} and {perMonth}
  // are filled from the plan contract (lib/plans.ts), never written as copy.
  offerButtonAnnual: "Get {plan} yearly — {annual} a year ({perMonth} a month)",
  offerTerms: "Renews at {price} a month until you cancel; the {intro} first month is for new customers.",
  offerTermsFlat: "Renews at {price} a month until you cancel.",
  limitTitle: "This input is past the free size",
  limitWorkaround: "Shorten the paste, or start {plan} for a longer page.",
  annual: "Yearly",
  monthly: "Monthly",
  recommended: "Recommended",
  perMonth: "/ month",
  billedYearly: "billed yearly",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
