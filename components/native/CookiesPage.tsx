import cookies from "@/content/cookies.json";
import { LegalPage } from "./LegalPage";

export function CookiesPage() {
  return <LegalPage path="/cookies/" copy={cookies} />;
}
