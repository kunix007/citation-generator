import privacy from "@/content/privacy.json";
import { LegalPage } from "./LegalPage";

export function PrivacyPage() {
  return <LegalPage path="/privacy/" copy={privacy} />;
}
