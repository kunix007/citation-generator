import terms from "@/content/terms.json";
import { LegalPage } from "./LegalPage";

export function TermsPage() {
  return <LegalPage path="/terms/" copy={terms} />;
}
