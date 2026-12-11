import refund from "@/content/refund.json";
import { LegalPage } from "./LegalPage";

export function RefundPage() {
  return (
    <LegalPage
      path="/refund/"
      copy={refund}
    />
  );
}
